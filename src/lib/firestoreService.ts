import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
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
} from '../shared/domain';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';

function assertFirestoreReady() {
  if (!db) {
    throw new Error('Firebase Firestore is not configured in environment variables.');
  }
  return db;
}

function generateId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${raw}`;
}

export async function getUserProfileAndOrgFromFirestore(
  uid: string,
): Promise<{ user: UserProfile | null; organization: Organization | null }> {
  const firestore = assertFirestoreReady();
  let userProfile: UserProfile | null = null;

  try {
    const snap = await getDoc(doc(firestore, 'users', uid));
    if (snap.exists()) {
      userProfile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`, auth);
  }

  let org: Organization | null = null;
  if (userProfile && userProfile.role === 'organization') {
    const directOrgId = `org-${uid}`;
    let foundDirect = false;
    try {
      const directSnap = await getDoc(doc(firestore, 'organizations', directOrgId));
      if (directSnap.exists()) {
        org = directSnap.data() as Organization;
        foundDirect = true;
      }
    } catch {
      // Fall back to scoped user_id query when direct doc is absent or rules reject null resource
    }

    if (!foundDirect) {
      try {
        const orgQuery = query(
          collection(firestore, 'organizations'),
          where('user_id', '==', uid),
          limit(1),
        );
        const orgSnaps = await getDocs(orgQuery);
        if (!orgSnaps.empty) {
          org = orgSnaps.docs[0].data() as Organization;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'organizations', auth);
      }
    }
  }

  return { user: userProfile, organization: org };
}

const inFlightProfileEnsures = new Map<
  string,
  Promise<{ user: UserProfile; organization: Organization | null }>
>();

