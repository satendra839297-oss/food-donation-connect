import { useCallback, useEffect, useState } from 'react';
import { Bell, ShieldCheck } from 'lucide-react';
import {
  isDonationExpired,
  isPickupUrgent,
  type Donation,
  type Reservation,
} from '../shared/domain';
import { useAuth } from '../context/AuthContext';

interface EnrichedReservation extends Reservation {
  donation: Donation | null;
}

export function DashboardPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, organization, apiFetch } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [reservations, setReservations] = useState<EnrichedReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [donorTab, setDonorTab] = useState<'active' | 'history'>('active');
  const [orgTab, setOrgTab] = useState<'active' | 'history'>('active');

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (user.role === 'donor') {
        const [donData, resData] = await Promise.all([
          apiFetch<{ donations: Donation[] }>('/api/donations/mine'),
          apiFetch<{ reservations: EnrichedReservation[] }>('/api/reservations/for-donor'),
        ]);
        setDonations(donData.donations ?? []);
        setReservations(resData.reservations ?? []);
      } else if (user.role === 'organization') {
        const resData = await apiFetch<{ reservations: EnrichedReservation[] }>(
          '/api/reservations/mine',
        );
        setReservations(resData.reservations ?? []);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onNotify, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCancelDonation = async (id: string) => {
    try {
      await apiFetch(`/api/donations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      onNotify('success', 'Donation cancelled.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not cancel donation.');
    }
  };

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Workspace Dashboard</h1>
        <p className="text-sm text-slate-600">
          Sign in to view your role-specific dashboard for publishing food, tracking pickups, or
          managing verifications.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold"
        >
          Go to Sign In
        </button>
      </div>
    );
  }

  if (user.role === 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Administrator Overview</h1>
        <p className="text-sm text-slate-600">
          Signed in as <strong>{user.name}</strong>. Use the Admin Console to approve or reject
          community organization verification requests, oversee donations, and monitor activity.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold"
          >
            Open Admin Console
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/profile')}
            className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Profile Settings
          </button>
        </div>
      </div>
    );
  }

  const activeDonations = donations.filter(
    (d) => d.status !== 'cancelled' && d.status !== 'completed' && !isDonationExpired(d.pickup_end),
  );
  const historyDonations = donations.filter(
    (d) => d.status === 'cancelled' || d.status === 'completed' || isDonationExpired(d.pickup_end),
  );
  const displayedDonations = donorTab === 'active' ? activeDonations : historyDonations;

  const activeReservations = reservations.filter((r) => r.status === 'reserved');
  const historyReservations = reservations.filter((r) => r.status !== 'reserved');
  const displayedOrgReservations = orgTab === 'active' ? activeReservations : historyReservations;

  const urgentReminderItems =
    user.role === 'organization'
      ? activeReservations.filter(
          (r) => r.donation && isPickupUrgent(r.donation.pickup_end, 2),
        )
      : reservations.filter(
          (r) =>
            r.status === 'reserved' &&
            r.donation &&
            isPickupUrgent(r.donation.pickup_end, 2),
        );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {user.role === 'donor' ? 'Donor Dashboard' : 'Organization Dashboard'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Welcome, {user.name}
            {organization ? ` · ${organization.name}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/profile')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Profile Settings
          </button>
          {user.role === 'donor' ? (
            <button
              type="button"
              onClick={() => onNavigate('/offer')}
              className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold"
            >
              Publish New Donation
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/donations')}
              className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold"
            >
              Browse Available Food
            </button>
          )}
        </div>
      </div>

      {urgentReminderItems.length > 0 && (
        <div
          role="status"
          className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start justify-between gap-4 text-sm text-amber-950"
        >
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Upcoming Pickup Reminder ({urgentReminderItems.length}{' '}
                {urgentReminderItems.length === 1 ? 'handoff' : 'handoffs'} due within 2 hours)
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                Check pickup locations and deadlines to keep food fresh and prevent missed collections.
              </p>
            </div>
          </div>
          {user.role === 'organization' && (
            <button
              type="button"
              onClick={() => onNavigate('/pickups')}
              className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-100 shrink-0"
            >
              Open Pickups
            </button>
          )}
        </div>
      )}

      {user.role === 'organization' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">Verification Status</p>
            <div className="flex items-center gap-2">
              {organization?.verified && organization.verification_status === 'verified' && (
                <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              )}
              <p className="font-display text-lg font-semibold text-slate-900 capitalize">
                {organization?.verified
                  ? 'Verified Organization'
                  : organization?.verification_status ?? 'unsubmitted'}
              </p>
            </div>
            <p className="text-xs text-slate-600">
              {organization?.verified
                ? 'Your organization is verified and authorized to reserve surplus donations.'
                : 'Complete and receive admin approval on your verification application to unlock reservations.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/verification')}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Manage Verification
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse h-40" />
      ) : user.role === 'donor' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Total Donations Published</p>
              <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {donations.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Available Portions Open</p>
              <p className="font-display text-2xl font-bold text-emerald-800 tabular-nums mt-1">
                {activeDonations.reduce((s, d) => s + d.available_portions, 0)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Reservations Received</p>
              <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {reservations.length}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                My Donations
              </h2>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDonorTab('active')}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    donorTab === 'active'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Active ({activeDonations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDonorTab('history')}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    donorTab === 'history'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Donation History ({historyDonations.length})
                </button>
              </div>
            </div>
            {displayedDonations.length === 0 ? (
              <div className="p-6 text-sm text-slate-600">
                {donorTab === 'active'
                  ? 'No active donations right now. Click Publish New Donation to share surplus food.'
                  : 'No completed, cancelled, or expired donations in history yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {displayedDonations.map((d) => (
                  <div
                    key={d.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{d.food}</p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {d.available_portions} / {d.portions} portions available · Deadline:{' '}
                        {new Date(d.pickup_end).toLocaleString()} · Status:{' '}
                        {d.status.replace('_', ' ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/donations/${d.id}`)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Manage
                      </button>
                      {d.status !== 'cancelled' && d.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleCancelDonation(d.id)}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Pickup Status &amp; Reservations on My Donations
              </h2>
            </div>
            {reservations.length === 0 ? (
              <div className="p-6 text-sm text-slate-600">No reservations received yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reservations.map((r) => (
                  <div key={r.id} className="px-5 py-3.5 flex items-center justify-between text-sm gap-4">
                    <div>
                      <p className="font-medium text-slate-900 inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        <span>
                          {r.organization_name} reserved {r.portions} portions
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {r.donation?.food} · Pickup Status: <strong className="capitalize">{r.status}</strong>
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {new Date(r.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setOrgTab('active')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  orgTab === 'active'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active Pickups ({activeReservations.length})
              </button>
              <button
                type="button"
                onClick={() => setOrgTab('history')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  orgTab === 'history'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Reservation History ({historyReservations.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/pickups')}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              Open My Pickups
            </button>
          </div>
          {displayedOrgReservations.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">
              {orgTab === 'active'
                ? 'No active pickups reserved right now.'
                : 'No completed or cancelled reservations in history yet.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayedOrgReservations.map((r) => (
                <div key={r.id} className="px-5 py-3.5 flex items-center justify-between text-sm gap-4">
                  <div>
                    <p className="font-medium text-slate-900">
                      {r.donation?.food || r.donation_id}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {r.portions} portions · Status: {r.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/pickups')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50"
                  >
                    Track
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
