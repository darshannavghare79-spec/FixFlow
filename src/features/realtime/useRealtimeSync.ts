import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/database';

/**
 * Subscribes to organization-scoped Supabase Realtime updates for complaints,
 * status history, and user notifications, invalidating React Query caches.
 */
export function useRealtimeSync(profile: UserProfile | null): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !profile) {
      return;
    }

    const client = supabase;
    const channel = client
      .channel(`fixflow-org-${profile.organization_id}-user-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'complaints',
          filter: `organization_id=eq.${profile.organization_id}`,
        },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: ['complaints'] });
          void queryClient.invalidateQueries({ queryKey: ['shell-counts'] });
          void queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] });
          const record = (payload.new || payload.old) as { id?: string } | undefined;
          if (record?.id) {
            void queryClient.invalidateQueries({ queryKey: ['complaint', record.id] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'status_history',
        },
        (payload) => {
          const record = payload.new as { complaint_id?: string } | undefined;
          if (record?.complaint_id) {
            void queryClient.invalidateQueries({ queryKey: ['complaint', record.complaint_id] });
          }
          void queryClient.invalidateQueries({ queryKey: ['complaints'] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['notifications', profile.id] });
          void queryClient.invalidateQueries({ queryKey: ['shell-counts'] });
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [profile, queryClient]);
}