export async function ensureGoogleUserProfileInFirestore(
  fbUser: FirebaseUser,
  preferredRole: UserRole = 'organization',
  organizationName?: string,
  contact?: string,
  displayNameOverride?: string,
): Promise<{ user: UserProfile; organization: Organization | null }> {
  const inflight = inFlightProfileEnsures.get(fbUser.uid);
  if (inflight) {
    return inflight;
  }

  const run = (async () => {
    const firestore = assertFirestoreReady();
    const existing = await getUserProfileAndOrgFromFirestore(fbUser.uid);
    if (existing.user) {
      return { user: existing.user, organization: existing.organization };
    }

    const email = (fbUser.email || '').trim();
    if (!email || email.length < 5) {
      throw new Error('Your Google account must include a valid email address.');
    }
    if (fbUser.emailVerified === false) {
      throw new Error('Your Google account email must be verified before creating an account.');
    }

    const nowIso = new Date().toISOString();
    const safeRole: UserRole = preferredRole === 'donor' ? 'donor' : 'organization';
    const rawDisplayName = (
      displayNameOverride?.trim() ||
      fbUser.displayName ||
      email.split('@')[0] ||
      'Community User'
    )
      .trim()
      .slice(0, 80)
      .trim();
    const safeName = rawDisplayName.length >= 2 ? rawDisplayName : 'Community User';
    const orgTitle = (organizationName || safeName).trim().slice(0, 120).trim();

    const newUser: UserProfile = {
      id: fbUser.uid,
      name: safeName,
      email,
      role: safeRole,
      ...(orgTitle ? { organization_name: orgTitle } : {}),
      is_demo: false,
      created_at: nowIso,
    };

    try {
      await setDoc(doc(firestore, 'users', fbUser.uid), newUser);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`, auth);
    }

    let newOrg: Organization | null = null;
    if (safeRole === 'organization') {
      const orgId = `org-${fbUser.uid}`;
      const rawOrgName = (organizationName ?? '').trim();
      const safeOrgName = (rawOrgName.length >= 3 ? rawOrgName : `${newUser.name} Organization`)
        .slice(0, 120)
        .trim();
      const rawContact = (contact ?? '').trim();
      const safeContact = (rawContact.length >= 5 ? rawContact : email.length >= 5 ? email : 'Pending contact')
        .slice(0, 160)
        .trim();
      newOrg = {
        id: orgId,
        name: safeOrgName,
        verified: false,
        user_id: fbUser.uid,
        contact: safeContact,
        verification_status: 'unsubmitted',
        is_demo: false,
        created_at: nowIso,
      };
      try {
        await setDoc(doc(firestore, 'organizations', orgId), newOrg);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `organizations/${orgId}`, auth);
      }
    }

    return { user: newUser, organization: newOrg };
  })();

  inFlightProfileEnsures.set(fbUser.uid, run);
  try {
    return await run;
  } finally {
    inFlightProfileEnsures.delete(fbUser.uid);
  }
}

export async function updateUserProfileInFirestore(
  user: UserProfile,
  payload: { name: string; organization_name?: string },
): Promise<{ user: UserProfile; organization: Organization | null }> {
  const firestore = assertFirestoreReady();
  const cleanName = payload.name.trim();
  const cleanOrgName = (payload.organization_name ?? '').trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    throw new Error('Name must be between 2 and 80 characters.');
  }
  if (cleanOrgName.length > 120) {
    throw new Error('Organization name must be 120 characters or fewer.');
  }
  const patch: DocumentData = { name: cleanName };
  if (cleanOrgName) {
    patch.organization_name = cleanOrgName;
  }
  try {
    await updateDoc(doc(firestore, 'users', user.id), patch);
    const updatedUser: UserProfile = {
      ...user,
      name: cleanName,
      organization_name: cleanOrgName || user.organization_name,
    };
    const refreshed = await getUserProfileAndOrgFromFirestore(user.id);
    return { user: updatedUser, organization: refreshed.organization };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`, auth);
  }
}

export async function getPlatformStatsFromFirestore() {
  const firestore = assertFirestoreReady();

  let donations: Donation[] = [];
  try {
    const q = query(
      collection(firestore, 'donations'),
      where('status', 'in', ['available', 'partially_reserved', 'reserved']),
      limit(100),
    );
    const snaps = await getDocs(q);
    donations = snaps.docs.map((d) => d.data() as Donation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donations', auth);
  }

  return computePlatformStats(donations, [], []);
}

export async function listDonationsFromFirestore(params: {
  status?: string;
  search?: string;
  allergenFree?: string;
  category?: string;
  deadline?: 'all' | 'urgent_2h' | 'today';
}): Promise<{ donations: Donation[] }> {
  const firestore = assertFirestoreReady();

  let items: Donation[] = [];
  try {
    const q = query(
      collection(firestore, 'donations'),
      where('status', 'in', ['available', 'partially_reserved', 'reserved']),
      limit(80),
    );
    const snaps = await getDocs(q);
    items = snaps.docs.map((d) => d.data() as Donation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donations', auth);
  }

  return {
    donations: filterDonations(items, {
      status: params.status,
      search: params.search,
      allergenFree: params.allergenFree,
      category: params.category,
      deadline: params.deadline,
    }),
  };
}

export async function getDonationByIdFromFirestore(
  donationId: string,
  viewer?: UserProfile | null,
): Promise<{ donation: Donation; reservationCount: number }> {
  const firestore = assertFirestoreReady();
  try {
    const snap = await getDoc(doc(firestore, 'donations', donationId));
    if (!snap.exists()) {
      throw new Error('Donation not found.');
    }
    const donation = snap.data() as Donation;
    let reservationCount = 0;

    if (viewer && (viewer.role === 'admin' || viewer.id === donation.donor_id)) {
      try {
        const resQuery =
          viewer.role === 'admin'
            ? query(
                collection(firestore, 'reservations'),
                where('donation_id', '==', donationId),
                limit(50),
              )
            : query(
                collection(firestore, 'reservations'),
                where('donor_id', '==', viewer.id),
                limit(50),
              );
        const resSnaps = await getDocs(resQuery);
        reservationCount = resSnaps.docs
          .map((d) => d.data() as Reservation)
          .filter((r) => r.donation_id === donationId && r.status !== 'cancelled').length;
      } catch {
        // Non-fatal fallback
      }
    }

    return { donation, reservationCount };
  } catch (err) {
    if (err instanceof Error && err.message === 'Donation not found.') throw err;
    handleFirestoreError(err, OperationType.GET, `donations/${donationId}`, auth);
  }
}

export async function listMyDonationsFromFirestore(
  user: UserProfile,
): Promise<{ donations: Donation[] }> {
  const firestore = assertFirestoreReady();
  try {
    const q =
      user.role === 'admin'
        ? query(collection(firestore, 'donations'), orderBy('created_at', 'desc'), limit(50))
        : query(
            collection(firestore, 'donations'),
            where('donor_id', '==', user.id),
            limit(50),
          );
    const snaps = await getDocs(q);
    const donations = snaps.docs
      .map((d) => d.data() as Donation)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return { donations };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donations', auth);
  }
}

export async function createDonationInFirestore(
  user: UserProfile,
  body: {
    food?: string;
    category?: string;
    portions?: number;
    prepared_at?: string;
    pickup_end?: string;
    allergens?: string;
    description?: string;
    pickup_location?: string;
  },
): Promise<{ donation: Donation }> {
  const firestore = assertFirestoreReady();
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
    const err = new Error('Validation failed.') as Error & { errors?: Record<string, string> };
    err.errors = validation.errors;
    throw err;
  }

  const id = generateId('don');
  const nowIso = new Date().toISOString();
  const rawDonorName = (user.organization_name ?? '').trim();
  const candidateDonorName = (rawDonorName.length >= 2 ? rawDonorName : user.name)
    .trim()
    .slice(0, 120)
    .trim();
  const safeDonorName = candidateDonorName.length >= 2 ? candidateDonorName : 'Community Donor';
  const donation: Donation = {
    id,
    donor_id: user.id,
    donor_name: safeDonorName,
    food: input.food.trim(),
    ...(input.category?.trim() ? { category: input.category.trim().slice(0, 60) } : {}),
    portions: input.portions,
    available_portions: input.portions,
    prepared_at: new Date(input.prepared_at).toISOString(),
    pickup_end: new Date(input.pickup_end).toISOString(),
    allergens: input.allergens.trim(),
    description: input.description.trim(),
    ...(input.pickup_location?.trim()
      ? { pickup_location: input.pickup_location.trim().slice(0, 160) }
      : {}),
    status: 'available',
    is_demo: false,
    created_at: nowIso,
  };

  try {
    await setDoc(doc(firestore, 'donations', id), donation);
    return { donation };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `donations/${id}`, auth);
  }
}

export async function updateDonationInFirestore(
  donationId: string,
  body: Partial<{
    food: string;
    category: string;
    portions: number;
    prepared_at: string;
    pickup_end: string;
    allergens: string;
    description: string;
    pickup_location: string;
    status: 'cancelled';
  }>,
): Promise<{ donation: Donation }> {
  const firestore = assertFirestoreReady();
  const donRef = doc(firestore, 'donations', donationId);

  try {
    const updated = await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(donRef);
      if (!snap.exists()) {
        throw new Error('Donation not found.');
      }
      const existing = snap.data() as Donation;
      const nowIso = new Date().toISOString();

      if (body.status === 'cancelled') {
        const next: Donation = {
          ...existing,
          status: 'cancelled',
          updated_at: nowIso,
        };
        tx.update(donRef, { status: 'cancelled', updated_at: nowIso });
        return next;
      }

      const reservedPortions = existing.portions - existing.available_portions;
      const nextPortions = body.portions !== undefined ? Number(body.portions) : existing.portions;
      if (nextPortions < reservedPortions) {
        throw new Error(
          `Cannot reduce total portions below ${reservedPortions} already reserved portions.`,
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
        const err = new Error('Validation failed.') as Error & { errors?: Record<string, string> };
        err.errors = validation.errors;
        throw err;
      }

      const nextAvailable = nextPortions - reservedPortions;
      const nextStatus = computeDonationStatusAfterReservation(
        nextAvailable,
        nextPortions,
        existing.status,
      );

      const patch: DocumentData = {
        food: nextInput.food.trim(),
        portions: nextPortions,
        available_portions: nextAvailable,
        prepared_at: new Date(nextInput.prepared_at).toISOString(),
        pickup_end: new Date(nextInput.pickup_end).toISOString(),
        allergens: nextInput.allergens.trim(),
        description: nextInput.description.trim(),
        status: nextStatus,
        updated_at: nowIso,
      };
      if (nextInput.category?.trim()) {
        patch.category = nextInput.category.trim().slice(0, 60);
      }
      if (nextInput.pickup_location?.trim()) {
        patch.pickup_location = nextInput.pickup_location.trim().slice(0, 160);
      }

      tx.update(donRef, patch);
      return { ...existing, ...patch } as Donation;
    });

    return { donation: updated };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === 'Donation not found.' ||
        err.message === 'Validation failed.' ||
        err.message.includes('already reserved portions'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donationId}`, auth);
  }
}

export async function submitOrganizationVerificationInFirestore(
  user: UserProfile,
  body: {
    name?: string;
    contact?: string;
    address?: string;
    registration_number?: string;
    notes?: string;
  },
): Promise<{ organization: Organization }> {
  const firestore = assertFirestoreReady();
  const cleanName = (body.name ?? '').trim();
  const cleanContact = (body.contact ?? '').trim();
  if (cleanName.length < 3 || cleanName.length > 120) {
    throw new Error('Organization name must be between 3 and 120 characters.');
  }
  if (cleanContact.length < 5 || cleanContact.length > 160) {
    throw new Error('Contact information must be between 5 and 160 characters.');
  }

  let existingOrg: Organization | null = null;
  const deterministicOrgId = `org-${user.id}`;
  let foundDirect = false;
  try {
    const directSnap = await getDoc(doc(firestore, 'organizations', deterministicOrgId));
    if (directSnap.exists()) {
      existingOrg = directSnap.data() as Organization;
      foundDirect = true;
    }
  } catch {
    // Fall back to scoped user_id query when direct doc does not exist yet
  }

  if (!foundDirect) {
    try {
      const q = query(
        collection(firestore, 'organizations'),
        where('user_id', '==', user.id),
        limit(1),
      );
      const snaps = await getDocs(q);
      if (!snaps.empty) {
        existingOrg = snaps.docs[0].data() as Organization;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'organizations', auth);
    }
  }

  const nowIso = new Date().toISOString();
  if (existingOrg) {
    const patch: DocumentData = {
      name: cleanName,
      contact: cleanContact,
      verified: false,
      verification_status: 'pending',
      updated_at: nowIso,
    };
    if (body.address?.trim()) patch.address = body.address.trim().slice(0, 240);
    if (body.registration_number?.trim()) {
      patch.registration_number = body.registration_number.trim().slice(0, 80);
    }
    if (body.notes?.trim()) patch.notes = body.notes.trim().slice(0, 1000);

    try {
      await updateDoc(doc(firestore, 'organizations', existingOrg.id), patch);
      await updateDoc(doc(firestore, 'users', user.id), { organization_name: cleanName });
      return { organization: { ...existingOrg, ...patch } as Organization };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `organizations/${existingOrg.id}`, auth);
    }
  }

  const orgId = deterministicOrgId;
  const created: Organization = {
    id: orgId,
    name: cleanName,
    verified: false,
    user_id: user.id,
    contact: cleanContact,
    ...(body.address?.trim() ? { address: body.address.trim().slice(0, 240) } : {}),
    ...(body.registration_number?.trim()
      ? { registration_number: body.registration_number.trim().slice(0, 80) }
      : {}),
    ...(body.notes?.trim() ? { notes: body.notes.trim().slice(0, 1000) } : {}),
    verification_status: 'pending',
    is_demo: false,
    created_at: nowIso,
    updated_at: nowIso,
  };

  try {
    await setDoc(doc(firestore, 'organizations', orgId), created);
    await updateDoc(doc(firestore, 'users', user.id), { organization_name: cleanName });
    return { organization: created };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${orgId}`, auth);
  }
}

