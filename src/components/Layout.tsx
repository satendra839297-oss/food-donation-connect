import React, { useState } from 'react';
import {
  ClipboardList,
  LayoutDashboard,
  Menu,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Store,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FOOD_SAFETY_NOTICE } from '../shared/domain';

interface LayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  children: React.ReactNode;
}

export function Layout({ currentPath, onNavigate, onNotify, children }: LayoutProps) {
  const { user, organization, config, logout, resetDemoData } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isWorkspaceRoute =
    currentPath.startsWith('/dashboard') ||
    currentPath.startsWith('/offer') ||
    currentPath.startsWith('/pickups') ||
    currentPath.startsWith('/verification') ||
    currentPath.startsWith('/profile') ||
    currentPath.startsWith('/admin');

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await resetDemoData();
      onNotify('success', 'Demo dataset reset to the initial 20-portion scenario.');
      onNavigate('/donations');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to reset demo data.');
    } finally {
      setResetting(false);
    }
  };

  const sidebarItems = [
    { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, show: Boolean(user) },
    { label: 'Available Food', path: '/donations', icon: Store, show: true },
    {
      label: 'Offer Food',
      path: '/offer',
      icon: PlusCircle,
      show: !user || user.role === 'donor' || user.role === 'admin',
    },
    {
      label: 'My Pickups',
      path: '/pickups',
      icon: ClipboardList,
      show: !user || user.role === 'organization' || user.role === 'admin',
    },
    {
      label: 'Org Verification',
      path: '/verification',
      icon: UserCheck,
      show: !user || user.role === 'organization',
    },
    {
      label: 'Profile Settings',
      path: '/profile',
      icon: User,
      show: Boolean(user),
    },
    {
      label: 'Admin Console',
      path: '/admin',
      icon: ShieldCheck,
      show: user?.role === 'admin',
    },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF8] text-slate-900">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-emerald-900 whitespace-nowrap shrink-0 flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded"
          >
            <span
              className="w-7 h-7 rounded-lg bg-emerald-800 text-white inline-flex items-center justify-center text-xs font-bold shrink-0"
              aria-hidden="true"
            >
              FD
            </span>
            <span>Food Donation Connect</span>
          </a>

          {/* Primary Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600"
          >
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-emerald-800 ${
                currentPath === '/' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Home
            </a>
            <a
              href="/#about"
              onClick={(e) => handleLink(e, '/#about')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-800"
            >
              About Us
            </a>
            <a
              href="/donations"
              onClick={(e) => handleLink(e, '/donations')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-emerald-800 ${
                currentPath.startsWith('/donations') ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Available Food
            </a>
            <a
              href="/#how-it-works"
              onClick={(e) => handleLink(e, '/#how-it-works')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-800"
            >
              How It Works
            </a>
            <a
              href="/#impact"
              onClick={(e) => handleLink(e, '/#impact')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-800"
            >
              Impact
            </a>
          </nav>

          {/* Right Auth / Workspace Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <div className="hidden lg:flex items-center gap-3">
                <a
                  href={user.role === 'admin' ? '/admin' : '/dashboard'}
                  onClick={(e) => handleLink(e, user.role === 'admin' ? '/admin' : '/dashboard')}
                  className="px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Dashboard
                </a>
                <a
                  href="/profile"
                  onClick={(e) => handleLink(e, '/profile')}
                  className="px-2.5 py-2 text-xs font-medium text-slate-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
                >
                  Profile
                </a>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onNavigate('/login');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-2.5">
                <a
                  href="/login"
                  onClick={(e) => handleLink(e, '/login')}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-emerald-900 whitespace-nowrap shrink-0"
                >
                  Sign In
                </a>
                <a
                  href="/login?intent=organization"
                  onClick={(e) => handleLink(e, '/login?intent=organization')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
                >
                  Get Started
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Responsive Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {[
              { label: 'Home', path: '/' },
              { label: 'About Us', path: '/#about' },
              { label: 'Available Food', path: '/donations' },
              { label: 'How It Works', path: '/#how-it-works' },
              { label: 'Impact', path: '/#impact' },
              ...(user
                ? [
                    { label: 'Dashboard', path: '/dashboard' },
                    ...(user.role === 'donor' || user.role === 'admin'
                      ? [{ label: 'Offer Food', path: '/offer' }]
                      : []),
                    ...(user.role === 'organization' || user.role === 'admin'
                      ? [{ label: 'My Pickups', path: '/pickups' }]
                      : []),
                    ...(user.role === 'organization'
                      ? [{ label: 'Org Verification', path: '/verification' }]
                      : []),
                    { label: 'Profile Settings', path: '/profile' },
                    ...(user.role === 'admin' ? [{ label: 'Admin Console', path: '/admin' }] : []),
                  ]
                : []),
            ].map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleLink(e, item.path)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                    onNavigate('/login');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50"
                >
                  Sign Out ({user.name})
                </button>
              ) : (
                <>
                  <a
                    href="/login"
                    onClick={(e) => handleLink(e, '/login')}
                    className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Sign In
                  </a>
                  <a
                    href="/login?intent=organization"
                    onClick={(e) => handleLink(e, '/login?intent=organization')}
                    className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-white bg-emerald-800 text-center"
                  >
                    Get Started
                  </a>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Transparent Demo Mode Notice (non-sticky) */}
      {config.mode === 'demo' && (
        <div className="bg-emerald-950 text-emerald-50 text-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
            <p className="leading-relaxed">
              <strong className="font-semibold">Demo Mode:</strong> Server-backed simulation
              (Firebase credentials not configured).
              {user && (
                <span className="ml-2 text-emerald-200">
                  Signed in as <strong>{user.name}</strong> ({user.role}
                  {organization ? ` · ${organization.verification_status}` : ''})
                </span>
              )}
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <a
                href="/login"
                onClick={(e) => handleLink(e, '/login')}
                className="underline hover:text-white whitespace-nowrap"
              >
                Switch Role
              </a>
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-800 hover:bg-emerald-700 text-white font-medium transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {resetting ? 'Resetting...' : 'Reset Demo Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workspace layout with Sidebar on dashboard/app routes, or full-bleed on landing/public routes */}
      {isWorkspaceRoute ? (
        <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col lg:flex-row gap-8">
          <aside className="lg:w-64 shrink-0">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              {user ? (
                <div className="pb-3 border-b border-slate-100">
                  <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {user.role.charAt(0).toUpperCase() + user.role.slice(1)} Account
                  </p>
                  {organization && (
                    <p className="text-xs text-emerald-800 font-medium mt-1 truncate">
                      {organization.name} ({organization.verification_status})
                    </p>
                  )}
                </div>
              ) : (
                <div className="pb-3 border-b border-slate-100">
                  <p className="text-sm font-semibold text-slate-900">Guest Session</p>
                  <p className="text-xs text-slate-500 mt-0.5">Sign in to manage actions</p>
                </div>
              )}

              <nav aria-label="Workspace navigation" className="space-y-1">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  const active = currentPath === item.path;
                  return (
                    <a
                      key={item.path}
                      href={item.path}
                      onClick={(e) => handleLink(e, item.path)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        active
                          ? 'bg-emerald-50 text-emerald-900 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">{item.label}</span>
                    </a>
                  );
                })}
              </nav>
            </div>
          </aside>
          <main className="flex-1 min-w-0">{children}</main>
        </div>
      ) : (
        <main className="flex-1">{children}</main>
      )}

      {/* Professional Footer */}
      <footer className="bg-white border-t border-slate-200 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="font-display font-bold text-slate-900">Food Donation Connect</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Connecting food donors, restaurants, and college canteens with verified community
                organizations to reduce surplus food waste.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
              <a href="/#about" onClick={(e) => handleLink(e, '/#about')} className="hover:text-emerald-800">
                About
              </a>
              <a href="/contact" onClick={(e) => handleLink(e, '/contact')} className="hover:text-emerald-800">
                Contact
              </a>
              <a href="/privacy" onClick={(e) => handleLink(e, '/privacy')} className="hover:text-emerald-800">
                Privacy Policy
              </a>
              <a href="/terms" onClick={(e) => handleLink(e, '/terms')} className="hover:text-emerald-800">
                Terms
              </a>
              <a href="/#food-safety" onClick={(e) => handleLink(e, '/#food-safety')} className="hover:text-emerald-800">
                Food Safety Guidelines
              </a>
            </div>
          </div>
          <p className="text-xs text-slate-600 border-t border-slate-100 pt-4 leading-relaxed">
            <strong className="text-slate-800">Food Safety Notice:</strong> {FOOD_SAFETY_NOTICE}
          </p>
        </div>
      </footer>
    </div>
  );
}
