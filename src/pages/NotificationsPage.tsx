import { Icon } from '@/src/components/common/Icon';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';

interface NotificationsPageProps {
  onNavigate: (route: AppRoute, options?: { assignmentId?: string }) => void;
}

export function NotificationsPage({ onNavigate }: NotificationsPageProps) {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useAppState();

  return (
    <AppShell
      title="Notifications"
      currentRoute="notifications"
      onNavigate={onNavigate}
      showNotificationsButton={false}
    >
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Deadline reminders &amp; alerts
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Stay ahead of upcoming due dates and urgent coursework.
            </p>
          </div>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-label text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 whitespace-nowrap dw-focus"
            >
              Mark all as read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <section className="p-10 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col items-center text-center gap-3">
            <span className="w-11 h-11 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
              <Icon name="notifications_none" className="text-[22px]" />
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              No urgent alerts right now
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
              Reminders automatically appear here when assignments are overdue, marked urgent, or
              due within 72 hours.
            </p>
          </section>
        ) : (
          <section className="flex flex-col gap-3">
            {notifications.map((item) => {
              const iconBg =
                item.type === 'deadline'
                  ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container'
                  : item.type === 'ai'
                    ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                    : 'bg-success-container text-on-success-container';

              const iconName =
                item.type === 'deadline'
                  ? 'alarm'
                  : item.type === 'ai'
                    ? 'auto_awesome'
                    : 'check_circle';

              return (
                <article
                  key={item.id}
                  onClick={() => markNotificationRead(item.id)}
                  className={`p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border shadow-sm flex items-start justify-between gap-4 transition-opacity duration-150 ${
                    !item.read
                      ? 'border-light-primary dark:border-dark-primary'
                      : 'border-light-outline-variant dark:border-dark-outline-variant opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}
                    >
                      <Icon name={iconName} className="text-[20px]" />
                    </span>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                          {item.title}
                        </h2>
                        {!item.read && (
                          <span
                            aria-label="Unread"
                            className={`w-2 h-2 rounded-full ${
                              item.type === 'deadline'
                                ? 'bg-light-error dark:bg-dark-error'
                                : 'bg-light-primary dark:bg-dark-primary'
                            }`}
                          />
                        )}
                      </div>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {item.message}
                      </p>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {item.timestamp}
                      </span>
                    </div>
                  </div>

                  {item.actionLabel && item.targetRoute && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markNotificationRead(item.id);
                        onNavigate(item.targetRoute!, {
                          assignmentId: item.targetAssignmentId,
                        });
                      }}
                      className="font-label text-label-md text-light-primary dark:text-dark-primary shrink-0 hover:underline dw-focus rounded"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </AppShell>
  );
}
