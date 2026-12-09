export type UserRole = 'donor' | 'organization' | 'admin';

export type VerificationStatus = 'unsubmitted' | 'pending' | 'verified' | 'rejected';

export type DonationStatus = 'available' | 'partially_reserved' | 'reserved' | 'completed' | 'cancelled';

export type ReservationStatus = 'reserved' | 'completed' | 'cancelled';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organization_name?: string;
  is_demo: boolean;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  verified: boolean;
  user_id: string;
  contact: string;
  address?: string;
  registration_number?: string;
  notes?: string;
  verification_status: VerificationStatus;
  is_demo: boolean;
  created_at: string;
  updated_at?: string;
}

export const DONATION_CATEGORIES = [
  'Prepared Meals',
  'Bakery & Bread',
  'Fresh Produce',
  'Packaged Staples',
  'Beverages & Dairy',
  'Other Surplus',
] as const;

export type DonationCategory = (typeof DONATION_CATEGORIES)[number];

export interface Donation {
  id: string;
  donor_id: string;
  donor_name: string;
  food: string;
  category?: string;
  portions: number;
  available_portions: number;
  prepared_at: string;
  pickup_end: string;
  allergens: string;
  description: string;
  pickup_location?: string;
  image_url?: string;
  status: DonationStatus;
  last_reservation_id?: string;
  is_demo: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Reservation {
  id: string;
  donation_id: string;
  organization_id: string;
  organization_name: string;
  organization_user_id?: string;
  donor_id?: string;
  portions: number;
  status: ReservationStatus;
  is_demo: boolean;
  created_at: string;
  completed_at: string | null;
}

export interface DonationInput {
  food: string;
  category?: string;
  portions: number;
  prepared_at: string;
  pickup_end: string;
  allergens: string;
  description: string;
  pickup_location?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export const FOOD_SAFETY_NOTICE =
  'The donor is responsible for food safety. Recipients should check food at pickup. This platform does not certify food as safe.';

export function validateDonationInput(input: DonationInput, nowMs: number = Date.now()): ValidationResult {
  const errors: Record<string, string> = {};

  const food = (input.food ?? '').trim();
  if (food.length < 3 || food.length > 120) {
    errors.food = 'Food name must be between 3 and 120 characters.';
  }

  if (input.category && input.category.trim().length > 60) {
    errors.category = 'Food category must be 60 characters or fewer.';
  }

  const portions = Number(input.portions);
  if (!Number.isInteger(portions) || portions < 1 || portions > 5000) {
    errors.portions = 'Portions must be a whole number between 1 and 5,000.';
  }

  const preparedMs = Date.parse(input.prepared_at);
  if (Number.isNaN(preparedMs)) {
    errors.prepared_at = 'Provide a valid preparation date and time.';
  } else if (preparedMs > nowMs + 15 * 60 * 1000) {
    errors.prepared_at = 'Preparation time cannot be more than 15 minutes in the future.';
  }

  const pickupEndMs = Date.parse(input.pickup_end);
  if (Number.isNaN(pickupEndMs)) {
    errors.pickup_end = 'Provide a valid pickup deadline.';
  } else {
    if (pickupEndMs <= nowMs) {
      errors.pickup_end = 'Pickup deadline must be in the future.';
    }
    if (!Number.isNaN(preparedMs) && pickupEndMs <= preparedMs) {
      errors.pickup_end = 'Pickup deadline must be after the preparation time.';
    }
  }

  const allergens = (input.allergens ?? '').trim();
  if (allergens.length === 0) {
    errors.allergens = 'Specify allergens or enter "None known" for recipient safety.';
  } else if (allergens.length > 240) {
    errors.allergens = 'Allergen summary must be 240 characters or fewer.';
  }

  const description = (input.description ?? '').trim();
  if (description.length < 10 || description.length > 1200) {
    errors.description = 'Description must be between 10 and 1,200 characters.';
  }

  if (input.pickup_location && input.pickup_location.trim().length > 160) {
    errors.pickup_location = 'Pickup location must be 160 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ReservationCheckResult {
  allowed: boolean;
  code?: 'UNVERIFIED_ORG' | 'EXPIRED' | 'NOT_AVAILABLE' | 'INVALID_PORTIONS' | 'EXCEEDS_AVAILABLE' | 'DUPLICATE_RESERVATION';
  reason?: string;
}

export function canOrganizationReserve(
  org: Organization | null | undefined,
  donation: Donation | null | undefined,
  requestedPortions: number,
  existingReservations: Reservation[],
  nowMs: number = Date.now(),
): ReservationCheckResult {
  if (!org || !org.verified || org.verification_status !== 'verified') {
    return {
      allowed: false,
      code: 'UNVERIFIED_ORG',
      reason: 'Only verified community organizations can reserve food donations.',
    };
  }

  if (!donation) {
    return {
      allowed: false,
      code: 'NOT_AVAILABLE',
      reason: 'Donation could not be found.',
    };
  }

  if (donation.status === 'cancelled' || donation.status === 'completed') {
    return {
      allowed: false,
      code: 'NOT_AVAILABLE',
      reason: `This donation is ${donation.status} and can no longer be reserved.`,
    };
  }

  const pickupEndMs = Date.parse(donation.pickup_end);
  if (Number.isNaN(pickupEndMs) || pickupEndMs <= nowMs) {
    return {
      allowed: false,
      code: 'EXPIRED',
      reason: 'This donation has passed its pickup deadline and is expired.',
    };
  }

  if (!Number.isInteger(requestedPortions) || requestedPortions < 1) {
    return {
      allowed: false,
      code: 'INVALID_PORTIONS',
      reason: 'Requested portions must be at least 1.',
    };
  }

  if (requestedPortions > donation.available_portions) {
    return {
      allowed: false,
      code: 'EXCEEDS_AVAILABLE',
      reason: `Only ${donation.available_portions} portions remain available.`,
    };
  }

  const hasDuplicate = existingReservations.some(
    (r) =>
      r.donation_id === donation.id &&
      r.organization_id === org.id &&
      r.status === 'reserved',
  );
  if (hasDuplicate) {
    return {
      allowed: false,
      code: 'DUPLICATE_RESERVATION',
      reason: 'Your organization already holds an active reservation for this donation.',
    };
  }

  return { allowed: true };
}

export function computeDonationStatusAfterReservation(
  availablePortions: number,
  totalPortions: number,
  currentStatus: DonationStatus,
): DonationStatus {
  if (currentStatus === 'cancelled' || currentStatus === 'completed') {
    return currentStatus;
  }
  if (availablePortions <= 0) {
    return 'reserved';
  }
  if (availablePortions < totalPortions) {
    return 'partially_reserved';
  }
  return 'available';
}

export function isDonationExpired(pickupEnd: string, nowMs: number = Date.now()): boolean {
  const ms = Date.parse(pickupEnd);
  return Number.isNaN(ms) || ms <= nowMs;
}

export function isPickupUrgent(pickupEnd: string, windowHours: number = 2, nowMs: number = Date.now()): boolean {
  const ms = Date.parse(pickupEnd);
  if (Number.isNaN(ms)) return false;
  return ms > nowMs && ms - nowMs <= windowHours * 60 * 60 * 1000;
}

export interface DonationFilterOptions {
  status?: string;
  search?: string;
  allergenFree?: string;
  category?: string;
  deadline?: 'all' | 'urgent_2h' | 'today';
}

export function filterDonations(
  donations: Donation[],
  options: DonationFilterOptions = {},
  nowMs: number = Date.now(),
): Donation[] {
  const statusFilter = options.status ?? 'active';
  const search = (options.search ?? '').trim().toLowerCase();
  const allergenFree = (options.allergenFree ?? '').trim().toLowerCase();
  const category = (options.category ?? '').trim().toLowerCase();
  const deadline = options.deadline ?? 'all';

  let items = [...donations].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );

  if (statusFilter === 'active') {
    items = items.filter(
      (d) =>
        d.status !== 'cancelled' &&
        d.status !== 'completed' &&
        d.available_portions > 0 &&
        Date.parse(d.pickup_end) > nowMs,
    );
  } else if (statusFilter !== 'all') {
    items = items.filter((d) => d.status === statusFilter);
  }

  if (search) {
    items = items.filter(
      (d) =>
        d.food.toLowerCase().includes(search) ||
        d.donor_name.toLowerCase().includes(search) ||
        d.description.toLowerCase().includes(search) ||
        d.allergens.toLowerCase().includes(search) ||
        (d.category ?? '').toLowerCase().includes(search),
    );
  }

  if (allergenFree) {
    items = items.filter((d) => !d.allergens.toLowerCase().includes(allergenFree));
  }

  if (category && category !== 'all') {
    items = items.filter((d) => (d.category ?? 'Other Surplus').toLowerCase() === category);
  }

  if (deadline === 'urgent_2h') {
    items = items.filter((d) => {
      const endMs = Date.parse(d.pickup_end);
      return endMs > nowMs && endMs - nowMs <= 2 * 60 * 60 * 1000;
    });
  } else if (deadline === 'today') {
    items = items.filter((d) => {
      const endMs = Date.parse(d.pickup_end);
      return endMs > nowMs && endMs - nowMs <= 12 * 60 * 60 * 1000;
    });
  }

  return items;
}

export interface PlatformStats {
  totalPortionsDonated: number;
  activeDonationsCount: number;
  availablePortionsCount: number;
  activeDonorsCount: number;
  verifiedOrganizationsCount: number;
  completedPickupsCount: number;
  rescuedPortionsCount: number;
}

export function computePlatformStats(
  donations: Donation[],
  organizations: Organization[],
  reservations: Reservation[],
  nowMs: number = Date.now(),
): PlatformStats {
  const activeDonations = donations.filter(
    (d) => d.status !== 'cancelled' && d.status !== 'completed' && Date.parse(d.pickup_end) > nowMs,
  );
  const nonCancelledDonations = donations.filter((d) => d.status !== 'cancelled');
  const totalPortionsDonated = nonCancelledDonations.reduce(
    (sum, d) => sum + (Number(d.portions) || 0),
    0,
  );
  const availablePortionsCount = activeDonations.reduce(
    (sum, d) => sum + (Number(d.available_portions) || 0),
    0,
  );
  const activeDonorsCount = new Set(nonCancelledDonations.map((d) => d.donor_id)).size;
  const completedPickups = reservations.filter((r) => r.status === 'completed');
  const rescuedPortionsFromReservations = reservations
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + (Number(r.portions) || 0), 0);
  const rescuedPortionsFromDonations = nonCancelledDonations.reduce(
    (sum, d) => sum + Math.max(0, (Number(d.portions) || 0) - (Number(d.available_portions) || 0)),
    0,
  );
  const verifiedOrgs = organizations.filter(
    (o) => o.verified && o.verification_status === 'verified',
  );

  return {
    totalPortionsDonated,
    activeDonationsCount: activeDonations.length,
    availablePortionsCount,
    activeDonorsCount,
    verifiedOrganizationsCount: verifiedOrgs.length,
    completedPickupsCount: completedPickups.length,
    rescuedPortionsCount: Math.max(rescuedPortionsFromReservations, rescuedPortionsFromDonations),
  };
}

export function generateMockDonationDescription(params: {
  food: string;
  portions: number;
  prepared_at: string;
  allergens: string;
}): string {
  const food = params.food.trim() || 'Freshly prepared surplus meal';
  const portions = Math.max(1, Number(params.portions) || 1);
  const allergens = params.allergens.trim() || 'None listed';
  let preparedLabel = 'recently';
  const parsed = Date.parse(params.prepared_at);
  if (!Number.isNaN(parsed)) {
    preparedLabel = new Date(parsed).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  return `Freshly prepared ${food} available for immediate community pickup (${portions} ${
    portions === 1 ? 'portion' : 'portions'
  }, prepared at ${preparedLabel}). Packed in clean food-grade containers by our kitchen team to prevent surplus waste. Allergen information: ${allergens}. Please collect before the listed pickup deadline and maintain appropriate food temperatures during transport.`;
}
