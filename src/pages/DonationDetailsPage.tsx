import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  DONATION_CATEGORIES,
  FOOD_SAFETY_NOTICE,
  isDonationExpired,
  isPickupUrgent,
  type Donation,
} from '../shared/domain';
import { FoodImage } from '../components/FoodImage';
import { useAuth } from '../context/AuthContext';

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function DonationDetailsPage({
  donationId,
  onNavigate,
  onNotify,
}: {
  donationId: string;
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, organization, apiFetch } = useAuth();
  const [donation, setDonation] = useState<Donation | null>(null);
  const [reservationCount, setReservationCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reservePortions, setReservePortions] = useState('5');
  const [confirmingReserve, setConfirmingReserve] = useState(false);
  const [reserving, setReserving] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editFood, setEditFood] = useState('');
  const [editCategory, setEditCategory] = useState<string>(DONATION_CATEGORIES[0]);
  const [editPortions, setEditPortions] = useState('');
  const [editPreparedAt, setEditPreparedAt] = useState('');
  const [editPickupEnd, setEditPickupEnd] = useState('');
  const [editPickupLocation, setEditPickupLocation] = useState('');
  const [editAllergens, setEditAllergens] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDonation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ donation: Donation; reservationCount: number }>(
        `/api/donations/${donationId}`,
      );
      setDonation(data.donation);
      setReservationCount(data.reservationCount ?? 0);
      setEditFood(data.donation.food);
      setEditCategory(data.donation.category ?? DONATION_CATEGORIES[0]);
      setEditPortions(String(data.donation.portions));
      setEditPreparedAt(toLocalInputValue(data.donation.prepared_at));
      setEditPickupEnd(toLocalInputValue(data.donation.pickup_end));
      setEditPickupLocation(data.donation.pickup_location ?? '');
      setEditAllergens(data.donation.allergens);
      setEditDescription(data.donation.description);
      setReservePortions(String(Math.min(5, Math.max(1, data.donation.available_portions))));
      setConfirmingReserve(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load donation.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, donationId]);

  useEffect(() => {
    loadDonation();
  }, [loadDonation]);

  const handleOpenConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!donation) return;
    const count = Number(reservePortions);
    if (!Number.isInteger(count) || count < 1 || count > donation.available_portions) {
      onNotify(
        'error',
        `Enter a whole number of portions between 1 and ${donation.available_portions}.`,
      );
      return;
    }
    setConfirmingReserve(true);
  };

  const handleConfirmReserve = async () => {
    if (!donation) return;
    setReserving(true);
    try {
      await apiFetch('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          donation_id: donation.id,
          portions: Number(reservePortions),
        }),
      });
      onNotify(
        'success',
        `Reservation confirmed: ${reservePortions} portions of ${donation.food}. Track collection in My Pickups.`,
      );
      await loadDonation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reservation failed.');
      setConfirmingReserve(false);
    } finally {
      setReserving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donation) return;
    setSavingEdit(true);
    try {
      const res = await apiFetch<{ donation: Donation }>(`/api/donations/${donation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          food: editFood,
          category: editCategory,
          portions: Number(editPortions),
          prepared_at: editPreparedAt ? new Date(editPreparedAt).toISOString() : donation.prepared_at,
          pickup_end: editPickupEnd ? new Date(editPickupEnd).toISOString() : donation.pickup_end,
          pickup_location: editPickupLocation,
          allergens: editAllergens,
          description: editDescription,
        }),
      });
      setDonation(res.donation);
      setEditing(false);
      onNotify('success', 'Donation details updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update donation.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCancelDonation = async () => {
    if (!donation) return;
    try {
      const res = await apiFetch<{ donation: Donation }>(`/api/donations/${donation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      setDonation(res.donation);
      onNotify('success', 'Donation cancelled and active reservations closed.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not cancel donation.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse space-y-4">
          <div className="h-6 bg-slate-100 rounded w-1/3" />
          <div className="h-56 bg-slate-100 rounded" />
        </div>
      </div>
    );
  }

  if (error || !donation) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white border border-red-200 rounded-xl p-8 space-y-4">
          <p className="text-red-700 font-medium">{error || 'Donation not found.'}</p>
          <button
            type="button"
            onClick={() => onNavigate('/donations')}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium"
          >
            Back to Available Donations
          </button>
        </div>
      </div>
    );
  }

  const expired = isDonationExpired(donation.pickup_end);
  const urgent = !expired && isPickupUrgent(donation.pickup_end, 2);
  const reservedPortions = Math.max(0, donation.portions - donation.available_portions);
  const canEditOrCancel =
    Boolean(user) &&
    (user?.role === 'admin' || (user?.role === 'donor' && user.id === donation.donor_id)) &&
    donation.status !== 'completed' &&
    donation.status !== 'cancelled';

  const isVerifiedOrg = Boolean(
    user?.role === 'organization' &&
      organization?.verified &&
      organization.verification_status === 'verified',
  );

  const isUnavailable =
    expired ||
    donation.status === 'cancelled' ||
    donation.status === 'completed' ||
    donation.available_portions <= 0;

  const lifecycleSteps = [
    {
      label: 'Published',
      detail: `${donation.portions} portions listed`,
      state: 'done' as const,
    },
    {
      label: 'Reserved',
      detail:
        reservedPortions > 0
          ? `${reservedPortions} portions claimed`
          : 'Awaiting verified claim',
      state: reservedPortions > 0 ? ('done' as const) : ('upcoming' as const),
    },
    {
      label: 'Pickup Window',
      detail: expired
        ? 'Deadline passed'
        : urgent
        ? 'Closing within 2h'
        : 'Open for collection',
      state:
        donation.status === 'completed'
          ? ('done' as const)
          : expired || donation.status === 'cancelled'
          ? ('closed' as const)
          : reservedPortions > 0
          ? ('active' as const)
          : ('upcoming' as const),
    },
    {
      label:
        donation.status === 'cancelled'
          ? 'Cancelled'
          : donation.status === 'completed'
          ? 'Collected'
          : 'Completion',
      detail:
        donation.status === 'completed'
          ? 'Confirmed collected'
          : donation.status === 'cancelled'
          ? 'Closed by donor/admin'
          : 'Pending handoff',
      state:
        donation.status === 'completed'
          ? ('done' as const)
          : donation.status === 'cancelled'
          ? ('closed' as const)
          : ('upcoming' as const),
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/donations')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-800"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Available Donations
      </button>

      {/* Donation Lifecycle Timeline */}
      <section
        aria-label="Donation lifecycle timeline"
        className="bg-white border border-slate-200 rounded-xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Donation Lifecycle Timeline
          </h2>
          {reservationCount > 0 && (
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              Active / completed claims: {reservationCount}
            </span>
          )}
        </div>
        <ol className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {lifecycleSteps.map((step, index) => (
            <li
              key={step.label}
              className={`border rounded-lg p-3 space-y-1 ${
                step.state === 'done'
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : step.state === 'active'
                  ? 'border-emerald-600 bg-white'
                  : step.state === 'closed'
                  ? 'border-red-200 bg-red-50/40'
                  : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <p className="text-xs font-mono text-slate-500">0{index + 1}</p>
              <p
                className={`text-xs font-semibold ${
                  step.state === 'done'
                    ? 'text-emerald-900'
                    : step.state === 'closed'
                    ? 'text-red-800'
                    : 'text-slate-900'
                }`}
              >
                {step.label}
              </p>
              <p className="text-xs text-slate-600">{step.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="h-64 sm:h-72 border-b border-slate-100">
            <FoodImage src={donation.image_url} alt={donation.food} className="w-full h-full" />
          </div>
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Donor: <strong className="text-slate-800">{donation.donor_name}</strong> ·{' '}
                <span className="text-emerald-800 font-medium">
                  {donation.category || 'Prepared Meals'}
                </span>
              </span>
              <span className="capitalize">Status: {donation.status.replace('_', ' ')}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {donation.food}
            </h1>

            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {donation.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">Prepared At</p>
                <p className="font-medium text-slate-900 tabular-nums">
                  {new Date(donation.prepared_at).toLocaleString()}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-slate-500 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Pickup Deadline
                </p>
                <p
                  className={`font-medium tabular-nums ${
                    expired ? 'text-red-700' : urgent ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {new Date(donation.pickup_end).toLocaleString()}{' '}
                  {expired ? '(Expired)' : urgent ? '(Closing soon)' : ''}
                </p>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <p className="text-xs text-slate-500 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  Pickup Location
                </p>
                <p className="font-medium text-slate-900">
                  {donation.pickup_location || 'Donor Kitchen Reception'}
                </p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-2">
              <div className="flex items-start gap-2 text-sm text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Declared Allergens: {donation.allergens}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed pt-1 border-t border-amber-200/70">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <p>{FOOD_SAFETY_NOTICE}</p>
              </div>
            </div>

            {canEditOrCancel && !editing && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Edit Donation
                </button>
                <button
                  type="button"
                  onClick={handleCancelDonation}
                  className="px-4 py-2 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Cancel Donation
                </button>
              </div>
            )}

            {editing && (
              <form onSubmit={handleSaveEdit} className="pt-4 border-t border-slate-200 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900">Edit Donation</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-food" className="block text-xs font-medium text-slate-700 mb-1">
                      Food Name
                    </label>
                    <input
                      id="edit-food"
                      type="text"
                      value={editFood}
                      onChange={(e) => setEditFood(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-category" className="block text-xs font-medium text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      id="edit-category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {DONATION_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-portions" className="block text-xs font-medium text-slate-700 mb-1">
                      Total Portions
                    </label>
                    <input
                      id="edit-portions"
                      type="number"
                      min={1}
                      value={editPortions}
                      onChange={(e) => setEditPortions(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-allergens" className="block text-xs font-medium text-slate-700 mb-1">
                      Allergens
                    </label>
                    <input
                      id="edit-allergens"
                      type="text"
                      value={editAllergens}
                      onChange={(e) => setEditAllergens(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-prepared" className="block text-xs font-medium text-slate-700 mb-1">
                      Preparation Time
                    </label>
                    <input
                      id="edit-prepared"
                      type="datetime-local"
                      value={editPreparedAt}
                      onChange={(e) => setEditPreparedAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-pickup-end" className="block text-xs font-medium text-slate-700 mb-1">
                      Pickup Deadline
                    </label>
                    <input
                      id="edit-pickup-end"
                      type="datetime-local"
                      value={editPickupEnd}
                      onChange={(e) => setEditPickupEnd(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="edit-location" className="block text-xs font-medium text-slate-700 mb-1">
                    Pickup Location
                  </label>
                  <input
                    id="edit-location"
                    type="text"
                    value={editPickupLocation}
                    onChange={(e) => setEditPickupLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="edit-desc" className="block text-xs font-medium text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    id="edit-desc"
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Reservation Side Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500">Remaining Availability</p>
            <p className="font-display text-3xl font-bold text-slate-900 tabular-nums mt-1">
              {donation.available_portions}{' '}
              <span className="text-base font-normal text-slate-500">
                of {donation.portions} portions
              </span>
            </p>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-emerald-700 transition-all"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (donation.available_portions / Math.max(1, donation.portions)) * 100),
                  )}%`,
                }}
              />
            </div>
          </div>

          {!user ? (
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <p className="text-sm text-slate-600">
                Sign in with a verified community organization account to reserve portions.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/login?intent=organization')}
                className="w-full px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors"
              >
                Sign In to Reserve
              </button>
            </div>
          ) : user.role !== 'organization' ? (
            <div className="border-t border-slate-100 pt-4 text-sm text-slate-600">
              You are signed in as a <strong>{user.role}</strong>. Only verified community
              organizations can create reservations.
            </div>
          ) : !isVerifiedOrg ? (
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-sm text-amber-950 space-y-1">
                <p className="font-semibold">Organization Verification Required</p>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Your organization ({organization?.name || 'Unverified'}) currently has status:{' '}
                  <strong>{organization?.verification_status ?? 'unsubmitted'}</strong>. Only
                  verified organizations can reserve food donations.
                </p>
              </div>
              <button
                type="button"
                disabled
                className="w-full px-4 py-2.5 rounded-lg bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed"
              >
                Reserve Food (Verification Required)
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/verification')}
                className="w-full px-4 py-2 rounded-lg border border-emerald-700 text-emerald-800 text-xs font-semibold hover:bg-emerald-50"
              >
                Complete Verification Application
              </button>
            </div>
          ) : isUnavailable ? (
            <div className="border-t border-slate-100 pt-4 text-sm text-slate-600">
              This donation is currently unavailable for new reservations (
              {expired ? 'pickup deadline passed' : donation.status.replace('_', ' ')}).
            </div>
          ) : confirmingReserve ? (
            <div className="border-t border-slate-100 pt-4 space-y-4">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-4 space-y-2.5 text-xs text-slate-800">
                <p className="font-display text-sm font-semibold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  Confirm Reservation Details
                </p>
                <p>
                  <strong>Food:</strong> {donation.food}
                </p>
                <p className="tabular-nums">
                  <strong>Reserved Portions:</strong> {reservePortions} of{' '}
                  {donation.available_portions} available
                </p>
                <p>
                  <strong>Pickup Location:</strong>{' '}
                  {donation.pickup_location || 'Donor Kitchen Reception'}
                </p>
                <p className="tabular-nums">
                  <strong>Pickup Before:</strong> {new Date(donation.pickup_end).toLocaleString()}
                </p>
                <p className="text-amber-900">
                  <strong>Allergens:</strong> {donation.allergens}
                </p>
                <p className="text-slate-600 pt-1 border-t border-emerald-200/70">
                  {FOOD_SAFETY_NOTICE}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmingReserve(false)}
                  disabled={reserving}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReserve}
                  disabled={reserving}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {reserving ? 'Reserving...' : 'Confirm Reservation'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleOpenConfirmation} className="border-t border-slate-100 pt-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Verified Organization: {organization?.name}</span>
              </div>

              <div>
                <label
                  htmlFor="reserve-portions"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Portions to Reserve
                </label>
                <input
                  id="reserve-portions"
                  type="number"
                  min={1}
                  max={donation.available_portions}
                  value={reservePortions}
                  onChange={(e) => setReservePortions(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors"
              >
                Review &amp; Confirm Reservation
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
