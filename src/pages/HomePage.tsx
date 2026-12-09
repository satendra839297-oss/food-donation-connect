import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { FOOD_SAFETY_NOTICE, type PlatformStats } from '../shared/domain';
import { FoodImage } from '../components/FoodImage';
import { useAuth } from '../context/AuthContext';

interface PublicPreviewDonation {
  id: string;
  food: string;
  category?: string;
  portions: number;
  available_portions: number;
  prepared_at: string;
  pickup_end: string;
  allergens: string;
  description: string;
  image_url?: string;
  status: string;
}

interface PublicOverviewResponse {
  mode: 'demo' | 'firebase';
  statsAvailable: boolean;
  stats: PlatformStats;
  previewDonations: PublicPreviewDonation[];
}

const FAQ_ITEMS = [
  {
    q: 'Who can donate surplus food on Food Donation Connect?',
    a: 'Restaurants, college canteens, campus kitchens, caterers, and institutional dining teams can sign in with Google, choose the Donor role, and publish surplus food with portion counts, preparation timestamps, pickup deadlines, and declared allergens.',
  },
  {
    q: 'Who can reserve food donations?',
    a: 'Only community organizations that submit an organization verification application and receive Administrator approval can reserve portions. Unverified accounts are blocked on both the client and backend security rules.',
  },
  {
    q: 'How are double bookings and over-reservations prevented?',
    a: 'Every reservation runs inside an atomic transaction that verifies organization approval, checks the pickup deadline, blocks duplicate active claims by the same organization, and deducts available portions simultaneously.',
  },
  {
    q: 'How is food safety handled?',
    a: `${FOOD_SAFETY_NOTICE} Every listing displays preparation time, pickup deadline, and known allergens before reservation.`,
  },
];

const SAMPLE_TESTIMONIALS = [
  {
    quote:
      'Posting leftover seminar trays takes under two minutes, and knowing only verified shelters can claim portions gives our kitchen team clear accountability.',
    role: 'Campus Dining Coordinator · Sample Scenario',
  },
  {
    quote:
      'Seeing exact preparation times, allergen disclosures, and remaining portions lets our pantry drivers schedule evening pickups without wasted trips.',
    role: 'Community Pantry Operations Lead · Sample Scenario',
  },
  {
    quote:
      'Atomic portion locks mean we never arrive at a kitchen dock only to discover the meals were already promised to another group.',
    role: 'Neighborhood Shelter Volunteer · Sample Scenario',
  },
];

