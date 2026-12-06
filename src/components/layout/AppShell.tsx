import React, { useState } from 'react';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { TopBar } from '@/src/components/layout/TopBar';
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
        {children}
      </div>
    </div>
  );
}
