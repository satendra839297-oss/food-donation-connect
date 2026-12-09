import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import {
  canOrganizationReserve,
  computeDonationStatusAfterReservation,
  computePlatformStats,
  filterDonations,
  validateDonationInput,
  type Donation,
  type Organization,
  type Reservation,
  type UserProfile,
  type UserRole,
} from './src/shared/domain.ts';
import {
  getStore,
  resetStoreToSeed,
  withTransaction,
} from './server/store.ts';
import {
  requireAuth,
  requireRole,
  signToken,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { generateDonationDescription } from './server/ai.ts';

const app = express();
app.use(express.json({ limit: '256kb' }));

function getAppConfigStatus() {
  const apiKey = process.env.VITE_FIREBASE_API_KEY?.trim() ?? '';
  const authDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '';
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
  const appId = process.env.VITE_FIREBASE_APP_ID?.trim() ?? '';
  const storageBucket = process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined;
  const messagingSenderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined;
  const databaseId = process.env.VITE_FIREBASE_DATABASE_ID?.trim() || undefined;

  const hasFirebase = Boolean(apiKey && authDomain && projectId && appId);
  const hasGemini = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() !== '' &&
      process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY',
  );
  return {
    mode: hasFirebase ? 'firebase' : 'demo',
    firebaseConfigured: hasFirebase,
    geminiConfigured: hasGemini,
    firebaseConfig: hasFirebase
      ? {
          apiKey,
          authDomain,
          projectId,
          appId,
          storageBucket,
          messagingSenderId,
          databaseId,
        }
      : null,
  };
}

// Public config / health
app.get('/api/config', (_req, res) => {
  res.json(getAppConfigStatus());
});

function sanitizePreviewDonation(d: Donation) {
  return {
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
  };
}

async function getFirebasePublicOverview(projectId: string, databaseId?: string) {
  const adminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  const fs = databaseId && databaseId !== '(default)'
    ? getAdminFirestore(adminApp, databaseId)
    : getAdminFirestore(adminApp);

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Timeout')), 1500),
  );

  const fetchAllPromise = Promise.all([
    fs.collection('donations').limit(150).get(),
    fs.collection('organizations').limit(150).get(),
    fs.collection('reservations').limit(150).get(),
  ]);
  fetchAllPromise.catch(() => undefined);

  const [donSnaps, orgSnaps, resSnaps] = await Promise.race([
    fetchAllPromise,
    timeoutPromise,
  ]);

  const donations = donSnaps.docs.map((doc) => doc.data() as Donation);
  const organizations = orgSnaps.docs.map((doc) => doc.data() as Organization);
  const reservations = resSnaps.docs.map((doc) => doc.data() as Reservation);

  const stats = computePlatformStats(donations, organizations, reservations);
  const previewDonations = filterDonations(donations, { status: 'active' })
    .slice(0, 6)
    .map(sanitizePreviewDonation);

  return { stats, previewDonations, statsAvailable: true };
}

// Public stats
app.get('/api/stats', async (_req, res) => {
  const cfg = getAppConfigStatus();
  if (cfg.firebaseConfigured && cfg.firebaseConfig) {
    try {
      const overview = await getFirebasePublicOverview(
        cfg.firebaseConfig.projectId,
        cfg.firebaseConfig.databaseId,
      );
      res.json(overview.stats);
      return;
    } catch {
      res.json(computePlatformStats([], [], []));
      return;
    }
  }
  const store = getStore();
  res.json(computePlatformStats(store.donations, store.organizations, store.reservations));
});

// Sanitized Public Homepage Overview (No private user PII)
app.get('/api/public/overview', async (_req, res) => {
  const cfg = getAppConfigStatus();
  if (cfg.firebaseConfigured && cfg.firebaseConfig) {
    try {
      const overview = await getFirebasePublicOverview(
        cfg.firebaseConfig.projectId,
        cfg.firebaseConfig.databaseId,
      );
      res.json({ mode: 'firebase', ...overview });
      return;
    } catch {
      res.json({
        mode: 'firebase',
        stats: computePlatformStats([], [], []),
        previewDonations: [],
        statsAvailable: false,
      });
      return;
    }
  }

  const store = getStore();
  const stats = computePlatformStats(store.donations, store.organizations, store.reservations);
  const previewDonations = filterDonations(store.donations, { status: 'active' })
    .slice(0, 6)
    .map(sanitizePreviewDonation);

  res.json({
    mode: 'demo',
    stats,
    previewDonations,
    statsAvailable: true,
  });
});