export function HomePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, apiFetch } = useAuth();
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<PublicOverviewResponse>('/api/public/overview')
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch(() => {
        if (active) setOverview(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, user]);

  const handleDonateClick = () => {
    if (!user) {
      onNavigate('/login?intent=donor');
      return;
    }
    if (user.role === 'donor' || user.role === 'admin') {
      onNavigate('/offer');
      return;
    }
    onNavigate('/dashboard');
  };

  const handleFindFoodClick = () => {
    if (!user) {
      onNavigate('/login?intent=organization');
      return;
    }
    onNavigate('/donations');
  };

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  const stats = overview?.stats;
  const previews = overview?.previewDonations ?? [];

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
                Surplus Food Redistribution Platform
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 text-balance leading-[1.12]"
                style={{ fontSize: 'clamp(2.2rem, 4vw, 3.4rem)' }}
              >
                Share Food. Spread Hope. Save Tomorrow.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Turn surplus food into meaningful meals. Food Donation Connect brings food donors
                and verified community organizations together to reduce food waste and support
                communities.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={handleDonateClick}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Donate Food
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleFindFoodClick}
                  className="inline-flex items-center px-6 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Find Food
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => onNavigate(user.role === 'admin' ? '/admin' : '/dashboard')}
                    className="inline-flex items-center px-4 py-3 text-sm font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                  >
                    Open Dashboard
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[400px] rounded-xl overflow-hidden border border-slate-200 bg-emerald-50">
                <FoodImage
                  src="/src/assets/images/hero_food_connect_1796794521565.jpg"
                  alt="Kitchen staff preparing sealed containers of fresh surplus food for community organization pickup"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Section 1: Live Impact Statistics */}
          <div className="mt-12 pt-8 border-t border-slate-200">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-xs font-medium text-slate-500">Total Portions Donated</p>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-1">
                  {loading ? '...' : stats ? stats.totalPortionsDonated : 0}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Portions Rescued / Picked Up</p>
                <p className="font-display text-2xl sm:text-3xl font-bold text-emerald-800 tabular-nums mt-1">
                  {loading ? '...' : stats ? stats.rescuedPortionsCount : 0}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Active Donors</p>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-1">
                  {loading ? '...' : stats ? stats.activeDonorsCount : 0}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Verified Organizations</p>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-1">
                  {loading ? '...' : stats ? stats.verifiedOrganizationsCount : 0}
                </p>
              </div>
            </div>
            {!loading && overview && !overview.statsAvailable && (
              <p className="text-xs text-slate-500 mt-4">
                Sign in with Google to view live database impact statistics and active food listings.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            How It Works
          </h2>
          <p className="text-slate-600 mt-2 leading-relaxed">
            Every surplus meal moves through a clear, accountable process from kitchen preparation
            to verified community distribution.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <p className="font-mono text-xs font-semibold text-emerald-800">01. Donors Publish Surplus Food</p>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Log portions, preparation time, and allergens
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Restaurants, college canteens, and caterers publish available portions with pickup
              deadlines, collection locations, and optional editable AI description drafts.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <p className="font-mono text-xs font-semibold text-emerald-800">
              02. Verified Organizations Reserve Donations
            </p>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Admin-approved partners lock portions safely
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Only admin-verified shelters and food banks can claim portions. Transactional checks
              prevent expired claims, duplicate bookings, and over-allocation.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <p className="font-mono text-xs font-semibold text-emerald-800">
              03. Organizations Collect Food
            </p>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Track deadlines and confirm pickup handoff
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Coordinators follow pickup reminders in My Pickups, inspect meals at collection, and
              mark reservations completed for end-to-end history tracking.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Available Food Preview (Up to 6 non-expired active items) */}
      <section className="bg-white border-y border-slate-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Available Food Preview
              </h2>
              <p className="text-slate-600 mt-1.5 text-sm sm:text-base">
                Up to six currently open, non-expired donations ready for verified community pickup.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/donations')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:underline whitespace-nowrap"
            >
              View All Available Food
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                >
                  <div className="h-40 bg-slate-100" />
                  <div className="p-5 space-y-3">
                    <div className="h-5 bg-slate-100 rounded w-3/4" />
                    <div className="h-4 bg-slate-100 rounded w-1/2" />
                    <div className="h-8 bg-slate-100 rounded w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : previews.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-8 text-center space-y-3 bg-[#F8FAF8]">
              <Utensils className="w-7 h-7 text-emerald-700 mx-auto" aria-hidden="true" />
              <p className="font-display text-base font-semibold text-slate-900">
                {overview?.statsAvailable
                  ? 'No active surplus food listings right now'
                  : 'Sign in to browse live surplus food listings'}
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {overview?.statsAvailable
                  ? 'New donations published by restaurants and canteens appear here automatically.'
                  : 'For donor and organization privacy, live Firestore listings open immediately after signing in with Google.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate(user ? '/donations' : '/login?intent=organization')}
                className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition-colors"
              >
                {user ? 'Open Available Food' : 'Sign In to Browse Food'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {previews.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="h-40 border-b border-slate-100 bg-slate-50">
                      <FoodImage src={item.image_url} alt={item.food} className="w-full h-full" />
                    </div>
                    <div className="p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-medium text-emerald-800">
                          {item.category || 'Surplus Meal'}
                        </span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {item.available_portions} portions left
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 leading-snug">
                        {item.food}
                      </h3>
                      <div className="space-y-1.5 text-xs text-slate-600 pt-1">
                        <p className="flex items-center justify-between">
                          <span>Prepared</span>
                          <span className="tabular-nums font-medium text-slate-800">
                            {formatTime(item.prepared_at)}
                          </span>
                        </p>
                        <p className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            Pickup Deadline
                          </span>
                          <span className="tabular-nums font-medium text-slate-900">
                            {formatTime(item.pickup_end)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="font-semibold">Allergens:</strong> {item.allergens}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="px-5 pb-5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(user || overview?.mode === 'demo' ? `/donations/${item.id}` : '/login?intent=organization')
                      }
                      className="w-full px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
                    >
                      View Details
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Why Choose Us */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Why Choose Food Donation Connect
          </h2>
          <p className="text-slate-600 mt-2 leading-relaxed">
            Built around verification integrity, transparent reservations, and clear food safety
            responsibility.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Verified Organizations
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every community pantry and shelter is reviewed by platform administrators before
              receiving reservation access.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <Utensils className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Transparent Reservations
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Atomic portion locking guarantees exact portion availability without duplicate or
              conflicting reservations.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-700" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Food Safety Information
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Preparation timestamps, pickup deadlines, and declared allergens are required on
              every single donation.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <Clock className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Donation Tracking
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Follow every listing across its lifecycle—published, reserved, ready for pickup, and
              completed or cancelled.
            </p>
          </div>
        </div>
      </section>

      {/* Section 5: Social Impact & About Us */}
      <section id="impact" className="bg-white border-y border-slate-200/80 py-16">
        <div
          id="about"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
              About Us &amp; Social Impact
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Bridging daily kitchen surpluses with neighborhood meal programs
            </h2>
            <p className="text-slate-600 leading-relaxed">
              College canteens, campus events, and restaurants frequently finish service with safe,
              freshly prepared meals still untouched, while local community kitchens work hard to
              meet evening demand.
            </p>
            <p className="text-slate-600 leading-relaxed">
              Food Donation Connect removes coordination friction through structured portion listings,
              clear pickup windows, and verified organization handoffs—reducing edible food waste
              while supporting local communities.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDonateClick}
                className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition-colors"
              >
                Start Donating Surplus
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/verification')}
                className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-semibold transition-colors"
              >
                Verify Your Organization
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 h-72 sm:h-80 bg-emerald-50">
              <FoodImage
                src="/src/assets/images/food_biryani_trays_1796794522136.jpg"
                alt="Freshly cooked surplus meal trays prepared for community distribution"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Food Safety Guidelines */}
      <section id="food-safety" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Food Safety Guidelines
          </h2>
          <p className="text-slate-600 mt-2 leading-relaxed">
            Clear handling expectations protect donors, volunteer drivers, and meal recipients.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Accurate Timestamps &amp; Windows
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Donors must record exact preparation time and set realistic pickup deadlines before
              safe holding limits expire.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Mandatory Allergen Disclosure
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Common allergens including dairy, tree nuts, peanuts, wheat/gluten, soy, sesame, and
              eggs must be disclosed plainly.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Pickup Inspection &amp; Transport
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Organizations inspect packaging, temperature, and labels upon pickup and transport
              meals in clean, insulated containers.
            </p>
          </div>
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-6 flex flex-col sm:flex-row items-start gap-4">
          <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700 shrink-0">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Food Safety Responsibility Disclaimer
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">{FOOD_SAFETY_NOTICE}</p>
          </div>
        </div>
      </section>

      {/* Section 7: Sample Testimonials */}
      <section className="bg-white border-y border-slate-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Sample Testimonials
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Sample illustrative scenarios showing how dining teams and community organizations use
              the platform.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {SAMPLE_TESTIMONIALS.map((item) => (
              <blockquote
                key={item.role}
                className="bg-[#F8FAF8] border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4"
              >
                <p className="text-sm text-slate-700 leading-relaxed">&ldquo;{item.quote}&rdquo;</p>
                <footer className="text-xs font-semibold text-emerald-800">{item.role}</footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* Section 8: Frequently Asked Questions */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Answers on donor onboarding, organization verification, safety rules, and reservations.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${idx}`}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                >
                  <span className="font-display text-sm sm:text-base font-semibold text-slate-900">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div
                    id={`faq-panel-${idx}`}
                    className="px-6 pb-5 text-sm text-slate-600 leading-relaxed"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
