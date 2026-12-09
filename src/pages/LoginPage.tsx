import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { UserRole } from '../shared/domain';
import { useAuth } from '../context/AuthContext';

export function LoginPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { config, demoAccounts, loginWithGoogle, loginDemo, register, user, logout } = useAuth();

  const intent = useMemo(() => {
    const param = new URLSearchParams(window.location.search).get('intent');
    return param === 'donor' || param === 'organization' ? param : null;
  }, []);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'donor' | 'organization'>(
    intent === 'donor' ? 'donor' : 'organization',
  );
  const [orgName, setOrgName] = useState('');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signingInId, setSigningInId] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const formatAuthError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : fallback;
    if (raw.startsWith('{') && raw.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(raw) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        return `Firestore permission error (${parsed.operationType ?? 'write'} on ${
          parsed.path ?? 'account'
        }): ${parsed.error ?? 'Missing or insufficient permissions.'} Ensure your latest firestore.rules are published in Firebase Console.`;
      } catch {
        return raw;
      }
    }
    return raw;
  };

  const routeAfterAuth = (signedRole: UserRole, isNewRegistration: boolean = false) => {
    if (signedRole === 'admin') {
      onNavigate('/admin');
      return;
    }
    if (signedRole === 'donor') {
      onNavigate(intent === 'donor' || isNewRegistration ? '/offer' : '/dashboard');
      return;
    }
    if (isNewRegistration) {
      onNavigate('/verification');
      return;
    }
    onNavigate('/donations');
  };

  const handleGoogleLogin = async () => {
    setGoogleError(null);
    setRegisterError(null);
    if (!config.firebaseConfigured) {
      const msg =
        'Google Sign-In requires Firebase credentials (VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID).';
      setGoogleError(msg);
      onNotify('error', msg);
      return;
    }

    setGoogleLoading(true);
    try {
      const signedIn = await loginWithGoogle(
        role,
        orgName.trim() || undefined,
        contact.trim() || undefined,
        name.trim() || undefined,
      );
      if (intent && signedIn.role !== intent && signedIn.role !== 'admin') {
        const mismatchMsg = `Signed in as ${signedIn.name} (${signedIn.role}). This Google account is already registered as "${signedIn.role}". Use another Google account to create a new ${intent} account.`;
        setGoogleError(mismatchMsg);
        onNotify('error', mismatchMsg);
        return;
      }
      onNotify('success', `Signed in with Google as ${signedIn.name} (${signedIn.role}).`);
      routeAfterAuth(signedIn.role);
    } catch (err) {
      const msg = formatAuthError(err, 'Google Sign-In failed.');
      setGoogleError(msg);
      onNotify('error', msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDemoLogin = async (userId: string) => {
    setSigningInId(userId);
    try {
      const signedIn = await loginDemo(userId);
      onNotify('success', `Signed in as ${signedIn.name} (${signedIn.role}).`);
      routeAfterAuth(signedIn.role);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSigningInId(null);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterError(null);
    setGoogleError(null);
    setSubmitting(true);
    try {
      const created = await register({
        name: name.trim(),
        email: email.trim(),
        role,
        organizationName: orgName.trim() || undefined,
        contact: contact.trim() || undefined,
      });
      if (created.role !== role) {
        const mismatchMsg = `This account (${created.email}) is already registered with the "${created.role}" role. Sign out and use a different Google account or email to create a ${role} account.`;
        setRegisterError(mismatchMsg);
        onNotify('error', mismatchMsg);
        return;
      }
      onNotify('success', `Registered and signed in as ${created.name} (${created.role}).`);
      routeAfterAuth(created.role, true);
    } catch (err) {
      const msg = formatAuthError(err, 'Registration failed.');
      setRegisterError(msg);
      if (config.firebaseConfigured) {
        setGoogleError(msg);
      }
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="max-w-2xl space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
          Sign In or Register
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {config.firebaseConfigured
            ? 'Authenticate with Google Sign-In and choose your Donor or Community Organization workflow.'
            : 'Running in Demo Mode because Firebase credentials are not configured. Choose a demo role account below or register a Donor or Organization account.'}
        </p>
        {intent && (
          <p className="text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2 inline-block">
            {intent === 'donor'
              ? 'Continuing to Donate Food: Sign in as a Donor to publish surplus meals.'
              : 'Continuing to Find Food: Sign in as a Community Organization to browse and reserve meals.'}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Google Auth Status & Demo Role Accounts */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Google Authentication
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {config.firebaseConfigured
                    ? 'Firebase Authentication is active.'
                    : 'Demo Mode: Live Firebase Google OAuth requires Firebase project configuration (see README.md).'}
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            </div>

            {user && config.firebaseConfigured && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                <span>
                  Currently signed in as <strong>{user.name}</strong> ({user.role})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => routeAfterAuth(user.role)}
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="font-semibold text-slate-700 hover:underline"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            )}

            {config.firebaseConfigured && (
              <div>
                <label htmlFor="google-role" className="block text-sm font-medium text-slate-800 mb-1">
                  Account Role for First Sign-In
                </label>
                <select
                  id="google-role"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value === 'donor' ? 'donor' : 'organization')
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                >
                  <option value="organization">Community Organization (Reserve Food)</option>
                  <option value="donor">Food Donor (Offer Surplus Food)</option>
                </select>
                <p className="text-xs text-slate-500 mt-1">
                  Administrator permissions are managed strictly on the backend and cannot be selected
                  at sign-in.
                </p>
              </div>
            )}

            <button
              id="google-signin-button"
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleLogin}
              className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50 ${
                config.firebaseConfigured
                  ? 'bg-emerald-800 hover:bg-emerald-900 text-white shadow-sm'
                  : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill={config.firebaseConfigured ? '#ffffff' : '#4285F4'}
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>
                {googleLoading ? 'Signing in with Google...' : 'Continue with Google'}
              </span>
            </button>

            {googleError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 leading-relaxed"
              >
                <strong className="font-semibold block mb-0.5">Google Sign-In Issue</strong>
                {googleError}
              </div>
            )}
          </div>

          {!config.firebaseConfigured && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Demo Mode Role Accounts
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Sign in with seeded simulation accounts to inspect Donor, Verified Organization,
                  Unverified Organization, and Admin workflows.
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {demoAccounts.map(({ user: acc, organization: org }) => {
                  const isCurrent = user?.id === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-slate-900">
                          {acc.name}
                          {isCurrent && (
                            <span className="ml-2 text-xs font-medium text-emerald-800">
                              (Active)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {acc.email} · Role: <strong className="text-slate-700">{acc.role}</strong>
                          {org && (
                            <>
                              {' '}
                              · Org Status:{' '}
                              <strong
                                className={
                                  org.verified ? 'text-emerald-800' : 'text-amber-700'
                                }
                              >
                                {org.verification_status}
                              </strong>
                            </>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={signingInId === acc.id}
                        onClick={() => handleDemoLogin(acc.id)}
                        className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {signingInId === acc.id ? 'Signing in...' : `Sign in as ${acc.role}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Register New Account */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Register New Account
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              {config.firebaseConfigured
                ? 'Enter your kitchen or organization profile details, select your role, and continue with Google Sign-In.'
                : 'Create a Food Donor or Community Organization account.'}
            </p>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-slate-800 mb-1">
                Full Name or Kitchen Name
              </label>
              <input
                id="reg-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., South Dining Commons"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                required={!config.firebaseConfigured}
              />
            </div>

            {!config.firebaseConfigured && (
              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-800 mb-1">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="coordinator@example.org"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  required
                />
              </div>
            )}

            <div>
              <label htmlFor="reg-role" className="block text-sm font-medium text-slate-800 mb-1">
                Account Role
              </label>
              <select
                id="reg-role"
                value={role}
                onChange={(e) =>
                  setRole(e.target.value === 'donor' ? 'donor' : 'organization')
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                <option value="donor">Food Donor (Canteen / Restaurant / Caterer)</option>
                <option value="organization">Community Organization (Recipient)</option>
              </select>
            </div>

            <div>
              <label htmlFor="reg-org" className="block text-sm font-medium text-slate-800 mb-1">
                Organization / Canteen Name
              </label>
              <input
                id="reg-org"
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g., Valley Food Rescue"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            {role === 'organization' && (
              <div>
                <label
                  htmlFor="reg-contact"
                  className="block text-sm font-medium text-slate-800 mb-1"
                >
                  Phone / Contact Info
                </label>
                <input
                  id="reg-contact"
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
            )}

            {registerError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 leading-relaxed"
              >
                <strong className="font-semibold block mb-0.5">Account Creation Issue</strong>
                {registerError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {submitting
                ? 'Creating Account...'
                : config.firebaseConfigured
                  ? 'Create Account with Google'
                  : 'Create Account & Continue'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
