import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Mail, ShieldCheck, User, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProfilePage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, organization, updateProfile, config } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [orgName, setOrgName] = useState(user?.organization_name ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setOrgName(user.organization_name ?? '');
    }
  }, [user]);

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Profile &amp; Account Settings</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Sign in to view your account role, organization verification status, and manage your display name.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        organization_name: orgName.trim() || undefined,
      });
      onNotify('success', 'Profile details updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Profile &amp; Account Settings
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your display details and review your verified account permissions.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">Account Summary</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="space-y-1">
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              Email Address
            </p>
            <p className="font-medium text-slate-900 break-all">{user.email}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <User className="w-3.5 h-3.5" aria-hidden="true" />
              Assigned Role
            </p>
            <p className="font-medium text-slate-900 capitalize">
              {user.role}{' '}
              <span className="text-xs font-normal text-slate-500">
                (Managed securely; cannot be self-escalated)
              </span>
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Account Mode</p>
            <p className="font-medium text-slate-900">
              {config.mode === 'firebase' ? 'Firebase Live Account' : 'Demo Simulation Account'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Account ID</p>
            <p className="font-mono text-xs text-slate-700 break-all">{user.id}</p>
          </div>
        </div>

        {organization && (
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              {organization.verified && organization.verification_status === 'verified' ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-emerald-800">
                    Verified Organization: {organization.name}
                  </span>
                </>
              ) : organization.verification_status === 'rejected' ? (
                <>
                  <XCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-red-700">
                    Verification Rejected: {organization.name}
                  </span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-amber-800 capitalize">
                    {organization.name} · Verification {organization.verification_status}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/verification')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Manage Verification
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-slate-900">Edit Display Profile</h2>
        <div>
          <label htmlFor="profile-name" className="block text-sm font-medium text-slate-800 mb-1">
            Full Name
          </label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={2}
            maxLength={80}
            required
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>

        <div>
          <label htmlFor="profile-org-name" className="block text-sm font-medium text-slate-800 mb-1">
            Kitchen / Organization Display Name
          </label>
          <input
            id="profile-org-name"
            type="text"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            maxLength={120}
            placeholder="e.g., North Campus Canteen"
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
          <p className="text-xs text-slate-500 mt-1">
            Note: Community organization verification approvals remain tied to your admin-reviewed
            verification application.
          </p>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
