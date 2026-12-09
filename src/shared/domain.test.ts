import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOOD_SAFETY_NOTICE,
  canOrganizationReserve,
  computeDonationStatusAfterReservation,
  computePlatformStats,
  filterDonations,
  generateMockDonationDescription,
  isDonationExpired,
  isPickupUrgent,
  validateDonationInput,
  type Donation,
  type Organization,
  type Reservation,
} from './domain';

const NOW = Date.parse('2026-12-09T12:00:00.000Z');
const ONE_HOUR_AGO = new Date(NOW - 60 * 60 * 1000).toISOString();
const NINETY_MINS_LATER = new Date(NOW + 90 * 60 * 1000).toISOString();
const FOUR_HOURS_LATER = new Date(NOW + 4 * 60 * 60 * 1000).toISOString();
const ONE_HOUR_AGO_EXPIRED = new Date(NOW - 30 * 60 * 1000).toISOString();

const verifiedOrg: Organization = {
  id: 'org-1',
  name: 'GreenPlate Community Kitchen',
  verified: true,
  user_id: 'usr-org-1',
  contact: 'elena@greenplate.org',
  verification_status: 'verified',
  is_demo: true,
  created_at: ONE_HOUR_AGO,
};

const unverifiedOrg: Organization = {
  id: 'org-2',
  name: 'New Hope Pantry',
  verified: false,
  user_id: 'usr-org-2',
  contact: 'marcus@newhope.org',
  verification_status: 'pending',
  is_demo: true,
  created_at: ONE_HOUR_AGO,
};

const rejectedOrg: Organization = {
  ...unverifiedOrg,
  id: 'org-3',
  verification_status: 'rejected',
  verified: false,
};

const activeDonation: Donation = {
  id: 'don-1',
  donor_id: 'usr-donor-1',
  donor_name: 'Campus North Canteen',
  food: 'Vegetable Biryani',
  category: 'Prepared Meals',
  portions: 20,
  available_portions: 20,
  prepared_at: ONE_HOUR_AGO,
  pickup_end: FOUR_HOURS_LATER,
  allergens: 'Dairy, Cashews',
  description: 'Twenty portions of freshly steamed biryani in sealed trays.',
  status: 'available',
  is_demo: true,
  created_at: ONE_HOUR_AGO,
};

test('FOOD_SAFETY_NOTICE matches required clear disclaimer', () => {
  assert.equal(
    FOOD_SAFETY_NOTICE,
    'The donor is responsible for food safety. Recipients should check food at pickup. This platform does not certify food as safe.',
  );
});

