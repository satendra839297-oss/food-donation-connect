import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { Organization, UserProfile, UserRole } from '../shared/domain';
import {
  auth,
  ensureFirebaseInitialized,
  googleProvider,
  isFirebaseClientConfigured,
  type FirebaseEnvConfig,
} from '../lib/firebase';
import {
  adminReviewOrganizationInFirestore,
  createDonationInFirestore,
  createReservationInFirestore,
  ensureGoogleUserProfileInFirestore,
  getAdminOverviewFromFirestore,
  getDonationByIdFromFirestore,
  getPlatformStatsFromFirestore,
  getUserProfileAndOrgFromFirestore,
  listDonationsFromFirestore,
  listDonorReservationsFromFirestore,
  listMyDonationsFromFirestore,
  listMyReservationsFromFirestore,
  submitOrganizationVerificationInFirestore,
  updateDonationInFirestore,
  updateReservationStatusInFirestore,
  updateUserProfileInFirestore,
} from '../lib/firestoreService';

export interface AppConfig {
  mode: 'demo' | 'firebase';
  firebaseConfigured: boolean;
  geminiConfigured: boolean;
}

export interface DemoAccountOption {
  user: UserProfile;
  organization: Organization | null;
}

interface AuthContextValue {
  user: UserProfile | null;
  organization: Organization | null;
  token: string | null;
  config: AppConfig;
  demoAccounts: DemoAccountOption[];
  loading: boolean;
  loginWithGoogle: (
    preferredRole?: UserRole,
    organizationName?: string,
    contact?: string,
    displayNameOverride?: string,
  ) => Promise<UserProfile>;
  loginDemo: (userId: string) => Promise<UserProfile>;
  register: (payload: {
    name: string;
    email: string;
    role: UserRole;
    organizationName?: string;
    contact?: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  updateProfile: (payload: { name: string; organization_name?: string }) => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshDemoAccounts: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [config, setConfig] = useState<AppConfig>({
    mode: isFirebaseClientConfigured ? 'firebase' : 'demo',
    firebaseConfigured: isFirebaseClientConfigured,
    geminiConfigured: false,
  });
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountOption[]>([]);
  const [loading, setLoading] = useState(true);

  const pendingGoogleSetupRef = useRef<{
    role: UserRole;
    organizationName?: string;
    contact?: string;
    displayNameOverride?: string;
  } | null>(null);
  const googlePopupActiveRef = useRef(false);

  const refreshDemoAccounts = useCallback(async () => {
    if (isFirebaseClientConfigured) return;
    try {
      const data = await fetch('/api/auth/demo-accounts').then((r) => r.json());
      if (Array.isArray(data.accounts)) {
        setDemoAccounts(data.accounts);
      }
    } catch {
      // Ignore transient load error
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initConfig() {
      try {
        const cfgRes = (await fetch('/api/config').then((r) => r.json())) as {
          firebaseConfigured?: boolean;
          geminiConfigured?: boolean;
          firebaseConfig?: FirebaseEnvConfig | null;
        };
        if (!active) return;
        let firebaseConfigured = isFirebaseClientConfigured;
        if (!firebaseConfigured && cfgRes?.firebaseConfig) {
          firebaseConfigured = ensureFirebaseInitialized(cfgRes.firebaseConfig);
        } else {
          firebaseConfigured = Boolean(isFirebaseClientConfigured || cfgRes?.firebaseConfigured);
        }
        setConfig({
          mode: firebaseConfigured ? 'firebase' : 'demo',
          firebaseConfigured,
          geminiConfigured: Boolean(cfgRes?.geminiConfigured),
        });
        if (!firebaseConfigured) {
          const accRes = await fetch('/api/auth/demo-accounts').then((r) => r.json());
          if (active && Array.isArray(accRes?.accounts)) {
            setDemoAccounts(accRes.accounts);
          }
        }
      } catch {
        // Ignore transient config load error
      } finally {
        if (!isFirebaseClientConfigured && active) {
          setLoading(false);
        }
      }
    }
    initConfig();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!config.firebaseConfigured || !auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setToken(null);
        setUser(null);
        setOrganization(null);
        setLoading(false);
        return;
      }

      try {
        if (googlePopupActiveRef.current) {
          return;
        }
        const idToken = await fbUser.getIdToken();
        setToken(idToken);
        const pending = pendingGoogleSetupRef.current;
        const profileResult = pending
          ? await ensureGoogleUserProfileInFirestore(
              fbUser,
              pending.role,
              pending.organizationName,
              pending.contact,
              pending.displayNameOverride,
            )
          : await ensureGoogleUserProfileInFirestore(fbUser, 'organization');
        pendingGoogleSetupRef.current = null;
        setUser(profileResult.user);
        setOrganization(profileResult.organization);
      } catch (err) {
        console.error('Failed to sync Firebase Auth user with Firestore:', err);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, [config.firebaseConfigured]);

  const routeFirestoreRequest = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const method = (options.method ?? 'GET').toUpperCase();
      const parsedUrl = new URL(url, window.location.origin);
      const pathname = parsedUrl.pathname;
      const body =
        typeof options.body === 'string' && options.body.trim()
          ? JSON.parse(options.body)
          : {};

      if (pathname === '/api/ai/generate-description') {
        const headers = new Headers(options.headers);
        headers.set('Content-Type', 'application/json');
        const activeToken = auth?.currentUser ? await auth.currentUser.getIdToken() : token;
        if (activeToken) {
          headers.set('Authorization', `Bearer ${activeToken}`);
        }
        const res = await fetch(url, { ...options, headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`,
          );
        }
        return data as T;
      }

      if (pathname === '/api/public/overview' && method === 'GET') {
        const serverRes = await fetch('/api/public/overview')
          .then((r) => r.json())
          .catch(() => null);
        if (serverRes && serverRes.statsAvailable) {
          return serverRes as T;
        }
        if (auth?.currentUser) {
          const [stats, listRes] = await Promise.all([
            getPlatformStatsFromFirestore(),
            listDonationsFromFirestore({ status: 'active' }),
          ]);
          return {
            mode: 'firebase',
            statsAvailable: true,
            stats,
            previewDonations: listRes.donations.slice(0, 6).map((d) => ({
              id: d.id,
              food: d.food,
              category: d.category ?? 'Other Surplus',
              portions: d.portions,
              available_portions: d.available_portions,
              prepared_at: d.prepared_at,
              pickup_end: d.pickup_end,
              allergens: d.allergens,
              description: d.description,
              pickup_location: d.pickup_location,
              image_url: d.image_url,
              status: d.status,
              is_demo: d.is_demo,
              created_at: d.created_at,
            })),
          } as T;
        }
        return (
          serverRes ?? {
            mode: 'firebase',
            statsAvailable: false,
            stats: {
              totalPortionsDonated: 0,
              activeDonationsCount: 0,
              availablePortionsCount: 0,
              activeDonorsCount: 0,
              verifiedOrganizationsCount: 0,
              completedPickupsCount: 0,
              rescuedPortionsCount: 0,
            },
            previewDonations: [],
          }
        ) as T;
      }

      if (pathname === '/api/stats' && method === 'GET') {
        if (!auth?.currentUser) {
          const serverStats = await fetch('/api/stats').then((r) => r.json()).catch(() => null);
          if (serverStats) return serverStats as T;
          return {
            totalPortionsDonated: 0,
            activeDonationsCount: 0,
            availablePortionsCount: 0,
            activeDonorsCount: 0,
            verifiedOrganizationsCount: 0,
            completedPickupsCount: 0,
            rescuedPortionsCount: 0,
          } as T;
        }
        return (await getPlatformStatsFromFirestore()) as T;
      }

      if (pathname === '/api/donations' && method === 'GET') {
        if (!auth?.currentUser) {
          return { donations: [] } as T;
        }
        return (await listDonationsFromFirestore({
          status: parsedUrl.searchParams.get('status') ?? undefined,
          search: parsedUrl.searchParams.get('search') ?? undefined,
          allergenFree: parsedUrl.searchParams.get('allergenFree') ?? undefined,
          category: parsedUrl.searchParams.get('category') ?? undefined,
          deadline: (parsedUrl.searchParams.get('deadline') as 'all' | 'urgent_2h' | 'today') ?? undefined,
        })) as T;
      }

      if (pathname === '/api/donations/mine' && method === 'GET') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        return (await listMyDonationsFromFirestore(user)) as T;
      }

      if (pathname.startsWith('/api/donations/') && method === 'GET') {
        if (!auth?.currentUser) {
          throw new Error('Sign in with Google to view live donation details.');
        }
        const donationId = pathname.slice('/api/donations/'.length);
        return (await getDonationByIdFromFirestore(donationId, user)) as T;
      }

      if (pathname === '/api/donations' && method === 'POST') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        return (await createDonationInFirestore(user, body)) as T;
      }

      if (pathname.startsWith('/api/donations/') && method === 'PATCH') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        const donationId = pathname.slice('/api/donations/'.length);
        return (await updateDonationInFirestore(donationId, body)) as T;
      }

      if (pathname === '/api/auth/me' && method === 'PATCH') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        const res = await updateUserProfileInFirestore(user, body);
        setUser(res.user);
        setOrganization(res.organization);
        return res as T;
      }

      if (pathname === '/api/organizations/mine' && method === 'GET') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        const res = await getUserProfileAndOrgFromFirestore(user.id);
        return { organization: res.organization } as T;
      }

      if (pathname === '/api/organizations/verification' && method === 'POST') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        const res = await submitOrganizationVerificationInFirestore(user, body);
        setOrganization(res.organization);
        return res as T;
      }

      if (pathname === '/api/reservations' && method === 'POST') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        return (await createReservationInFirestore(user, organization, body)) as T;
      }

      if (pathname === '/api/reservations/mine' && method === 'GET') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        return (await listMyReservationsFromFirestore(user.id)) as T;
      }

      if (pathname === '/api/reservations/for-donor' && method === 'GET') {
        if (!user) throw new Error('Authentication required. Please sign in.');
        return (await listDonorReservationsFromFirestore(user)) as T;
      }

      if (
        pathname.startsWith('/api/reservations/') &&
        pathname.endsWith('/status') &&
        method === 'PATCH'
      ) {
        if (!user) throw new Error('Authentication required. Please sign in.');
        const resId = pathname.slice('/api/reservations/'.length, -'/status'.length);
        return (await updateReservationStatusInFirestore(resId, body.status)) as T;
      }

      if (pathname === '/api/admin/overview' && method === 'GET') {
        if (!user || user.role !== 'admin') {
          throw new Error('Admin access required.');
        }
        return (await getAdminOverviewFromFirestore()) as T;
      }

      if (pathname.startsWith('/api/admin/organizations/') && method === 'PATCH') {
        if (!user || user.role !== 'admin') {
          throw new Error('Admin access required.');
        }
        const orgId = pathname.slice('/api/admin/organizations/'.length);
        return (await adminReviewOrganizationInFirestore(orgId, body.decision)) as T;
      }

      throw new Error(`Unsupported operation in Firebase mode: ${method} ${pathname}`);
    },
    [organization, token, user],
  );

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      if (isFirebaseClientConfigured) {
        return routeFirestoreRequest<T>(url, options);
      }

      const headers = new Headers(options.headers);
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
        const err = new Error(message) as Error & {
          status?: number;
          code?: string;
          errors?: Record<string, string>;
        };
        err.status = res.status;
        err.code = data?.code;
        err.errors = data?.errors;
        throw err;
      }
      return data as T;
    },
    [routeFirestoreRequest, token],
  );

  const loginWithGoogle = useCallback(
    async (
      preferredRole: UserRole = 'organization',
      organizationName?: string,
      contact?: string,
      displayNameOverride?: string,
    ) => {
      if (!auth || !googleProvider || !isFirebaseClientConfigured) {
        throw new Error(
          'Firebase Authentication is not configured. Verify VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID in environment secrets.',
        );
      }
      const safeRole: UserRole = preferredRole === 'donor' ? 'donor' : 'organization';
      pendingGoogleSetupRef.current = {
        role: safeRole,
        organizationName,
        contact,
        displayNameOverride,
      };
      googlePopupActiveRef.current = true;
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        const idToken = await cred.user.getIdToken();
        const profileResult = await ensureGoogleUserProfileInFirestore(
          cred.user,
          safeRole,
          organizationName,
          contact,
          displayNameOverride,
        );
        pendingGoogleSetupRef.current = null;
        setToken(idToken);
        setUser(profileResult.user);
        setOrganization(profileResult.organization);
        setLoading(false);
        return profileResult.user;
      } catch (err: unknown) {
        pendingGoogleSetupRef.current = null;
        const code = (err as { code?: string })?.code ?? '';
        if (code === 'auth/unauthorized-domain') {
          throw new Error(
            `Google Sign-In blocked: add "${window.location.hostname}" to Firebase Authentication -> Settings -> Authorized domains.`,
          );
        }
        if (code === 'auth/popup-blocked') {
          throw new Error(
            'Google Sign-In popup was blocked by your browser. Allow popups for this site and try again.',
          );
        }
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          throw new Error('Google Sign-In was cancelled before completing.');
        }
        if (code === 'auth/operation-not-allowed') {
          throw new Error(
            'Google Sign-In provider is not enabled in Firebase Authentication -> Sign-in method.',
          );
        }
        throw err;
      } finally {
        googlePopupActiveRef.current = false;
      }
    },
    [],
  );

  const loginDemo = useCallback(async (userId: string) => {
    const res = await fetch('/api/auth/demo-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Demo sign-in failed.');
    }
    setToken(data.token);
    setUser(data.user);
    setOrganization(data.organization ?? null);
    return data.user as UserProfile;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      role: UserRole;
      organizationName?: string;
      contact?: string;
    }) => {
      if (isFirebaseClientConfigured) {
        return loginWithGoogle(
          payload.role,
          payload.organizationName,
          payload.contact,
          payload.name,
        );
      }

      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Registration failed.');
      }
      setToken(data.token);
      setUser(data.user);
      setOrganization(data.organization ?? null);
      await refreshDemoAccounts();
      return data.user as UserProfile;
    },
    [loginWithGoogle, refreshDemoAccounts],
  );

  const logout = useCallback(async () => {
    if (auth && isFirebaseClientConfigured) {
      await signOut(auth);
    }
    setToken(null);
    setUser(null);
    setOrganization(null);
  }, []);

  const refreshMe = useCallback(async () => {
    if (isFirebaseClientConfigured && auth?.currentUser) {
      const data = await getUserProfileAndOrgFromFirestore(auth.currentUser.uid);
      if (data.user) setUser(data.user);
      setOrganization(data.organization ?? null);
      return;
    }
    if (!token) return;
    const data = await apiFetch<{ user: UserProfile; organization: Organization | null }>(
      '/api/auth/me',
    );
    setUser(data.user);
    setOrganization(data.organization ?? null);
  }, [apiFetch, token]);

  const resetDemoData = useCallback(async () => {
    if (isFirebaseClientConfigured) return;
    const res = await fetch('/api/demo/reset', { method: 'POST' });
    if (!res.ok) {
      throw new Error('Could not reset demo data.');
    }
    await refreshDemoAccounts();
    if (token) {
      try {
        await refreshMe();
      } catch {
        await logout();
      }
    }
  }, [logout, refreshDemoAccounts, refreshMe, token]);

  const updateProfile = useCallback(
    async (payload: { name: string; organization_name?: string }) => {
      const res = await apiFetch<{ user: UserProfile; organization: Organization | null }>(
        '/api/auth/me',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      setUser(res.user);
      if (res.organization !== undefined) {
        setOrganization(res.organization);
      }
      if (!isFirebaseClientConfigured) {
        await refreshDemoAccounts();
      }
    },
    [apiFetch, refreshDemoAccounts],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        token,
        config,
        demoAccounts,
        loading,
        loginWithGoogle,
        loginDemo,
        register,
        logout,
        updateProfile,
        refreshMe,
        refreshDemoAccounts,
        resetDemoData,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
