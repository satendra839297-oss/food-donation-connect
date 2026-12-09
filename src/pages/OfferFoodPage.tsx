import React, { useState } from 'react';
import { Sparkles, ShieldAlert } from 'lucide-react';
import { DONATION_CATEGORIES, FOOD_SAFETY_NOTICE, validateDonationInput } from '../shared/domain';
import { useAuth } from '../context/AuthContext';

function toLocalDateTimeInput(offsetMinutes: number): string {
  const d = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function OfferFoodPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, apiFetch } = useAuth();
  const [food, setFood] = useState('');
  const [category, setCategory] = useState<string>(DONATION_CATEGORIES[0]);
  const [portions, setPortions] = useState('20');
  const [preparedAt, setPreparedAt] = useState(() => toLocalDateTimeInput(-30));
  const [pickupEnd, setPickupEnd] = useState(() => toLocalDateTimeInput(240));
  const [pickupLocation, setPickupLocation] = useState('');
  const [allergens, setAllergens] = useState('');
  const [description, setDescription] = useState('');
  const [safetyAccepted, setSafetyAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiBadge, setAiBadge] = useState<string | null>(null);

  if (!user || (user.role !== 'donor' && user.role !== 'admin')) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Offer Surplus Food</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Only registered Donor accounts (restaurants, canteens, kitchens, caterers) or Admins can
          publish new food donations.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login?intent=donor')}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors"
        >
          Sign In as a Donor
        </button>
      </div>
    );
  }

  const handleGenerateAI = async () => {
    if (!food.trim()) {
      setFieldErrors((prev) => ({
        ...prev,
        food: 'Enter the food name first so the assistant can draft a description.',
      }));
      return;
    }
    setAiLoading(true);
    try {
      const data = await apiFetch<{ description: string; badge: string; mode: string }>(
        '/api/ai/generate-description',
        {
          method: 'POST',
          body: JSON.stringify({
            food: food.trim(),
            portions: Number(portions) || 10,
            prepared_at: preparedAt ? new Date(preparedAt).toISOString() : new Date().toISOString(),
            allergens: allergens.trim() || 'None specified',
          }),
        },
      );
      setDescription(data.description);
      setAiBadge(data.badge);
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.description;
        return next;
      });
      onNotify(
        'success',
        `Draft generated via ${data.badge}. Review and edit before publishing.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      food,
      category,
      portions: Number(portions),
      prepared_at: preparedAt ? new Date(preparedAt).toISOString() : '',
      pickup_end: pickupEnd ? new Date(pickupEnd).toISOString() : '',
      allergens,
      description,
      pickup_location: pickupLocation,
    };

    const validation = validateDonationInput(payload);
    const nextErrors = { ...validation.errors };
    if (!safetyAccepted) {
      nextErrors.safetyAccepted =
        'Please acknowledge food safety and allergen accuracy responsibility.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await apiFetch<{ donation: { id: string } }>('/api/donations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onNotify('success', 'Food donation published and now live in Available Food.');
      onNavigate(`/donations/${res.donation.id}`);
    } catch (err: unknown) {
      const e2 = err as Error & { errors?: Record<string, string> };
      if (e2.errors) setFieldErrors(e2.errors);
      let msg = e2.message || 'Could not publish donation.';
      if (msg.startsWith('{') && msg.includes('"operationType"')) {
        try {
          const parsed = JSON.parse(msg) as { error?: string; operationType?: string; path?: string };
          msg = `Firestore permission denied (${parsed.operationType ?? 'create'} on ${
            parsed.path ?? 'donations'
          }): ${parsed.error ?? 'Missing or insufficient permissions.'} Publish the latest firestore.rules in Firebase Console -> Firestore Database -> Rules.`;
        } catch {
          // keep original message
        }
      }
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Offer Surplus Food</h1>
        <p className="text-sm text-slate-600 mt-1">
          Publish freshly prepared surplus meals for verified community organizations to reserve.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="offer-food" className="block text-sm font-medium text-slate-800 mb-1.5">
              Food Name
            </label>
            <input
              id="offer-food"
              type="text"
              value={food}
              onChange={(e) => setFood(e.target.value)}
              placeholder="e.g., Steamed Vegetable Pulao & Dal Trays"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
              required
            />
            {fieldErrors.food && (
              <p className="text-xs text-red-700 mt-1">{fieldErrors.food}</p>
            )}
          </div>

          <div>
            <label htmlFor="offer-category" className="block text-sm font-medium text-slate-800 mb-1.5">
              Category
            </label>
            <select
              id="offer-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              {DONATION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="offer-portions"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Total Portions
            </label>
            <input
              id="offer-portions"
              type="number"
              min={1}
              max={5000}
              value={portions}
              onChange={(e) => setPortions(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-700"
              required
            />
            {fieldErrors.portions && (
              <p className="text-xs text-red-700 mt-1">{fieldErrors.portions}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="offer-prepared"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Preparation Date &amp; Time
            </label>
            <input
              id="offer-prepared"
              type="datetime-local"
              value={preparedAt}
              onChange={(e) => setPreparedAt(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-700"
              required
            />
            {fieldErrors.prepared_at && (
              <p className="text-xs text-red-700 mt-1">{fieldErrors.prepared_at}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="offer-pickup-end"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Pickup Deadline
            </label>
            <input
              id="offer-pickup-end"
              type="datetime-local"
              value={pickupEnd}
              onChange={(e) => setPickupEnd(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-700"
              required
            />
            {fieldErrors.pickup_end && (
              <p className="text-xs text-red-700 mt-1">{fieldErrors.pickup_end}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="offer-allergens"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Known Allergens
            </label>
            <input
              id="offer-allergens"
              type="text"
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              placeholder="e.g., Dairy, Tree Nuts (or None known)"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
              required
            />
            {fieldErrors.allergens && (
              <p className="text-xs text-red-700 mt-1">{fieldErrors.allergens}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="offer-location"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Pickup Dock / Counter
            </label>
            <input
              id="offer-location"
              type="text"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              placeholder="e.g., North Canteen Loading Bay 2"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label htmlFor="offer-description" className="block text-sm font-medium text-slate-800">
              Donation Description
              {aiBadge && (
                <span className="ml-2 text-xs font-medium text-emerald-800">· {aiBadge} Draft</span>
              )}
            </label>
            <button
              type="button"
              onClick={handleGenerateAI}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {aiLoading ? 'Drafting...' : 'Generate Editable AI Draft'}
            </button>
          </div>
          <textarea
            id="offer-description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe packaging, temperature status, serving style, and pickup instructions..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
            required
          />
          <p className="text-xs text-slate-500 mt-1">
            AI-generated descriptions are editable suggestions only and are never published without
            your review.
          </p>
          {fieldErrors.description && (
            <p className="text-xs text-red-700 mt-1">{fieldErrors.description}</p>
          )}
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{FOOD_SAFETY_NOTICE}</p>
          </div>
          <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={safetyAccepted}
              onChange={(e) => setSafetyAccepted(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
            />
            <span>
              I confirm preparation time and allergen details are accurate and accept donor food
              handling responsibility.
            </span>
          </label>
          {fieldErrors.safetyAccepted && (
            <p className="text-xs text-red-700">{fieldErrors.safetyAccepted}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/donations')}
            className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {submitting ? 'Publishing...' : 'Publish Donation'}
          </button>
        </div>
      </form>
    </div>
  );
}
