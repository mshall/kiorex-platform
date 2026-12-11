// In-app inbox and per-channel preferences: /api/v1/me/notifications and /me/notification-preferences (same routes as the web).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";
import type { S } from "@/api/types";

export type InboxItem = S["InboxItemDto"];
export type NotificationPref = S["NotificationPreferenceDto"];

const key = { inbox: ["notifications"] as const, prefs: ["notification-prefs"] as const };

export const useInbox = (enabled = true) => useQuery({ queryKey: key.inbox, enabled, refetchInterval: 60_000, queryFn: () => send(api.GET("/api/v1/me/notifications")) });
export const useUnreadCount = (enabled: boolean) => (useInbox(enabled).data ?? []).filter((n) => !n.readAt).length;
export const useMarkRead = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => send(api.POST("/api/v1/me/notifications/{id}/read", { params: { path: { id } } })), onSettled: () => void qc.invalidateQueries({ queryKey: key.inbox }) });
};
export const useNotificationPrefs = (enabled = true) => useQuery({ queryKey: key.prefs, enabled, queryFn: () => send(api.GET("/api/v1/me/notification-preferences")) });
export const useSetNotificationPref = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { channel: NotificationPref["channel"]; enabled: boolean }) => send(api.PUT("/api/v1/me/notification-preferences/{channel}", { params: { path: { channel: v.channel } }, body: { enabled: v.enabled } })),
    onSettled: () => void qc.invalidateQueries({ queryKey: key.prefs }),
  });
};

/** Where a notification leads; unknown kinds open the appointment when they carry one, else nowhere. */
export function inboxTarget(n: Pick<InboxItem, "kind" | "bookingId">): string | null {
  if (n.kind === "WAITLIST_OFFER") return "/waitlist";
  if (n.kind === "LAB_RESULT_RELEASED") return "/lab/bookings";
  if (n.kind === "RECORD_SHARED" || n.kind === "FOLLOW_UP_DUE") return "/records";
  if (n.kind.startsWith("PHARMACY")) return "/pharmacy/orders";
  return n.bookingId ? `/appointment/${n.bookingId}` : null;
}