// Demo mode login & account registration
app.post('/api/auth/demo-login', (req, res) => {
  const { userId } = req.body as { userId?: string };
  const store = getStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    res.status(404).json({ error: 'Demo account not found.' });
    return;
  }
  const organization = store.organizations.find((o) => o.user_id === user.id) ?? null;
  const token = signToken(user);
  res.json({ token, user, organization });
});

app.post('/api/auth/register', async (req, res) => {
  const { name, email, role, organizationName, contact } = req.body as {
    name?: string;
    email?: string;
    role?: UserRole;
    organizationName?: string;
    contact?: string;
  };

  const cleanName = (name ?? '').trim();
  const cleanEmail = (email ?? '').trim().toLowerCase();
  if (cleanName.length < 2 || cleanName.length > 80) {
    res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (role !== 'donor' && role !== 'organization') {
    res.status(400).json({ error: 'Registration role must be donor or organization.' });
    return;
  }

  try {
    const result = await withTransaction((store) => {
      const existing = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (existing) {
        const org = store.organizations.find((o) => o.user_id === existing.id) ?? null;
        return { user: existing, organization: org, existed: true };
      }

      const nowIso = new Date().toISOString();
      const newUser: UserProfile = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: cleanName,
        email: cleanEmail,
        role,
        organization_name: organizationName?.trim() || cleanName,
        is_demo: true,
        created_at: nowIso,
      };
      store.users.push(newUser);

      let newOrg: Organization | null = null;
      if (role === 'organization') {
        newOrg = {
          id: `org-${crypto.randomUUID().slice(0, 8)}`,
          name: organizationName?.trim() || `${cleanName} Organization`,
          verified: false,
          user_id: newUser.id,
          contact: contact?.trim() || cleanEmail,
          verification_status: 'unsubmitted',
          is_demo: true,
          created_at: nowIso,
        };
        store.organizations.push(newOrg);
      }

      return { user: newUser, organization: newOrg, existed: false };
    });

    const token = signToken(result.user);
    res.status(result.existed ? 200 : 201).json({
      token,
      user: result.user,
      organization: result.organization,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const user = req.authUser!;
  const organization = store.organizations.find((o) => o.user_id === user.id) ?? null;
  res.json({ user, organization });
});

app.patch('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { name, organization_name } = req.body as {
    name?: string;
    organization_name?: string;
  };
  const cleanName = (name ?? '').trim();
  const cleanOrgName = (organization_name ?? '').trim();

  if (cleanName.length < 2 || cleanName.length > 80) {
    res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }
  if (cleanOrgName.length > 120) {
    res.status(400).json({ error: 'Organization name must be 120 characters or fewer.' });
    return;
  }

  const updated = await withTransaction((store) => {
    const idx = store.users.findIndex((u) => u.id === user.id);
    if (idx === -1) {
      throw new Error('Account not found.');
    }
    const nextUser: UserProfile = {
      ...store.users[idx],
      name: cleanName,
      organization_name: cleanOrgName || store.users[idx].organization_name,
    };
    store.users[idx] = nextUser;
    const organization = store.organizations.find((o) => o.user_id === user.id) ?? null;
    return { user: nextUser, organization };
  });

  res.json(updated);
});

app.post('/api/demo/reset', (_req, res) => {
  const store = resetStoreToSeed();
  res.json({
    message: 'Demo data reset to initial scenario (20-portion biryani donation ready for testing).',
    counts: {
      donations: store.donations.length,
      organizations: store.organizations.length,
      reservations: store.reservations.length,
    },
  });
});

// Public demo persona list (for Demo Mode Login UI only)
app.get('/api/auth/demo-accounts', (_req, res) => {
  const store = getStore();
  const accounts = store.users.map((u) => {
    const org = store.organizations.find((o) => o.user_id === u.id) ?? null;
    return {
      user: u,
      organization: org,
    };
  });
  res.json({ accounts });
});

// Donations: Public list & details
app.get('/api/donations', (req, res) => {
  const store = getStore();
  const items = filterDonations(store.donations, {
    status: String(req.query.status ?? 'active'),
    search: String(req.query.search ?? ''),
    allergenFree: String(req.query.allergenFree ?? ''),
    category: String(req.query.category ?? 'all'),
    deadline: (String(req.query.deadline ?? 'all') as 'all' | 'urgent_2h' | 'today'),
  });

  res.json({ donations: items });
});

app.get('/api/donations/mine', requireAuth, requireRole('donor', 'admin'), (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const user = req.authUser!;
  const items = store.donations
    .filter((d) => (user.role === 'admin' ? true : d.donor_id === user.id))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  res.json({ donations: items });
});

app.get('/api/donations/:id', (req, res) => {
  const store = getStore();
  const donation = store.donations.find((d) => d.id === req.params.id);
  if (!donation) {
    res.status(404).json({ error: 'Donation not found.' });
    return;
  }
  const reservationCount = store.reservations.filter(
    (r) => r.donation_id === donation.id && r.status !== 'cancelled',
  ).length;
  res.json({ donation, reservationCount });
});

app.post('/api/donations', requireAuth, requireRole('donor', 'admin'), async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const body = req.body as {
    food?: string;
    category?: string;
    portions?: number;
    prepared_at?: string;
    pickup_end?: string;
    allergens?: string;
    description?: string;
    pickup_location?: string;
  };

  const input = {
    food: String(body.food ?? ''),
    category: body.category ? String(body.category) : undefined,
    portions: Number(body.portions),
    prepared_at: String(body.prepared_at ?? ''),
    pickup_end: String(body.pickup_end ?? ''),
    allergens: String(body.allergens ?? ''),
    description: String(body.description ?? ''),
    pickup_location: body.pickup_location ? String(body.pickup_location) : undefined,
  };

  const validation = validateDonationInput(input);
  if (!validation.valid) {
    res.status(400).json({ error: 'Validation failed.', errors: validation.errors });
    return;
  }

  const donation = await withTransaction((store) => {
    const nowIso = new Date().toISOString();
    const record: Donation = {
      id: `don-${crypto.randomUUID().slice(0, 8)}`,
      donor_id: user.id,
      donor_name: user.organization_name || user.name,
      food: input.food.trim(),
      category: input.category?.trim() || 'Prepared Meals',
      portions: input.portions,
      available_portions: input.portions,
      prepared_at: new Date(input.prepared_at).toISOString(),
      pickup_end: new Date(input.pickup_end).toISOString(),
      allergens: input.allergens.trim(),
      description: input.description.trim(),
      pickup_location: input.pickup_location?.trim() || 'Donor Main Kitchen Reception',
      status: 'available',
      is_demo: user.is_demo,
      created_at: nowIso,
    };
    store.donations.unshift(record);
    return record;
  });

  res.status(201).json({ donation });
});