export async function createReservationInFirestore(
  user: UserProfile,
  organization: Organization | null,
  body: { donation_id?: string; portions?: number },
): Promise<{ reservation: Reservation; donation: Donation }> {
  const firestore = assertFirestoreReady();
  const donationId = body.donation_id?.trim();
  if (!donationId) {
    throw new Error('donation_id is required.');
  }

  const requestedPortions = Number(body.portions);
  const resId = generateId('res');
  const donRef = doc(firestore, 'donations', donationId);
  const resRef = doc(firestore, 'reservations', resId);

  let existingForDonation: Reservation[] = [];
  if (organization) {
    try {
      const dupQuery = query(
        collection(firestore, 'reservations'),
        where('organization_user_id', '==', user.id),
        limit(50),
      );
      const dupSnaps = await getDocs(dupQuery);
      existingForDonation = dupSnaps.docs
        .map((d) => d.data() as Reservation)
        .filter((r) => r.donation_id === donationId);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'reservations', auth);
    }
  }

  try {
    return await runTransaction(firestore, async (tx) => {
      let currentOrg = organization;
      if (organization) {
        const orgSnap = await tx.get(doc(firestore, 'organizations', organization.id));
        currentOrg = orgSnap.exists() ? (orgSnap.data() as Organization) : null;
      }
      const donSnap = await tx.get(donRef);
      const donation = donSnap.exists() ? (donSnap.data() as Donation) : null;

      const check = canOrganizationReserve(
        currentOrg,
        donation,
        requestedPortions,
        existingForDonation,
      );
      if (!check.allowed) {
        const err = new Error(check.reason || 'Reservation denied.') as Error & { code?: string };
        err.code = check.code;
        throw err;
      }

      const validOrg = currentOrg!;
      const validDon = donation!;
      const nowIso = new Date().toISOString();
      const nextAvailable = validDon.available_portions - requestedPortions;
      const nextStatus = computeDonationStatusAfterReservation(
        nextAvailable,
        validDon.portions,
        validDon.status,
      );

      const reservation: Reservation = {
        id: resId,
        donation_id: validDon.id,
        organization_id: validOrg.id,
        organization_name: validOrg.name,
        organization_user_id: user.id,
        donor_id: validDon.donor_id,
        portions: requestedPortions,
        status: 'reserved',
        is_demo: false,
        created_at: nowIso,
        completed_at: null,
      };

      const donationPatch: DocumentData = {
        available_portions: nextAvailable,
        status: nextStatus,
        last_reservation_id: resId,
        updated_at: nowIso,
      };

      tx.set(resRef, reservation);
      tx.update(donRef, donationPatch);

      return {
        reservation,
        donation: { ...validDon, ...donationPatch } as Donation,
      };
    });
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code) {
      const code = String((err as { code?: string }).code);
      if (
        code === 'UNVERIFIED_ORG' ||
        code === 'EXPIRED' ||
        code === 'NOT_AVAILABLE' ||
        code === 'INVALID_PORTIONS' ||
        code === 'EXCEEDS_AVAILABLE' ||
        code === 'DUPLICATE_RESERVATION'
      ) {
        throw err;
      }
    }
    handleFirestoreError(err, OperationType.WRITE, `reservations/${resId}`, auth);
  }
}