test('validateDonationInput accepts valid donation payload with category', () => {
  const result = validateDonationInput(
    {
      food: 'Vegetable Biryani Trays',
      category: 'Prepared Meals',
      portions: 20,
      prepared_at: ONE_HOUR_AGO,
      pickup_end: FOUR_HOURS_LATER,
      allergens: 'Dairy, Cashews',
      description: 'Freshly prepared surplus meals packed cleanly for pickup.',
    },
    NOW,
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
});

test('validateDonationInput rejects expired pickup deadline, zero portions, and missing allergens', () => {
  const result = validateDonationInput(
    {
      food: 'Salad',
      portions: 0,
      prepared_at: ONE_HOUR_AGO,
      pickup_end: ONE_HOUR_AGO_EXPIRED,
      allergens: '',
      description: 'Short',
    },
    NOW,
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.portions);
  assert.ok(result.errors.pickup_end);
  assert.ok(result.errors.allergens);
  assert.ok(result.errors.description);
});

test('unverified or rejected organization cannot reserve food', () => {
  const pendingCheck = canOrganizationReserve(unverifiedOrg, activeDonation, 5, [], NOW);
  assert.equal(pendingCheck.allowed, false);
  assert.equal(pendingCheck.code, 'UNVERIFIED_ORG');

  const rejectedCheck = canOrganizationReserve(rejectedOrg, activeDonation, 5, [], NOW);
  assert.equal(rejectedCheck.allowed, false);
  assert.equal(rejectedCheck.code, 'UNVERIFIED_ORG');
});

test('verified organization can reserve available portions', () => {
  const check = canOrganizationReserve(verifiedOrg, activeDonation, 5, [], NOW);
  assert.equal(check.allowed, true);
});

test('duplicate active reservation is prevented for same organization', () => {
  const existing: Reservation[] = [
    {
      id: 'res-1',
      donation_id: activeDonation.id,
      organization_id: verifiedOrg.id,
      organization_name: verifiedOrg.name,
      portions: 5,
      status: 'reserved',
      is_demo: true,
      created_at: ONE_HOUR_AGO,
      completed_at: null,
    },
  ];
  const check = canOrganizationReserve(verifiedOrg, activeDonation, 3, existing, NOW);
  assert.equal(check.allowed, false);
  assert.equal(check.code, 'DUPLICATE_RESERVATION');
});

test('reservation exceeding available portions or zero portions is blocked', () => {
  const overCheck = canOrganizationReserve(verifiedOrg, activeDonation, 25, [], NOW);
  assert.equal(overCheck.allowed, false);
  assert.equal(overCheck.code, 'EXCEEDS_AVAILABLE');

  const zeroCheck = canOrganizationReserve(verifiedOrg, activeDonation, 0, [], NOW);
  assert.equal(zeroCheck.allowed, false);
  assert.equal(zeroCheck.code, 'INVALID_PORTIONS');
});

test('expired or cancelled donation cannot be reserved', () => {
  const expiredDonation: Donation = {
    ...activeDonation,
    pickup_end: ONE_HOUR_AGO_EXPIRED,
  };
  const expiredCheck = canOrganizationReserve(verifiedOrg, expiredDonation, 5, [], NOW);
  assert.equal(expiredCheck.allowed, false);
  assert.equal(expiredCheck.code, 'EXPIRED');

  const cancelledDonation: Donation = {
    ...activeDonation,
    status: 'cancelled',
  };
  const cancelledCheck = canOrganizationReserve(verifiedOrg, cancelledDonation, 5, [], NOW);
  assert.equal(cancelledCheck.allowed, false);
  assert.equal(cancelledCheck.code, 'NOT_AVAILABLE');
});

test('computeDonationStatusAfterReservation transitions correctly', () => {
  assert.equal(computeDonationStatusAfterReservation(20, 20, 'available'), 'available');
  assert.equal(computeDonationStatusAfterReservation(14, 20, 'available'), 'partially_reserved');
  assert.equal(computeDonationStatusAfterReservation(0, 20, 'partially_reserved'), 'reserved');
  assert.equal(computeDonationStatusAfterReservation(0, 20, 'completed'), 'completed');
});

test('filterDonations filters by category, allergen exclusion, search, and pickup deadline', () => {
  const bakeryDonation: Donation = {
    ...activeDonation,
    id: 'don-2',
    food: 'Sourdough Loaves',
    category: 'Bakery & Bread',
    allergens: 'Wheat',
    pickup_end: NINETY_MINS_LATER,
  };
  const expiredDonation: Donation = {
    ...activeDonation,
    id: 'don-3',
    food: 'Old Soup',
    pickup_end: ONE_HOUR_AGO_EXPIRED,
  };

  const list = [activeDonation, bakeryDonation, expiredDonation];

  assert.equal(filterDonations(list, { status: 'active' }, NOW).length, 2);
  assert.equal(filterDonations(list, { status: 'active', category: 'Bakery & Bread' }, NOW).length, 1);
  assert.equal(filterDonations(list, { status: 'active', allergenFree: 'dairy' }, NOW).length, 1);
  assert.equal(filterDonations(list, { status: 'active', deadline: 'urgent_2h' }, NOW).length, 1);
  assert.equal(filterDonations(list, { status: 'active', search: 'sourdough' }, NOW).length, 1);
});

test('isPickupUrgent and isDonationExpired behave accurately around deadline', () => {
  assert.equal(isDonationExpired(ONE_HOUR_AGO_EXPIRED, NOW), true);
  assert.equal(isDonationExpired(FOUR_HOURS_LATER, NOW), false);
  assert.equal(isPickupUrgent(NINETY_MINS_LATER, 2, NOW), true);
  assert.equal(isPickupUrgent(FOUR_HOURS_LATER, 2, NOW), false);
});

test('computePlatformStats calculates totals from real data without inflating cancelled donations', () => {
  const cancelled: Donation = {
    ...activeDonation,
    id: 'don-cancelled',
    status: 'cancelled',
    portions: 100,
  };
  const completedReservation: Reservation = {
    id: 'res-done',
    donation_id: activeDonation.id,
    organization_id: verifiedOrg.id,
    organization_name: verifiedOrg.name,
    portions: 8,
    status: 'completed',
    is_demo: true,
    created_at: ONE_HOUR_AGO,
    completed_at: ONE_HOUR_AGO,
  };

  const stats = computePlatformStats(
    [activeDonation, cancelled],
    [verifiedOrg, unverifiedOrg],
    [completedReservation],
    NOW,
  );
  assert.equal(stats.totalPortionsDonated, 20);
  assert.equal(stats.activeDonationsCount, 1);
  assert.equal(stats.activeDonorsCount, 1);
  assert.equal(stats.verifiedOrganizationsCount, 1);
  assert.equal(stats.completedPickupsCount, 1);
  assert.equal(stats.rescuedPortionsCount, 8);
});

test('generateMockDonationDescription includes food, portions, and allergens', () => {
  const text = generateMockDonationDescription({
    food: 'Roasted Vegetable Pasta',
    portions: 15,
    prepared_at: ONE_HOUR_AGO,
    allergens: 'Wheat, Dairy',
  });
  assert.ok(text.includes('Roasted Vegetable Pasta'));
  assert.ok(text.includes('15 portions'));
  assert.ok(text.includes('Wheat, Dairy'));
});