app.patch('/api/donations/:id', requireAuth, requireRole('donor', 'admin'), async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const donationId = req.params.id;
  const body = req.body as Partial<{
    food: string;
    category: string;
    portions: number;
    prepared_at: string;
    pickup_end: string;
    allergens: string;
    description: string;
    pickup_location: string;
    status: 'cancelled';
  }>;

  try {
    const updated = await withTransaction((store) => {
      const idx = store.donations.findIndex((d) => d.id === donationId);
      if (idx === -1) {
        throw Object.assign(new Error('Donation not found.'), { statusCode: 404 });
      }
      const existing = store.donations[idx];
      if (user.role !== 'admin' && existing.donor_id !== user.id) {
        throw Object.assign(new Error('You can only edit or cancel your own donations.'), { statusCode: 403 });
      }
      if (existing.status === 'completed') {
        throw Object.assign(new Error('Completed donations cannot be modified.'), { statusCode: 409 });
      }

      if (body.status === 'cancelled') {
        const next: Donation = {
          ...existing,
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        };
        store.donations[idx] = next;
        // Cancel pending reservations for this donation
        for (const r of store.reservations) {
          if (r.donation_id === existing.id && r.status === 'reserved') {
            r.status = 'cancelled';
          }
        }
        return next;
      }

      const reservedPortions = existing.portions - existing.available_portions;
      const nextPortions = body.portions !== undefined ? Number(body.portions) : existing.portions;
      if (nextPortions < reservedPortions) {
        throw Object.assign(
          new Error(`Cannot reduce total portions below ${reservedPortions} already reserved portions.`),
          { statusCode: 409 },
        );
      }

      const nextInput = {
        food: body.food ?? existing.food,
        category: body.category ?? existing.category,
        portions: nextPortions,
        prepared_at: body.prepared_at ?? existing.prepared_at,
        pickup_end: body.pickup_end ?? existing.pickup_end,
        allergens: body.allergens ?? existing.allergens,
        description: body.description ?? existing.description,
        pickup_location: body.pickup_location ?? existing.pickup_location,
      };
      const validation = validateDonationInput(nextInput);
      if (!validation.valid) {
        throw Object.assign(new Error('Validation failed.'), {
          statusCode: 400,
          errors: validation.errors,
        });
      }

      const nextAvailable = nextPortions - reservedPortions;
      const nextStatus = computeDonationStatusAfterReservation(
        nextAvailable,
        nextPortions,
        existing.status,
      );

      const updatedDoc: Donation = {
        ...existing,
        food: nextInput.food.trim(),
        category: nextInput.category?.trim() || existing.category,
        portions: nextPortions,
        available_portions: nextAvailable,
        prepared_at: new Date(nextInput.prepared_at).toISOString(),
        pickup_end: new Date(nextInput.pickup_end).toISOString(),
        allergens: nextInput.allergens.trim(),
        description: nextInput.description.trim(),
        pickup_location: nextInput.pickup_location?.trim(),
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };
      store.donations[idx] = updatedDoc;
      return updatedDoc;
    });

    res.json({ donation: updated });
  } catch (err: unknown) {
    const e = err as { statusCode?: number; message?: string; errors?: Record<string, string> };
    res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Update failed.', errors: e.errors });
  }
});

