import type { ReactNode } from "react";
import type { Outcome } from "@okten/gateway";
import { useT } from "./i18n";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="f">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** A refused command, in the user's language where the code is known. */
export function RefusalNote({
  refusal,
}: {
  refusal: Extract<Outcome, { status: "refused" }> | null;
}) {
  const t = useT();
  if (!refusal) return null;
  const details = Array.isArray(refusal.details)
    ? (refusal.details as { code?: string }[]).map((d) => t(d.code ?? "")).filter(Boolean)
    : [];
  return (
    <div className="note e" role="alert">
      <b>{t("refused")}: </b>
      {t(refusal.code) === refusal.code ? refusal.message : t(refusal.code)}
      {details.length > 0 && <div className="sm">{[...new Set(details)].join("، ")}</div>}
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  new: "info",
  taken: "info",
  approved: "info",
  assigned: "warn",
  accepted: "warn",
  in_transit: "warn",
  delivered: "warn",
  completed: "ok",
  variance: "bad",
  rejected: "bad",
  not_delivered: "bad",
  cancelled: "",
};

export function StatusPill({ status }: { status: string }) {
  const t = useT();
  return <span className={`pill ${STATUS_TONE[status] ?? ""}`}>{t(status)}</span>;
}

export function Num({ children }: { children: ReactNode }) {
  return <span className="num">{children}</span>;
}

/** A step kept on this phone to send later (ADR 0013). */
export function QueuedNote({ queued }: { queued: boolean }) {
  const t = useT();
  return queued ? (
    <div className="note i" role="status">
      {t("savedOnPhone")}
    </div>
  ) : null;
}

/** The stops a request passes, in order; taken/accepted sit on the stop before them. */
const ROUTE = ["new", "approved", "assigned", "in_transit", "delivered", "completed"] as const;
const STOP_OF: Record<string, number> = {
  new: 0,
  taken: 0,
  approved: 1,
  assigned: 2,
  accepted: 2,
  in_transit: 3,
  delivered: 4,
  completed: 5,
  variance: 5,
};

/**
 * Where a request is on its way from the station to the receipt, drawn as a road with stops.
 * Stopped requests (rejected, cancelled, not delivered) have no road; their pill says it.
 */
export function RouteStrip({ status }: { status: string }) {
  const t = useT();
  const at = STOP_OF[status];
  if (at === undefined) return null;
  const end = status === "variance" ? "bad" : status === "completed" ? "done" : "";
  return (
    <ol className={`route ${end}`} aria-label={t(status)}>
      {ROUTE.map((stop, i) => (
        <li
          key={stop}
          className={i < at ? "past" : i === at ? "here" : ""}
          aria-current={i === at ? "step" : undefined}
        >
          <i aria-hidden="true" />
          {/* Drawn by CSS from data-label, so the road does not repeat the status pill's text. */}
          <span aria-hidden="true" data-label={t(i === at ? status : stop)} />
        </li>
      ))}
    </ol>
  );
}
