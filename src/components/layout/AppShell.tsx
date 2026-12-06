import React, { useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { TopBar } from '@/src/components/layout/TopBar';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';

interface AppShellProps {
  title: string;
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  showSearch?: boolean;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  showNewAssignmentButton?: boolean;
  showNotificationsButton?: boolean;
  children: React.ReactNode;
}

export function AppShell({
  title,
  currentRoute,
  onNavigate,
  showSearch = false,
  searchQuery = '',
  onSearchChange,
  showNewAssignmentButton = true,
  showNotificationsButton = true,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { authStatus, dismissSyncError, refreshSupabaseAssignments } = useAppState();

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface">
      <Sidebar
        currentRoute={currentRoute}
        onNavigate={onNavigate}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          title={title}
          onOpenSidebar={() => setMobileMenuOpen(true)}
          onNavigate={onNavigate}
          showSearch={showSearch}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          showNewAssignmentButton={showNewAssignmentButton}
          showNotificationsButton={showNotificationsButton}
        />

        {authStatus.syncError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3.5 rounded-md bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <Icon name="error" className="text-[18px] shrink-0" />
              <span className="font-body text-body-sm">{authStatus.syncError}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshSupabaseAssignments()}
                className="px-2.5 py-1 rounded border border-current font-label text-label-sm hover:opacity-80 dw-focus"
              >
                Retry sync
              </button>
              <button
                type="button"
                onClick={dismissSyncError}
                aria-label="Dismiss error"
                className="p-1 rounded hover:opacity-80 dw-focus"
              >
                <Icon name="close" className="text-[16px]" />
              </button>
            </div>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
