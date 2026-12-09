import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  DONATION_CATEGORIES,
  FOOD_SAFETY_NOTICE,
  isDonationExpired,
  isPickupUrgent,
  type Donation,
} from '../shared/domain';
import { FoodImage } from '../components/FoodImage';
import { useAuth } from '../context/AuthContext';

export function DonationsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, organization, config, apiFetch } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deadlineFilter, setDeadlineFilter] = useState<'all' | 'urgent_2h' | 'today'>('all');
  const [allergenExclude, setAllergenExclude] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());
    if (allergenExclude) params.set('allergenFree', allergenExclude);
    if (categoryFilter && categoryFilter !== 'all') params.set('category', categoryFilter);
    if (deadlineFilter !== 'all') params.set('deadline', deadlineFilter);

    apiFetch<{ donations: Donation[] }>(`/api/donations?${params.toString()}`)
      .then((data) => {
        if (active) setDonations(data.donations ?? []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to fetch donations.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [apiFetch, search, statusFilter, categoryFilter, deadlineFilter, allergenExclude, user]);

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Available Donations
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Browse surplus food listings from partner kitchens. Verified organizations can reserve
            available portions before the pickup deadline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {user?.role === 'organization' && organization?.verified && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Verified Organization ({organization.name})
            </span>
          )}
          {(user?.role === 'donor' || user?.role === 'admin') && (
            <button
              type="button"
              onClick={() => onNavigate('/offer')}
              className="px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Offer Food
            </button>
          )}
        </div>
      </div>

      {/* Search & Multi-Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="donation-search" className="sr-only">
              Search food donations
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="donation-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by food name, donor, or ingredient..."
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === 'active'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Only
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Listings
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <label htmlFor="category-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Category:
            </label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              <option value="all">All Categories</option>
              {DONATION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="deadline-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Pickup Window:
            </label>
            <select
              id="deadline-filter"
              value={deadlineFilter}
              onChange={(e) =>
                setDeadlineFilter(e.target.value as 'all' | 'urgent_2h' | 'today')
              }
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              <option value="all">Any Deadline</option>
              <option value="urgent_2h">Urgent (Within 2 Hours)</option>
              <option value="today">Within 12 Hours</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="allergen-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Exclude Allergen:
            </label>
            <select
              id="allergen-filter"
              value={allergenExclude}
              onChange={(e) => setAllergenExclude(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              <option value="">None (Show All)</option>
              <option value="dairy">Dairy-free</option>
              <option value="nut">Nut-free</option>
              <option value="wheat">Wheat / Gluten-free</option>
              <option value="soy">Soy-free</option>
              <option value="sesame">Sesame-free</option>
            </select>
          </div>
        </div>
      </div>

      {/* Loading / Error / Empty / Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="h-44 bg-slate-100" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-slate-100 rounded w-3/4" />
                <div className="h-4 bg-slate-100 rounded w-1/2" />
                <div className="h-10 bg-slate-100 rounded w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-700">
          {error}
        </div>
      ) : config.mode === 'firebase' && !user ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-slate-900">
            Sign in with Google to view live donations
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Firestore security rules require an authenticated account before browsing active surplus
            food listings.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login?intent=organization')}
            className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold"
          >
            Continue to Sign In
          </button>
        </div>
      ) : donations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-slate-900">
            No matching donations found
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Try clearing your search terms, category filter, or switching to All Listings.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setAllergenExclude('');
              setCategoryFilter('all');
              setDeadlineFilter('all');
              setStatusFilter('all');
            }}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {donations.map((d) => {
            const expired = isDonationExpired(d.pickup_end);
            const urgent = !expired && isPickupUrgent(d.pickup_end, 2);
            const canClickReserve =
              !expired &&
              d.status !== 'cancelled' &&
              d.status !== 'completed' &&
              d.available_portions > 0;

            return (
              <article
                key={d.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-sm"
              >
                <div>
                  <div className="h-44 border-b border-slate-100 bg-slate-50">
                    <FoodImage src={d.image_url} alt={d.food} className="w-full h-full" />
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate font-medium text-slate-700">{d.donor_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-emerald-800 shrink-0">
                        {d.category || 'Prepared Meals'}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-semibold text-slate-900 leading-snug">
                      {d.food}
                    </h2>

                    <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {d.description}
                    </p>

                    <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex items-center justify-between text-slate-700">
                        <span>Portions Available</span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-800">
                          {d.available_portions} / {d.portions}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-slate-600">
                        <span>Prepared</span>
                        <span className="tabular-nums">{formatTime(d.prepared_at)}</span>
                      </div>

                      <div className="flex items-center justify-between text-slate-700">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          Pickup Deadline
                        </span>
                        <span
                          className={`tabular-nums font-medium ${
                            expired
                              ? 'text-red-700'
                              : urgent
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-900'
                          }`}
                        >
                          {expired
                            ? 'Expired'
                            : `${formatTime(d.pickup_end)}${urgent ? ' (Closing soon)' : ''}`}
                        </span>
                      </div>

                      <div className="pt-1 flex items-start gap-1.5 text-amber-800 bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="font-semibold">Allergens:</strong> {d.allergens}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600 capitalize">
                    Status: {d.status.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/donations/${d.id}`)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      canClickReserve
                        ? 'bg-emerald-800 hover:bg-emerald-900 text-white'
                        : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {canClickReserve ? 'View & Reserve' : 'View Details'}
                  </button>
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
