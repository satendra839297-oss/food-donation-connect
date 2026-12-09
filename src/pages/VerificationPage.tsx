import React, { useEffect, useState } from 'react';
import { Clock, ShieldCheck, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function VerificationPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, organization, apiFetch, refreshMe } = useAuth();
  const [name, setName] = useState(organization?.name ?? '');
  const [contact, setContact] = useState(organization?.contact ?? '');
  const [address, setAddress] = useState(organization?.address ?? '');
  const [regNumber, setRegNumber] = useState(organization?.registration_number ?? '');
  const [notes, setNotes] = useState(organization?.notes ?? '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (organization) {
      setName(organization.name);
      setContact(organization.contact);
      setAddress(organization.address ?? '');
      setRegNumber(organization.registration_number ?? '');
      setNotes(organization.notes ?? '');
    }
  }, [organization]);

  if (!user || user.role !== 'organization') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Organization Verification
        </h1>
        <p className="text-sm text-slate-600">
          Only community organization accounts submit verification applications. Admins review and
          approve organizations in the Admin Console.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login?intent=organization')}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold"
        >
          Sign In as an Organization
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/organizations/verification', {
        method: 'POST',
        body: JSON.stringify({
          name,
          contact,
          address,
          registration_number: regNumber,
          notes,
        }),
      });
      await refreshMe();
      onNotify('success', 'Verification application submitted for admin review.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const status = organization?.verification_status ?? 'unsubmitted';

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Organization Verification
        </h1>
        <p className="text-sm text-slate-600">
          Community kitchens, shelters, and pantries must be verified by an administrator before
          reserving surplus meals.
        </p>

        <div className="pt-2 flex items-center gap-2.5 text-sm font-semibold">
          {status === 'verified' ? (
            <>
              <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              <span className="text-emerald-800">
                Verified Organization · Authorized to Reserve Food
              </span>
            </>
          ) : status === 'rejected' ? (
            <>
              <XCircle className="w-5 h-5 text-red-700" aria-hidden="true" />
              <span className="text-red-700">Status: Rejected (Update details and resubmit)</span>
            </>
          ) : (
            <>
              <Clock className="w-5 h-5 text-amber-700" aria-hidden="true" />
              <span className="text-amber-800 capitalize">
                Status: {status === 'pending' ? 'Pending Admin Review' : 'Unsubmitted'}
              </span>
            </>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Verification Details
        </h2>

        <div>
          <label htmlFor="ver-name" className="block text-sm font-medium text-slate-800 mb-1">
            Organization Name
          </label>
          <input
            id="ver-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., GreenPlate Community Kitchen"
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ver-contact" className="block text-sm font-medium text-slate-800 mb-1">
              Primary Contact (Email &amp; Phone)
            </label>
            <input
              id="ver-contact"
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="coordinator@org.org · (555) 234-8891"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
              required
            />
          </div>

          <div>
            <label htmlFor="ver-reg" className="block text-sm font-medium text-slate-800 mb-1">
              NGO / Charity Registration ID
            </label>
            <input
              id="ver-reg"
              type="text"
              value={regNumber}
              onChange={(e) => setRegNumber(e.target.value)}
              placeholder="e.g., NGO-2026-4410"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ver-address" className="block text-sm font-medium text-slate-800 mb-1">
            Distribution Address
          </label>
          <input
            id="ver-address"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street address and community hall"
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>

        <div>
          <label htmlFor="ver-notes" className="block text-sm font-medium text-slate-800 mb-1">
            Food Transport &amp; Handling Capacity
          </label>
          <textarea
            id="ver-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe insulated containers, refrigeration capacity, and meal service schedule..."
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors disabled:opacity-50"
        >
          {submitting
            ? 'Submitting...'
            : status === 'verified'
            ? 'Update & Request Re-verification'
            : 'Submit Verification Application'}
        </button>
      </form>
    </div>
  );
}
