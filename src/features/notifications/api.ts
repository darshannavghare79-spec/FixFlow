import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { AppNotification } from '@/types/database';

export async function fetchUserNotifications(userId: string): Promise<AppNotification[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('notifications')
    .select('id, user_id, complaint_id, title, message, is_read, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load notifications.');
  }

  return (data ?? []) as AppNotification[];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);

  if (error) {
    throw new Error(error.message || 'Unable to mark notification as read.');
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) {
    throw new Error(error.message || 'Unable to mark notifications as read.');
  }
}

export function useUserNotifications(userId: string | undefined) {
  return useQuery({
    queryKey: ['notifications', userId],
    enabled: Boolean(userId && isSupabaseConfigured && supabase),
    queryFn: () => fetchUserNotifications(userId!),
  });
}

export function useMarkNotificationRead(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
      void queryClient.invalidateQueries({ queryKey: ['shell-counts'] });
    },
  });
}

export function useMarkAllNotificationsRead(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(userId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
      void queryClient.invalidateQueries({ queryKey: ['shell-counts'] });
    },
  });
}
