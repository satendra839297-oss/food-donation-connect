import { ArrowLeft, Mail, ShieldAlert } from 'lucide-react';
import { FOOD_SAFETY_NOTICE } from '../shared/domain';

export function InfoPage({
  page,
  onNavigate,
}: {
  page: 'privacy' | 'terms' | 'contact';
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-800"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Welcome Page
      </button>

      {page === 'privacy' && (
        <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Privacy Policy
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Food Donation Connect collects only the information necessary to coordinate surplus food
            recovery between food donors and verified community organizations.
          </p>
          <section className="space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Data Collection &amp; Access Controls
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Account profiles, organization verification details, and reservation histories are stored
              with strict role-based isolation. Public homepage previews and donation cards never expose
              private email addresses, contact numbers, or user identifiers.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Authentication &amp; Records
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              When configured with Firebase Authentication, sign-in relies on Google Sign-In with verified
              email addresses. You can review or update your display profile anytime from Profile &amp;
              Account Settings.
            </p>
          </section>
        </article>
      )}

      {page === 'terms' && (
        <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Terms of Use
          </h1>
          <section className="space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Platform Coordination Role
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Food Donation Connect provides coordination tools for publishing surplus food listings,
              verifying recipient community organizations, and tracking reservations and pickups.
            </p>
          </section>
          <section className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Food Safety Disclaimer
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed">{FOOD_SAFETY_NOTICE}</p>
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Organization Verification &amp; Conduct
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Only verified community organizations may reserve surplus portions. Organizations must
              honor pickup deadlines or cancel reservations promptly so portions return to availability.
            </p>
          </section>
        </article>
      )}

      {page === 'contact' && (
        <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Contact Food Donation Connect
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Questions about onboarding a kitchen donor, completing community organization verification,
            or reporting a listing issue? Reach the coordination team directly.
          </p>
          <div className="border border-slate-200 rounded-lg p-5 space-y-3 bg-slate-50/50">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
              <Mail className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>Platform Coordinator Support</span>
            </div>
            <p className="text-sm text-slate-600">
              For verification status inquiries, donor onboarding, or food safety reporting, contact:{' '}
              <a
                href="mailto:satendra839297@gmail.com"
                className="font-semibold text-emerald-800 hover:underline"
              >
                satendra839297@gmail.com
              </a>
            </p>
          </div>
        </article>
      )}
    </div>
  );
}
