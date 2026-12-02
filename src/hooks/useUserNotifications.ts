import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface UserNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  ref_type: string | null;
  read_at: string | null;
  created_at: string;
}

const REMINDER_CHECK_KEY = "ca_reminder_checked";

/**
 * Notifikasi pribadi user (lonceng).
 * Sekali per hari per user, aplikasi meminta server membuat pengingat batas laporan CA
 * lalu mengirim email untuk pengingat yang baru dibuat (best-effort).
 */
export const useUserNotifications = () => {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["user-notifications", user?.id],
    queryFn: async (): Promise<UserNotification[]> => {
      const { data, error } = await supabase
        .from("user_notifications")
        .select("id, kind, title, body, link, ref_type, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as UserNotification[];
    },
    enabled: !!user?.id,
    refetchInterval: 60_000,
  });

  // Pengingat batas laporan CA — sekali per hari per user
  useEffect(() => {
    if (!user?.id) return;
    const key = `${REMINDER_CHECK_KEY}:${user.id}`;
    const today = new Date().toISOString().slice(0, 10);
    let last: string | null = null;
    try { last = localStorage.getItem(key); } catch { /* abaikan */ }
    if (last === today) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("generate_my_ca_reminders");
      if (cancelled || error) return;
      try { localStorage.setItem(key, today); } catch { /* abaikan */ }
      const ids = (data ?? []).map((r) => r.id).filter(Boolean);
      if (ids.length > 0) {
        qc.invalidateQueries({ queryKey: ["user-notifications"] });
        // email best-effort; kegagalan tidak mengganggu aplikasi
        supabase.functions.invoke("send-ca-reminder-email", { body: { ids } }).catch(() => undefined);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, qc]);

  // Realtime: notifikasi baru langsung muncul
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`user-notifications-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "user_notifications", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["user-notifications"] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, qc]);

  const markRead = useMutation({
    mutationFn: async (ids?: string[]) => {
      const { error } = await supabase.rpc("mark_my_notifications_read", { p_ids: ids ?? null });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["user-notifications"] }),
  });

  const notifications = query.data ?? [];
  const unreadCount = notifications.filter((n) => !n.read_at).length;
  return { notifications, unreadCount, isLoading: query.isLoading, markRead };
};
