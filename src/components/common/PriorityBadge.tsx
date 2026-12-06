import type { AssignmentPriority, AssignmentStatus } from '@/src/types';

interface PriorityBadgeProps {
  priority: AssignmentPriority;
  status?: AssignmentStatus;
}

export function PriorityBadge({ priority, status }: PriorityBadgeProps) {
  if (status === 'completed') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0 whitespace-nowrap">
        Completed
      </span>
    );
  }

  switch (priority) {
    case 'urgent':
      return (
        <span className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container font-label text-label-sm shrink-0 whitespace-nowrap">
          Urgent
        </span>
      );
    case 'high':
      return (
        <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0 whitespace-nowrap">
          High
        </span>
      );
    case 'medium':
      return (
        <span className="px-2.5 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm shrink-0 whitespace-nowrap">
          Medium
        </span>
      );
    case 'low':
      return (
        <span className="px-2.5 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm shrink-0 whitespace-nowrap">
          Low
        </span>
      );
  }
}
