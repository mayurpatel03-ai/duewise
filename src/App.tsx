import { useEffect, useState } from 'react';
import { AppStateProvider, useAppState } from '@/src/context/AppStateContext';
import { ThemeProvider } from '@/src/context/ThemeContext';
import { AIAssistantPage } from '@/src/pages/AIAssistantPage';
import { AnalyticsPage } from '@/src/pages/AnalyticsPage';
import { AssignmentFormPage } from '@/src/pages/AssignmentFormPage';
import { AssignmentsPage } from '@/src/pages/AssignmentsPage';
import { AuthPage } from '@/src/pages/AuthPage';
import { CalendarPage } from '@/src/pages/CalendarPage';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { LandingPage } from '@/src/pages/LandingPage';
import { NotificationsPage } from '@/src/pages/NotificationsPage';
import { ProfileSettingsPage } from '@/src/pages/ProfileSettingsPage';
import type { AppRoute } from '@/src/types';

interface RouteState {
  route: AppRoute;
  assignmentId?: string;
  prefillDate?: string;
}

const PUBLIC_ROUTES = new Set<AppRoute>(['landing', 'signin']);

function parseHash(): RouteState {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash || hash === 'dashboard') return { route: 'dashboard' };
  if (hash === 'assignments') return { route: 'assignments' };
  if (hash === 'assignments/new') return { route: 'new-assignment' };
  if (hash.startsWith('assignments/edit/')) {
    return {
      route: 'edit-assignment',
      assignmentId: hash.replace('assignments/edit/', ''),
    };
  }
  if (hash === 'calendar') return { route: 'calendar' };
  if (hash === 'analytics') return { route: 'analytics' };
  if (hash === 'assistant') return { route: 'assistant' };
  if (hash === 'notifications') return { route: 'notifications' };
  if (hash === 'settings') return { route: 'settings' };
  if (hash === 'landing') return { route: 'landing' };
  if (hash === 'signin') return { route: 'signin' };
  return { route: 'dashboard' };
}

function toHash(state: RouteState): string {
  switch (state.route) {
    case 'new-assignment':
      return '#/assignments/new';
    case 'edit-assignment':
      return state.assignmentId ? `#/assignments/edit/${state.assignmentId}` : '#/assignments';
    default:
      return `#/${state.route}`;
  }
}

function AppRouter() {
  const [routeState, setRouteState] = useState<RouteState>(() => parseHash());
  const { authStatus } = useAppState();

  useEffect(() => {
    const onHashChange = () => {
      setRouteState(parseHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = (
    route: AppRoute,
    options?: { assignmentId?: string; prefillDate?: string }
  ) => {
    const next: RouteState = {
      route,
      assignmentId: options?.assignmentId,
      prefillDate: options?.prefillDate,
    };
    setRouteState(next);
    const targetHash = toHash(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    if (authStatus.loading) return;
    if (authStatus.supabaseConfigured && !authStatus.authenticated && !PUBLIC_ROUTES.has(routeState.route)) {
      if (window.location.hash !== '#/signin') {
        window.location.hash = '#/signin';
      }
      setRouteState({ route: 'signin' });
    } else if (authStatus.authenticated && routeState.route === 'signin') {
      if (window.location.hash !== '#/dashboard') {
        window.location.hash = '#/dashboard';
      }
      setRouteState({ route: 'dashboard' });
    }
  }, [authStatus.loading, authStatus.supabaseConfigured, authStatus.authenticated, routeState.route]);

  if (authStatus.loading && !PUBLIC_ROUTES.has(routeState.route)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
        <div className="w-8 h-8 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin" />
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Checking your student session...
        </p>
      </div>
    );
  }

  if (authStatus.supabaseConfigured && !authStatus.authenticated && !PUBLIC_ROUTES.has(routeState.route)) {
    return <AuthPage onNavigate={handleNavigate} />;
  }

  switch (routeState.route) {
    case 'landing':
      return <LandingPage onNavigate={handleNavigate} />;
    case 'signin':
      return <AuthPage onNavigate={handleNavigate} />;
    case 'assignments':
      return <AssignmentsPage onNavigate={handleNavigate} />;
    case 'new-assignment':
      return (
        <AssignmentFormPage
          mode="create"
          prefillDate={routeState.prefillDate}
          onNavigate={handleNavigate}
        />
      );
    case 'edit-assignment':
      return (
        <AssignmentFormPage
          mode="edit"
          assignmentId={routeState.assignmentId}
          onNavigate={handleNavigate}
        />
      );
    case 'calendar':
      return <CalendarPage onNavigate={handleNavigate} />;
    case 'analytics':
      return <AnalyticsPage onNavigate={handleNavigate} />;
    case 'assistant':
      return <AIAssistantPage onNavigate={handleNavigate} />;
    case 'notifications':
      return <NotificationsPage onNavigate={handleNavigate} />;
    case 'settings':
      return <ProfileSettingsPage onNavigate={handleNavigate} />;
    case 'dashboard':
    default:
      return <DashboardPage onNavigate={handleNavigate} />;
  }
}

export default function App() {
  return (
    <ThemeProvider>
      <AppStateProvider>
        <AppRouter />
      </AppStateProvider>
    </ThemeProvider>
  );
}
