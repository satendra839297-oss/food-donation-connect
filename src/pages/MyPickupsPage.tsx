import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Clock, MapPin, ShieldAlert } from 'lucide-react';
import {
  FOOD_SAFETY_NOTICE,
  isDonationExpired,
  isPickupUrgent,
  type Donation,
  type Reservation,
} from '../shared/domain';
import { useAuth } from '../context/AuthContext';

interface EnrichedReservation extends Reservation {
  donation: Donation | null;
}

export function MyPickupsPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, apiFetch } = useAuth();
  const [reservations, setReservations] = useState<EnrichedReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'active' | 'history' | 'all'>('active');

  const loadPickups = useCallback(async () => {
    if (!user || user.role !== 'organization') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<{ reservations: EnrichedReservation[] }>('/api/reservations/mine');
      setReservations(data.reservations ?? []);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not load pickups.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onNotify, user]);

  useEffect(() => {
    loadPickups();
  }, [loadPickups]);

  const handleStatusChange = async (id: string, status: 'completed' | 'cancelled') => {
    setUpdatingId(id);
    try {
      await apiFetch(`/api/reservations/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(
        'success',
        status === 'completed'
          ? 'Pickup marked as Completed.'
          : 'Reservation cancelled and portions restored.',
      );
      await loadPickups();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setUpdatingId(null);
    }
  };

  if (!user || user.role !== 'organization') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">My Pickups</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          My Pickups tracks reserved meals and collection completion for community organization
          accounts.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login?intent=organization')}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold"
        >
          Sign In as an Organization
        </button>
      </div>
    );
  }

  const activePickups = reservations.filter((r) => r.status === 'reserved');
  const historyPickups = reservations.filter((r) => r.status !== 'reserved');
  const urgentPickups = activePickups.filter(
    (r) => r.donation && (isPickupUrgent(r.donation.pickup_end, 2) || isDonationExpired(r.donation.pickup_end)),
  );
  const displayed =
    filterTab === 'active' ? activePickups : filterTab === 'history' ? historyPickups : reservations;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">My Pickups</h1>
          <p className="text-sm text-slate-600 mt-1">
            Track your organization&apos;s reserved portions, pickup reminders, deadlines, and
            reservation history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/donations')}
          className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold whitespace-nowrap"
        >
          Browse More Food
        </button>
      </div>

      {/* In-App Pickup Reminders */}
      {urgentPickups.length > 0 && (
        <div
          role="status"
          className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-sm text-amber-950"
        >
          <Bell className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">
              In-App Pickup Reminder: {urgentPickups.length}{' '}
              {urgentPickups.length === 1 ? 'reservation has' : 'reservations have'} an upcoming or
              passed pickup deadline
            </p>
            <p className="text-xs text-amber-900">
              Collect reserved portions before the deadline and mark them Collected, or cancel early
              so another partner can rescue the meals.
            </p>
          </div>
        </div>
      )}

      {/* Segmented Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => setFilterTab('active')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            filterTab === 'active'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Active Pickups ({activePickups.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('history')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            filterTab === 'history'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Reservation History ({historyPickups.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('all')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            filterTab === 'all'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({reservations.length})
        </button>
      </div>

      {loading ? (
        <div className="space-y-4" aria-busy="true">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse h-36" />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-slate-900">
            {filterTab === 'active'
              ? 'No active pickups scheduled'
              : 'No reservations in this view yet'}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Verified organizations can reserve available portions from food donors.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/donations')}
            className="px-4 py-2 rounded-lg bg-emerald-800 text-white text-sm font-semibold"
          >
            Browse Available Donations
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {displayed.map((r) => {
            const d = r.donation;
            const urgent = d && r.status === 'reserved' && isPickupUrgent(d.pickup_end, 2);
            const overdue = d && r.status === 'reserved' && isDonationExpired(d.pickup_end);

            return (
              <article
                key={r.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="space-y-2.5 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono whitespace-nowrap">ID: {r.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                      {r.portions} {r.portions === 1 ? 'portion' : 'portions'} reserved
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold capitalize whitespace-nowrap ${
                        r.status === 'completed'
                          ? 'text-emerald-800'
                          : r.status === 'cancelled'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      Status: {r.status}
                    </span>
                    {(urgent || overdue) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-red-700">
                          {overdue ? 'Deadline Passed' : 'Due Within 2 Hours'}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {d ? d.food : `Donation ${r.donation_id}`}
                  </h2>

                  {d && (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                      <span>Donor: {d.donor_name}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {d.pickup_location || 'Donor Kitchen'}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        Deadline: {new Date(d.pickup_end).toLocaleString()}
                      </span>
                    </div>
                  )}

                  {d && (
                    <p className="text-xs text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Allergens: {d.allergens}</span>
                    </p>
                  )}

                  {r.completed_at && (
                    <p className="text-xs text-emerald-800 flex items-center gap-1.5 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Collected on {new Date(r.completed_at).toLocaleString()}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {d && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/donations/${d.id}`)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View Food
                    </button>
                  )}
                  {r.status === 'reserved' && (
                    <>
                      <button
                        type="button"
                        disabled={updatingId === r.id}
                        onClick={() => handleStatusChange(r.id, 'completed')}
                        className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        {updatingId === r.id ? 'Updating...' : 'Mark Collected'}
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === r.id}
                        onClick={() => handleStatusChange(r.id, 'cancelled')}
                        className="px-3.5 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="bg-white border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700 leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p>{FOOD_SAFETY_NOTICE}</p>
      </div>
    </div>
  );
}