async function hydrateReservationDonations(
  reservations: Reservation[],
): Promise<Array<Reservation & { donation: Donation | null }>> {
  const firestore = assertFirestoreReady();
  const uniqueIds = Array.from(new Set(reservations.map((r) => r.donation_id))).slice(0, 50);
  const donationMap = new Map<string, Donation>();

  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const snap = await getDoc(doc(firestore, 'donations', id));
        if (snap.exists()) {
          donationMap.set(id, snap.data() as Donation);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `donations/${id}`, auth);
      }
    }),
  );

  return reservations
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((r) => ({
      ...r,
      donation: donationMap.get(r.donation_id) ?? null,
    }));
}

export async function listMyReservationsFromFirestore(uid: string) {
  const firestore = assertFirestoreReady();
  let items: Reservation[] = [];
  try {
    const q = query(
      collection(firestore, 'reservations'),
      where('organization_user_id', '==', uid),
      limit(50),
    );
    const snaps = await getDocs(q);
    items = snaps.docs.map((d) => d.data() as Reservation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reservations', auth);
  }
  return { reservations: await hydrateReservationDonations(items) };
}

export async function listDonorReservationsFromFirestore(user: UserProfile) {
  const firestore = assertFirestoreReady();
  let items: Reservation[] = [];
  try {
    const q =
      user.role === 'admin'
        ? query(collection(firestore, 'reservations'), orderBy('created_at', 'desc'), limit(50))
        : query(
            collection(firestore, 'reservations'),
            where('donor_id', '==', user.id),
            limit(50),
          );
    const snaps = await getDocs(q);
    items = snaps.docs.map((d) => d.data() as Reservation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reservations', auth);
  }
  return { reservations: await hydrateReservationDonations(items) };
}

export async function updateReservationStatusInFirestore(
  resId: string,
  status: 'completed' | 'cancelled',
): Promise<{ reservation: Reservation; donation: Donation | null }> {
  const firestore = assertFirestoreReady();
  const resRef = doc(firestore, 'reservations', resId);

  try {
    return await runTransaction(firestore, async (tx) => {
      const resSnap = await tx.get(resRef);
      if (!resSnap.exists()) {
        throw new Error('Reservation not found.');
      }
      const existingRes = resSnap.data() as Reservation;
      if (existingRes.status !== 'reserved') {
        throw new Error(`Reservation is already ${existingRes.status} and cannot be changed.`);
      }

      const donRef = doc(firestore, 'donations', existingRes.donation_id);
      const donSnap = await tx.get(donRef);
      const donation = donSnap.exists() ? (donSnap.data() as Donation) : null;

      const nowIso = new Date().toISOString();
      const completedAt = status === 'completed' ? nowIso : null;
      tx.update(resRef, { status, completed_at: completedAt });

      let nextDonation = donation;
      if (donation && donation.status !== 'cancelled' && donation.status !== 'completed') {
        if (status === 'cancelled') {
          const restored = Math.min(
            donation.portions,
            donation.available_portions + existingRes.portions,
          );
          const nextDonStatus = computeDonationStatusAfterReservation(
            restored,
            donation.portions,
            donation.status,
          );
          const donPatch = {
            available_portions: restored,
            status: nextDonStatus,
            last_reservation_id: resId,
            updated_at: nowIso,
          };
          tx.update(donRef, donPatch);
          nextDonation = { ...donation, ...donPatch };
        } else if (status === 'completed' && donation.available_portions === 0) {
          const donPatch = {
            status: 'completed' as const,
            last_reservation_id: resId,
            updated_at: nowIso,
          };
          tx.update(donRef, donPatch);
          nextDonation = { ...donation, ...donPatch };
        }
      }

      return {
        reservation: { ...existingRes, status, completed_at: completedAt },
        donation: nextDonation,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === 'Reservation not found.' ||
        err.message.includes('cannot be changed'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `reservations/${resId}`, auth);
  }
}

export async function getAdminOverviewFromFirestore() {
  const firestore = assertFirestoreReady();
  let organizations: Organization[] = [];
  let donations: Donation[] = [];
  let rawReservations: Reservation[] = [];

  try {
    const orgSnaps = await getDocs(query(collection(firestore, 'organizations'), limit(100)));
    organizations = orgSnaps.docs
      .map((d) => d.data() as Organization)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'organizations', auth);
  }

  try {
    const donSnaps = await getDocs(query(collection(firestore, 'donations'), limit(100)));
    donations = donSnaps.docs
      .map((d) => d.data() as Donation)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donations', auth);
  }

  try {
    const resSnaps = await getDocs(query(collection(firestore, 'reservations'), limit(100)));
    rawReservations = resSnaps.docs
      .map((d) => d.data() as Reservation)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reservations', auth);
  }

  const donationMap = new Map(donations.map((d) => [d.id, d]));
  const reservations = rawReservations.map((r) => ({
    ...r,
    donation: donationMap.get(r.donation_id) ?? null,
  }));

  return { organizations, donations, reservations };
}

export async function adminReviewOrganizationInFirestore(
  orgId: string,
  decision: 'verified' | 'rejected',
): Promise<{ organization: Organization }> {
  const firestore = assertFirestoreReady();
  const orgRef = doc(firestore, 'organizations', orgId);

  try {
    const snap = await getDoc(orgRef);
    if (!snap.exists()) {
      throw new Error('Organization not found.');
    }
    const nowIso = new Date().toISOString();
    const patch = {
      verified: decision === 'verified',
      verification_status: decision,
      updated_at: nowIso,
    };
    await updateDoc(orgRef, patch);
    return { organization: { ...(snap.data() as Organization), ...patch } };
  } catch (err) {
    if (err instanceof Error && err.message === 'Organization not found.') throw err;
    handleFirestoreError(err, OperationType.UPDATE, `organizations/${orgId}`, auth);
  }
}