// Organization Verification
app.get('/api/organizations/mine', requireAuth, requireRole('organization', 'admin'), (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const org = store.organizations.find((o) => o.user_id === req.authUser!.id) ?? null;
  res.json({ organization: org });
});

app.post('/api/organizations/verification', requireAuth, requireRole('organization'), async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { name, contact, address, registration_number, notes } = req.body as {
    name?: string;
    contact?: string;
    address?: string;
    registration_number?: string;
    notes?: string;
  };

  const cleanName = (name ?? '').trim();
  const cleanContact = (contact ?? '').trim();
  if (cleanName.length < 3 || cleanName.length > 120) {
    res.status(400).json({ error: 'Organization name must be between 3 and 120 characters.' });
    return;
  }
  if (cleanContact.length < 5 || cleanContact.length > 160) {
    res.status(400).json({ error: 'Contact information must be between 5 and 160 characters.' });
    return;
  }

  const org = await withTransaction((store) => {
    const nowIso = new Date().toISOString();
    const existingIdx = store.organizations.findIndex((o) => o.user_id === user.id);
    if (existingIdx !== -1) {
      const current = store.organizations[existingIdx];
      const updated: Organization = {
        ...current,
        name: cleanName,
        contact: cleanContact,
        address: address?.trim() || current.address,
        registration_number: registration_number?.trim() || current.registration_number,
        notes: notes?.trim() || current.notes,
        verified: false,
        verification_status: 'pending',
        updated_at: nowIso,
      };
      store.organizations[existingIdx] = updated;
      user.organization_name = cleanName;
      return updated;
    }

    const created: Organization = {
      id: `org-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      verified: false,
      user_id: user.id,
      contact: cleanContact,
      address: address?.trim(),
      registration_number: registration_number?.trim(),
      notes: notes?.trim(),
      verification_status: 'pending',
      is_demo: user.is_demo,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.organizations.push(created);
    user.organization_name = cleanName;
    return created;
  });

  res.json({ organization: org });
});

// Atomic Reservations (Transaction-Protected)
app.post('/api/reservations', requireAuth, requireRole('organization'), async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { donation_id, portions } = req.body as { donation_id?: string; portions?: number };

  if (!donation_id) {
    res.status(400).json({ error: 'donation_id is required.' });
    return;
  }

  try {
    const result = await withTransaction((store) => {
      const org = store.organizations.find((o) => o.user_id === user.id) ?? null;
      const donIdx = store.donations.findIndex((d) => d.id === donation_id);
      const donation = donIdx !== -1 ? store.donations[donIdx] : null;
      const requestedPortions = Number(portions);

      const check = canOrganizationReserve(org, donation, requestedPortions, store.reservations);
      if (!check.allowed) {
        const statusCode = check.code === 'UNVERIFIED_ORG' ? 403 : 409;
        throw Object.assign(new Error(check.reason || 'Reservation denied.'), {
          statusCode,
          code: check.code,
        });
      }

      const validOrg = org!;
      const validDon = donation!;
      const nextAvailable = validDon.available_portions - requestedPortions;
      const nextStatus = computeDonationStatusAfterReservation(
        nextAvailable,
        validDon.portions,
        validDon.status,
      );

      store.donations[donIdx] = {
        ...validDon,
        available_portions: nextAvailable,
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };

      const reservation: Reservation = {
        id: `res-${crypto.randomUUID().slice(0, 8)}`,
        donation_id: validDon.id,
        organization_id: validOrg.id,
        organization_name: validOrg.name,
        organization_user_id: user.id,
        donor_id: validDon.donor_id,
        portions: requestedPortions,
        status: 'reserved',
        is_demo: user.is_demo || validDon.is_demo,
        created_at: new Date().toISOString(),
        completed_at: null,
      };
      store.reservations.unshift(reservation);

      return { reservation, donation: store.donations[donIdx] };
    });

    res.status(201).json(result);
  } catch (err: unknown) {
    const e = err as { statusCode?: number; message?: string; code?: string };
    res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Reservation failed.', code: e.code });
  }
});

// Organization: View ONLY own reservations
app.get('/api/reservations/mine', requireAuth, requireRole('organization'), (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const user = req.authUser!;
  const org = store.organizations.find((o) => o.user_id === user.id);
  if (!org) {
    res.json({ reservations: [] });
    return;
  }

  const items = store.reservations
    .filter((r) => r.organization_id === org.id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((r) => ({
      ...r,
      donation: store.donations.find((d) => d.id === r.donation_id) ?? null,
    }));

  res.json({ reservations: items });
});

// Donor: View reservations for ONLY own donations
app.get('/api/reservations/for-donor', requireAuth, requireRole('donor', 'admin'), (req: AuthenticatedRequest, res) => {
  const store = getStore();
  const user = req.authUser!;
  const donorDonationIds = new Set(
    store.donations
      .filter((d) => (user.role === 'admin' ? true : d.donor_id === user.id))
      .map((d) => d.id),
  );

  const items = store.reservations
    .filter((r) => donorDonationIds.has(r.donation_id))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((r) => ({
      ...r,
      donation: store.donations.find((d) => d.id === r.donation_id) ?? null,
    }));

  res.json({ reservations: items });
});

// Complete or cancel a reservation
app.patch('/api/reservations/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { status } = req.body as { status?: 'completed' | 'cancelled' };

  if (status !== 'completed' && status !== 'cancelled') {
    res.status(400).json({ error: 'Status must be completed or cancelled.' });
    return;
  }

  try {
    const result = await withTransaction((store) => {
      const resIdx = store.reservations.findIndex((r) => r.id === req.params.id);
      if (resIdx === -1) {
        throw Object.assign(new Error('Reservation not found.'), { statusCode: 404 });
      }
      const existingRes = store.reservations[resIdx];
      const donIdx = store.donations.findIndex((d) => d.id === existingRes.donation_id);
      const donation = donIdx !== -1 ? store.donations[donIdx] : null;
      const org = store.organizations.find((o) => o.user_id === user.id) ?? null;

      const isOwningOrg = Boolean(org && org.id === existingRes.organization_id);
      const isOwningDonor = Boolean(donation && donation.donor_id === user.id);
      const isAdmin = user.role === 'admin';

      if (!isOwningOrg && !isOwningDonor && !isAdmin) {
        throw Object.assign(new Error('You are not authorized to update this reservation.'), {
          statusCode: 403,
        });
      }

      if (existingRes.status !== 'reserved') {
        throw Object.assign(
          new Error(`Reservation is already ${existingRes.status} and cannot be changed.`),
          { statusCode: 409 },
        );
      }

      const nowIso = new Date().toISOString();
      const updatedRes: Reservation = {
        ...existingRes,
        status,
        completed_at: status === 'completed' ? nowIso : null,
      };
      store.reservations[resIdx] = updatedRes;

      if (donation && donIdx !== -1) {
        if (status === 'cancelled') {
          const restored = Math.min(donation.portions, donation.available_portions + existingRes.portions);
          store.donations[donIdx] = {
            ...donation,
            available_portions: restored,
            status: computeDonationStatusAfterReservation(restored, donation.portions, donation.status),
            updated_at: nowIso,
          };
        } else if (status === 'completed') {
          const activeOtherReservations = store.reservations.some(
            (r) => r.donation_id === donation.id && r.id !== updatedRes.id && r.status === 'reserved',
          );
          if (donation.available_portions === 0 && !activeOtherReservations) {
            store.donations[donIdx] = {
              ...donation,
              status: 'completed',
              updated_at: nowIso,
            };
          }
        }
      }

      return {
        reservation: updatedRes,
        donation: donIdx !== -1 ? store.donations[donIdx] : null,
      };
    });

    res.json(result);
  } catch (err: unknown) {
    const e = err as { statusCode?: number; message?: string };
    res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Status update failed.' });
  }
});

// Admin endpoints (strictly admin-only)
app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
  const store = getStore();
  const donations = [...store.donations].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  const organizations = [...store.organizations].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  const reservations = [...store.reservations]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((r) => ({
      ...r,
      donation: store.donations.find((d) => d.id === r.donation_id) ?? null,
    }));

  res.json({ organizations, donations, reservations });
});

app.patch('/api/admin/organizations/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const { decision } = req.body as { decision?: 'verified' | 'rejected' };
  if (decision !== 'verified' && decision !== 'rejected') {
    res.status(400).json({ error: 'Decision must be verified or rejected.' });
    return;
  }

  try {
    const org = await withTransaction((store) => {
      const idx = store.organizations.findIndex((o) => o.id === req.params.id);
      if (idx === -1) {
        throw Object.assign(new Error('Organization not found.'), { statusCode: 404 });
      }
      const updated: Organization = {
        ...store.organizations[idx],
        verified: decision === 'verified',
        verification_status: decision,
        updated_at: new Date().toISOString(),
      };
      store.organizations[idx] = updated;
      return updated;
    });
    res.json({ organization: org });
  } catch (err: unknown) {
    const e = err as { statusCode?: number; message?: string };
    res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Failed to update organization.' });
  }
});

// Gemini AI Donation Description Assistant
app.post('/api/ai/generate-description', requireAuth, requireRole('donor', 'admin'), async (req, res) => {
  const { food, portions, prepared_at, allergens } = req.body as {
    food?: string;
    portions?: number;
    prepared_at?: string;
    allergens?: string;
  };

  if (!food || food.trim().length < 2) {
    res.status(400).json({ error: 'Enter a food name before generating an AI description.' });
    return;
  }

  try {
    const result = await generateDonationDescription({
      food: food.trim(),
      portions: Number(portions) || 10,
      prepared_at: prepared_at || new Date().toISOString(),
      allergens: allergens?.trim() || 'None specified',
    });
    res.json(result);
  } catch (err) {
    console.error('AI description generation error:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? `AI description service error: ${err.message}`
          : 'Failed to generate AI description.',
    });
  }
});

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isTsx = process.execArgv.some((arg) => arg.includes('tsx'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (!isTsx &&
      process.env.NODE_ENV !== 'development' &&
      process.env.npm_lifecycle_event !== 'dev' &&
      fs.existsSync(distIndex));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(200).send('Food Donation Connect server is running.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Food Donation Connect server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
