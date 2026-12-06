import { Icon } from '@/src/components/common/Icon';
import { ThemeToggle } from '@/src/components/common/ThemeToggle';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';

interface TopBarProps {
  title: string;
  onOpenSidebar: () => void;
  onNavigate: (route: AppRoute) => void;
  showSearch?: boolean;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  showNewAssignmentButton?: boolean;
  showNotificationsButton?: boolean;
}

export function TopBar({
  title,
  onOpenSidebar,
  onNavigate,
  showSearch = false,
  searchQuery = '',
  onSearchChange,
  showNewAssignmentButton = true,
  showNotificationsButton = true,
}: TopBarProps) {
  const { unreadNotificationCount } = useAppState();

  return (
    <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation"
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shrink-0 dw-focus"
        >
          <Icon name="menu" className="text-[20px]" />
        </button>
        <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface truncate">
          {title}
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {showSearch && onSearchChange && (
          <div className="hidden md:flex relative items-center w-64">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none flex items-center">
              <Icon name="search" className="text-[18px]" />
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search assignments..."
              aria-label="Search assignments"
              className="w-full pl-9 pr-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
            />
          </div>
        )}

        {showNewAssignmentButton && (
          <button
            type="button"
            onClick={() => onNavigate('new-assignment')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity duration-150 whitespace-nowrap shrink-0 dw-focus"
          >
            <Icon name="add" className="text-[18px]" />
            <span className="font-label text-label-lg hidden sm:inline">New assignment</span>
          </button>
        )}

        <ThemeToggle />

        {showNotificationsButton && (
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            aria-label="Notifications"
            className="relative inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 shrink-0 dw-focus"
          >
            <Icon name="notifications" className="text-[20px]" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-light-error dark:bg-dark-error" />
            )}
          </button>
        )}
      </div>
    </header>
  );
}
