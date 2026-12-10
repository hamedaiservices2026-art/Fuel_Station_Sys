import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBackend } from "../../app/backend-context";
import { fmtTime, useT } from "../../app/i18n";
import { Icon } from "../../app/brand";

/** Unread count in the top bar; opening the list marks what it shows as read. */
export function NotificationBell() {
  const t = useT();
  const backend = useBackend();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const notices = useQuery({
    queryKey: ["notifications"],
    queryFn: () => backend.notifications(),
    refetchInterval: 60_000,
  });
  const markRead = useMutation({
    mutationFn: (ids: string[]) => backend.markRead(ids),
    onSuccess: () => client.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const list = notices.data ?? [];
  const unread = list.filter((n) => !n.readAt);
  return (
    <div className="bell">
      <button
        className="iconbtn"
        aria-expanded={open}
        aria-label={`${t("notifications")} (${unread.length})`}
        onClick={() => {
          setOpen(!open);
          if (!open && unread.length > 0) markRead.mutate(unread.map((n) => n.id));
        }}
      >
        <Icon name="bell" />
        {unread.length > 0 && <span className="badge num">{unread.length}</span>}
      </button>
      {open && (
        <div className="bell-list card" role="dialog" aria-label={t("notifications")}>
          <h3>{t("notifications")}</h3>
          {list.length === 0 ? (
            <p className="mut">{t("noNotifications")}</p>
          ) : (
            <ul>
              {list.map((n) => (
                <li key={n.id} className={n.readAt ? "" : "new"}>
                  <span>{t(`n_${n.kind}`)}</span>
                  <span className="mut sm num">{fmtTime(n.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
