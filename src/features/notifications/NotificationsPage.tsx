import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useUserNotifications,
} from '@/features/notifications/api';
import type { AppNotification } from '@/types/database';
import { formatRelativeTime, getErrorMessage } from '@/utils/formatters';

function getNotificationMeta(title: string): {
  icon: string;
  badgeStyle: string;
  actionLabel: string;
  isConfirmationAction: boolean;
} {
  const lower = title.toLowerCase();
  if (lower.includes('confirmation') || lower.includes('verified')) {
    return {
      icon: 'task_alt',
      badgeStyle: 'bg-success-container text-on-success-container',
      actionLabel: 'Confirm Repair',
      isConfirmationAction: true,
    };
  }
  if (lower.includes('assigned')) {
    return {
      icon: 'person_add',
      badgeStyle: 'bg-accent-container text-on-accent-container',
      actionLabel: 'View Details',
      isConfirmationAction: false,
    };
  }
  if (lower.includes('reopened')) {
    return {
      icon: 'replay',
      badgeStyle: 'bg-light-error-container text-light-on-error-container',
      actionLabel: 'View Details',
      isConfirmationAction: false,
    };
  }
  return {
    icon: 'engineering',
    badgeStyle: 'bg-warning-container text-on-warning-container',
    actionLabel: 'View Details',
    isConfirmationAction: false,
  };
}

export function NotificationsPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const notificationsQuery = useUserNotifications(profile?.id);
  const markReadMutation = useMarkNotificationRead(profile?.id);
  const markAllMutation = useMarkAllNotificationsRead(profile?.id);

  if (!profile) return null;

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleOpenNotification = async (notification: AppNotification) => {
    if (!notification.is_read) {
      try {
        await markReadMutation.mutateAsync(notification.id);
      } catch {
        // Navigate even if read update encounters a transient error
      }
    }
    if (notification.complaint_id) {
      navigate(`/complaints/${notification.complaint_id}`);
    }
  };

  return (
    <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
      {/* Page Header matching Stitch design/reporter_notifications/code.html */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">
            Notifications &amp; Updates
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Stay informed about technician assignments, repair progress, and completed work.
          </p>
        </div>
        <button
          type="button"
          disabled={unreadCount === 0 || markAllMutation.isPending}
          onClick={() => void markAllMutation.mutate()}
          className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors duration-state-change disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            done_all
          </span>
          <span>
            {markAllMutation.isPending ? 'Marking...' : 'Mark all as read'}
          </span>
        </button>
      </div>

      {markAllMutation.isError && (
        <ErrorBanner
          title="Could not update notifications"
          message={getErrorMessage(markAllMutation.error)}
        />
      )}

      {notificationsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : notificationsQuery.isError ? (
        <ErrorBanner
          title="Unable to load notifications"
          message={getErrorMessage(notificationsQuery.error)}
          onRetry={() => void notificationsQuery.refetch()}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon="notifications_none"
          title="You're all caught up"
          description="Updates about complaint assignments, repair progress, and verifications will appear here."
        />
      ) : (
        <section
          aria-label="Notifications list"
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm divide-y divide-light-outline-variant/40"
        >
          {notifications.map((item) => {
            const meta = getNotificationMeta(item.title);
            return (
              <div
                key={item.id}
                className={`p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md transition-colors ${
                  !item.is_read ? 'bg-accent-container/20' : ''
                }`}
              >
                <div className="flex items-start gap-gutter-md min-w-0">
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${meta.badgeStyle}`}
                  >
                    <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                      {meta.icon}
                    </span>
                  </span>
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex items-center gap-gutter-sm">
                      {!item.is_read && (
                        <span
                          aria-label="Unread notification"
                          className="w-2 h-2 rounded-full bg-accent shrink-0"
                        />
                      )}
                      <span
                        className={`font-label text-label-lg ${
                          !item.is_read ? 'text-light-primary' : 'text-light-on-surface'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {item.message}
                    </p>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-gutter-sm shrink-0">
                  {!item.is_read && (
                    <button
                      type="button"
                      disabled={markReadMutation.isPending}
                      onClick={() => void markReadMutation.mutate(item.id)}
                      className="inline-flex items-center justify-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm hover:text-light-primary"
                    >
                      Mark read
                    </button>
                  )}
                  {item.complaint_id && (
                    <button
                      type="button"
                      onClick={() => void handleOpenNotification(item)}
                      className={`inline-flex items-center justify-center min-h-[40px] px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ${
                        meta.isConfirmationAction
                          ? 'bg-success text-on-success hover:opacity-90'
                          : 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low'
                      }`}
                    >
                      {meta.actionLabel}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
