import { useEffect, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';

interface SidebarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  route: AppRoute;
  label: string;
  icon: string;
  showBadge?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { route: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { route: 'assignments', label: 'Assignments', icon: 'assignment' },
  { route: 'calendar', label: 'Calendar', icon: 'calendar_month' },
  { route: 'analytics', label: 'Analytics', icon: 'analytics' },
  { route: 'assistant', label: 'AI Assistant', icon: 'auto_awesome' },
  { route: 'notifications', label: 'Notifications', icon: 'notifications', showBadge: true },
  { route: 'settings', label: 'Profile & Settings', icon: 'settings' },
];

export function Sidebar({
  currentRoute,
  onNavigate,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const { profile, unreadNotificationCount, signOutSupabase } = useAppState();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [profile.avatarUrl]);

  const initials =
    profile.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'DW';

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-light-inverse-surface/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Sidebar"
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 min-h-screen shrink-0 bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between p-4 transform transition-transform duration-200 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => handleNavClick('landing')}
              className="flex items-center gap-2.5 text-left rounded dw-focus"
            >
              <span className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <Icon name="school" className="text-[20px]" />
              </span>
              <div className="flex flex-col">
                <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface leading-tight whitespace-nowrap">
                  DueWise
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                  Fall 2026
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="lg:hidden p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                currentRoute === item.route ||
                (item.route === 'assignments' &&
                  (currentRoute === 'new-assignment' || currentRoute === 'edit-assignment'));

              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNavClick(item.route)}
                  aria-current={isActive ? 'page' : undefined}
                  className={
                    isActive
                      ? 'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg text-left dw-focus'
                      : 'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg transition-colors duration-150 text-left dw-focus'
                  }
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon name={item.icon} className="text-[20px]" />
                    <span>{item.label}</span>
                  </span>
                  {item.showBadge && unreadNotificationCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-label text-label-sm tabular-nums">
                      {unreadNotificationCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Student Footer Card */}
        <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => handleNavClick('settings')}
            className="flex items-center gap-2.5 min-w-0 text-left rounded dw-focus"
          >
            {!imgError ? (
              <img
                src={profile.avatarUrl}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-9 h-9 rounded-full object-cover shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
              />
            ) : (
              <span className="w-9 h-9 rounded-full shrink-0 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center font-label text-label-md">
                {initials}
              </span>
            )}
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                {profile.fullName}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {profile.shortTagline}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              void signOutSupabase();
              handleNavClick('signin');
            }}
            aria-label="Sign out"
            className="p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
          >
            <Icon name="logout" className="text-[18px]" />
          </button>
        </div>
      </aside>
    </>
  );
}
