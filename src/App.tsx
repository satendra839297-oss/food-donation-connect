import { useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { ToastBanner, type ToastMessage } from './components/Toast';
import { HomePage } from './pages/HomePage';
import { DonationsPage } from './pages/DonationsPage';
import { OfferFoodPage } from './pages/OfferFoodPage';
import { DonationDetailsPage } from './pages/DonationDetailsPage';
import { MyPickupsPage } from './pages/MyPickupsPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { VerificationPage } from './pages/VerificationPage';
import { AdminPage } from './pages/AdminPage';
import { ProfilePage } from './pages/ProfilePage';
import { InfoPage } from './pages/InfoPages';

function getCurrentRoute(): string {
  return `${window.location.pathname || '/'}${window.location.search}${window.location.hash}`;
}

function AppRouter() {
  const [route, setRoute] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && window.location.pathname === '/') {
      return '/donations';
    }
    return getCurrentRoute();
  });
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const pathname = route.split('?')[0].split('#')[0] || '/';

  useEffect(() => {
    const onPopState = () => {
      setRoute(getCurrentRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const [pathAndSearch, hashPart] = nextPath.split('#');
    const cleanTarget = pathAndSearch || '/';
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (cleanTarget !== currentFull || (hashPart ? `#${hashPart}` : '') !== window.location.hash) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextPath);

    if (hashPart) {
      window.setTimeout(() => {
        const el = document.getElementById(hashPart);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 5000);
  }, []);

  const renderPage = () => {
    if (pathname === '/' || pathname === '') {
      return <HomePage onNavigate={navigate} />;
    }
    if (pathname === '/donations') {
      return <DonationsPage onNavigate={navigate} />;
    }
    if (pathname.startsWith('/donations/')) {
      const donationId = pathname.slice('/donations/'.length).split('/')[0];
      return (
        <DonationDetailsPage
          donationId={donationId}
          onNavigate={navigate}
          onNotify={notify}
        />
      );
    }
    if (pathname === '/offer') {
      return <OfferFoodPage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/pickups') {
      return <MyPickupsPage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/login') {
      return <LoginPage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/dashboard') {
      return <DashboardPage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/verification') {
      return <VerificationPage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/profile') {
      return <ProfilePage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/admin') {
      return <AdminPage onNavigate={navigate} onNotify={notify} />;
    }
    if (pathname === '/privacy') {
      return <InfoPage page="privacy" onNavigate={navigate} />;
    }
    if (pathname === '/terms') {
      return <InfoPage page="terms" onNavigate={navigate} />;
    }
    if (pathname === '/contact') {
      return <InfoPage page="contact" onNavigate={navigate} />;
    }
    return <HomePage onNavigate={navigate} />;
  };

  return (
    <Layout currentPath={pathname} onNavigate={navigate} onNotify={notify}>
      {renderPage()}
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
