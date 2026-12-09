import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Donation, Organization, Reservation } from '../shared/domain';
import { useAuth } from '../context/AuthContext';

interface AdminReservation extends Reservation {
  donation: Donation | null;
}

interface ActivityEvent {
  id: string;
  timestamp: string;
  category: string;
  summary: string;
  detail: string;
}

export function AdminPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, apiFetch } = useAuth();
  const [tab, setTab] = useState<'organizations' | 'donations' | 'reservations' | 'activity'>(
    'organizations',
  );
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [reservations, setReservations] = useState<AdminReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiFetch<{
        organizations: Organization[];
        donations: Donation[];
        reservations: AdminReservation[];
      }>('/api/admin/overview');
      setOrganizations(data.organizations ?? []);
      setDonations(data.donations ?? []);
      setReservations(data.reservations ?? []);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Admin data load failed.';
      const friendly = rawMsg.includes('Missing or insufficient permissions')
        ? `Firestore denied admin access for UID "${user.id}". Create document "${user.id}" inside collection "admins" in your (default) Firestore database and publish /firestore.rules in Firebase Console.`
        : rawMsg;
      setLoadError(friendly);
      onNotify('error', friendly);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onNotify, user]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const activityFeed = useMemo<ActivityEvent[]>(() => {
    const events: ActivityEvent[] = [];

    for (const org of organizations) {
      events.push({
        id: `org-${org.id}`,
        timestamp: org.updated_at || org.created_at,
        category: 'Organization',
        summary: `${org.name} — ${org.verification_status}`,
        detail: org.contact,
      });
    }

    for (const don of donations) {
      events.push({
        id: `don-${don.id}`,
        timestamp: don.updated_at || don.created_at,
        category: 'Donation',
        summary: `${don.food} (${don.available_portions}/${don.portions} portions)`,
        detail: `Donor: ${don.donor_name} · Status: ${don.status.replace('_', ' ')}`,
      });
    }

    for (const res of reservations) {
      events.push({
        id: `res-${res.id}`,
        timestamp: res.completed_at || res.created_at,
        category: 'Reservation',
        summary: `${res.organization_name} reserved ${res.portions} portions`,
        detail: `${res.donation?.food || res.donation_id} · Status: ${res.status}`,
      });
    }

    return events.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 40);
  }, [donations, organizations, reservations]);

  const handleVerifyDecision = async (orgId: string, decision: 'verified' | 'rejected') => {
    try {
      await apiFetch(`/api/admin/organizations/${orgId}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      onNotify('success', `Organization marked as ${decision}.`);
      await loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleCancelDonation = async (donId: string) => {
    try {
      await apiFetch(`/api/donations/${donId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      onNotify('success', 'Donation cancelled by admin.');
      await loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Cancel failed.');
    }
  };

  const handleReservationStatus = async (resId: string, status: 'completed' | 'cancelled') => {
    try {
      await apiFetch(`/api/reservations/${resId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('success', `Reservation updated to ${status}.`);
      await loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Admin Console</h1>
        <p className="text-sm text-slate-600">
          Administrator privileges are enforced on the backend. Sign in with an authorized Admin
          account to approve organizations or manage platform donations.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold"
        >
          Sign In as Admin
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Admin Console</h1>
        <p className="text-sm text-slate-600 mt-1">
          Verify recipient organizations, oversee donations, audit pickup reservations, and monitor
          platform activity.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-900 leading-relaxed flex flex-col sm:flex-row sm:items-start justify-between gap-4"
        >
          <div className="space-y-2">
            <strong className="font-semibold block">Admin Permissions Error</strong>
            <p>{loadError}</p>
            {loadError.includes('Firestore denied admin access') && (
              <ul className="list-disc pl-5 text-xs text-red-800 space-y-1">
                <li>
                  Collection ID: <code className="font-mono font-semibold">admins</code> (exact,
                  plural)
                </li>
                <li>
                  Document ID: <code className="font-mono font-semibold">{user.id}</code> (must match
                  your UID, not auto-generated)
                </li>
                <li>
                  Database: <code className="font-mono font-semibold">(default)</code> in project{' '}
                  <code className="font-mono font-semibold">food-donation-connect</code>
                </li>
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={() => loadOverview()}
            className="px-3.5 py-2 rounded-lg border border-red-300 bg-white text-red-800 hover:bg-red-100 text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Segmented Control Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('organizations')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'organizations'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Organizations ({organizations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('donations')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'donations'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Donations ({donations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('reservations')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'reservations'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Reservations ({reservations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'activity'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Activity Monitor ({activityFeed.length})
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse h-48" />
      ) : tab === 'organizations' ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {organizations.map((org) => (
            <div
              key={org.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="font-semibold text-sm text-slate-900 inline-flex items-center gap-1.5">
                  {org.verified && org.verification_status === 'verified' && (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  )}
                  <span>{org.name}</span>
                  <span
                    className={`ml-1 text-xs font-semibold capitalize ${
                      org.verification_status === 'verified'
                        ? 'text-emerald-800'
                        : org.verification_status === 'rejected'
                        ? 'text-red-700'
                        : 'text-amber-700'
                    }`}
                  >
                    ({org.verification_status})
                  </span>
                </p>
                <p className="text-xs text-slate-600">{org.contact}</p>
                {org.address && <p className="text-xs text-slate-500">{org.address}</p>}
                {org.notes && <p className="text-xs text-slate-500">{org.notes}</p>}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleVerifyDecision(org.id, 'verified')}
                  disabled={org.verification_status === 'verified'}
                  className="px-3.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold disabled:opacity-40"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleVerifyDecision(org.id, 'rejected')}
                  disabled={org.verification_status === 'rejected'}
                  className="px-3.5 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold disabled:opacity-40"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'donations' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">Food</th>
                <th className="py-3 px-4 font-medium">Donor</th>
                <th className="py-3 px-4 font-medium text-right">Available</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {donations.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900">{d.food}</td>
                  <td className="py-3 px-4 text-slate-600">{d.donor_name}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {d.available_portions} / {d.portions}
                  </td>
                  <td className="py-3 px-4 capitalize text-slate-700">
                    {d.status.replace('_', ' ')}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/donations/${d.id}`)}
                      className="text-xs font-medium text-emerald-800 hover:underline"
                    >
                      View
                    </button>
                    {d.status !== 'cancelled' && d.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => handleCancelDonation(d.id)}
                        className="text-xs font-medium text-red-700 hover:underline"
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'reservations' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">Organization</th>
                <th className="py-3 px-4 font-medium">Food</th>
                <th className="py-3 px-4 font-medium text-right">Portions</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reservations.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900">{r.organization_name}</td>
                  <td className="py-3 px-4 text-slate-600">{r.donation?.food || r.donation_id}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{r.portions}</td>
                  <td className="py-3 px-4 capitalize text-slate-700">{r.status}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {r.status === 'reserved' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReservationStatus(r.id, 'completed')}
                          className="text-xs font-medium text-emerald-800 hover:underline"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReservationStatus(r.id, 'cancelled')}
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {activityFeed.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">No recorded platform activity yet.</div>
          ) : (
            activityFeed.map((ev) => (
              <div
                key={ev.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-slate-900">
                    <span className="font-mono text-xs text-emerald-800 mr-2">
                      [{ev.category}]
                    </span>
                    {ev.summary}
                  </p>
                  <p className="text-xs text-slate-500">{ev.detail}</p>
                </div>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
