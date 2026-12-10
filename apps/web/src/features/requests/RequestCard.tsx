import { useState } from "react";
import { fuelRequest } from "@okten/domain";
import type { Catalog, Profile, RequestRow } from "../../backend/types";
import { useCommand } from "../../app/backend-context";
import { fmtLitres, fmtTime, useName, useT } from "../../app/i18n";
import { Field, Num, QueuedNote, RefusalNote, RouteStrip, StatusPill } from "../../app/ui";
import { actionsFor } from "./actions";
import { CapacityWarning } from "./CapacityWarning";
import { ConfirmReceiptForm } from "./ConfirmReceiptForm";
import { JobLinkIssuer } from "./JobLinkIssuer";
import { DriverPickForm } from "../drivers/DriverPickForm";

/** Actions with a form of their own rather than the simple field list. */
const FORMS = new Set(["ConfirmReceipt", "IssueJobLink", "CarrierAccept", "AssignDriver"]);

type FieldSpec =
  | { name: string; label: string; kind: "text" | "optional" }
  | { name: string; label: string; kind: "number"; initial?: number }
  | { name: string; label: string; kind: "select"; options: { value: string; label: string }[] };

/** One request: what it is, where it stands, and the buttons the user may press. */
export function RequestCard({
  request: r,
  me,
  catalog,
  requests,
}: {
  request: RequestRow;
  me: Profile;
  catalog: Catalog;
  /** Every request the user can see, for the capacity warning. */
  requests: RequestRow[];
}) {
  const t = useT();
  const name = useName();
  const [open, setOpen] = useState<string | null>(null);
  const command = useCommand();
  const product = catalog.products.find((p) => p.id === r.productId);
  const station = catalog.stations.find((s) => s.id === r.deliveryStationId);
  const carrier = catalog.carriers.find((c) => c.id === r.job?.carrierId);
  const actions = actionsFor(r, me);

  const carriers = catalog.carriers.map((c) => ({ value: c.id, label: name(c) }));
  const specs: Record<string, FieldSpec[]> = {
    Reject: [{ name: "reason", label: t("reason"), kind: "text" }],
    Cancel: [{ name: "reason", label: t("reason"), kind: "optional" }],
    Book: [
      { name: "bookingNo", label: t("bookingNo"), kind: "text" },
      { name: "radNo", label: t("radNo"), kind: "optional" },
      {
        name: "bookedLitres",
        label: t("bookedLitres"),
        kind: "number",
        initial: r.requestedLitres,
      },
      { name: "carrierId", label: t("carrier"), kind: "select", options: carriers },
    ],
    SwapCarrier: [{ name: "carrierId", label: t("carrier"), kind: "select", options: carriers }],
    CarrierReject: [{ name: "reason", label: t("reason"), kind: "text" }],
    CloseVariance: [{ name: "reviewNote", label: t("reviewNote"), kind: "text" }],
    SkipQr: [{ name: "plate", label: t("plate"), kind: "text" }],
    RecordNotDelivered: [
      {
        name: "reason",
        label: t("reason"),
        kind: "select",
        options: fuelRequest.NOT_DELIVERED_REASONS.map((x) => ({ value: x, label: t(x) })),
      },
      { name: "note", label: t("notes"), kind: "optional" },
    ],
  };

  const run = async (type: string, payload: object) => {
    const outcome = await command.send(type, { requestId: r.id, ...payload });
    if (outcome.status !== "refused") setOpen(null);
  };

  return (
    <div className="card rq" data-testid={`request-${r.no}`}>
      <div className="row">
        <span className="mut sm">
          <span className="num">#{r.no || "—"}</span>
          {r.kind === "external" && ` · ${r.customerName ?? ""}`}
        </span>
        <span>
          {r.waiting && <span className="pill warn">{t("waiting")}</span>}{" "}
          <StatusPill status={r.status} />
        </span>
      </div>
      <div className="rq-t">
        <span className="plate">{product?.code}</span> <Num>{fmtLitres(r.requestedLitres)}</Num>{" "}
        {t("litres")}
        {station && <span className="mut"> · {name(station)}</span>}
      </div>
      <RouteStrip status={r.status} />
      <div className="meta">
        {r.booking && (
          <span>
            {t("bookingNo")}: <b className="num">{r.booking.bookingNo}</b>
          </span>
        )}
        {carrier && (
          <span>
            {t("carrier")}: <b>{name(carrier)}</b>
          </span>
        )}
        {r.job?.plate && (
          <span>
            {t("plate")}: <b className="num">{r.job.plate}</b> · {r.job.driverName}
          </span>
        )}
        {r.job?.loadedLitres && (
          <span>
            {t("loadedLitres")}: <b className="num">{fmtLitres(r.job.loadedLitres)}</b>
          </span>
        )}
        {r.job?.deliveredLitres && (
          <span>
            {t("deliveredLitres")}: <b className="num">{fmtLitres(r.job.deliveredLitres)}</b>
          </span>
        )}
        {r.receipt && (
          <span>
            {t("receivedLitres")}: <b className="num">{fmtLitres(r.receipt.receivedLitres)}</b> (
            {t("deliveryVariance")}{" "}
            <b className={`num ${r.status === "variance" ? "neg" : ""}`}>
              {r.receipt.deliveryVariance}
            </b>
            )
          </span>
        )}
        {r.dueAt && !r.deliveredAt && (
          <span>
            {t("dueAt")}: <b className="num">{fmtTime(r.dueAt)}</b>
          </span>
        )}
        {r.reason && (
          <span>
            {t("reason")}: <b>{r.reason}</b>
          </span>
        )}
      </div>

      {(me.role === "movement_supervisor" || me.role === "management") &&
        r.deliveryStationId &&
        (r.status === "taken" || r.status === "approved") && (
          <CapacityWarning request={r} requests={requests} catalog={catalog} />
        )}

      {actions.length > 0 && (
        <div className="acts">
          {actions.map((type) =>
            specs[type] || FORMS.has(type) ? (
              <button
                key={type}
                className={`btn sm ${open === type ? "" : "gh"}`}
                onClick={() => setOpen(open === type ? null : type)}
              >
                {t(type)}
              </button>
            ) : (
              <button
                key={type}
                className="btn sm acc"
                disabled={command.pending}
                onClick={() => run(type, {})}
              >
                {t(type)}
              </button>
            ),
          )}
        </div>
      )}

      {open === "ConfirmReceipt" && (
        <ConfirmReceiptForm request={r} catalog={catalog} onDone={() => setOpen(null)} />
      )}
      {open === "IssueJobLink" && <JobLinkIssuer requestId={r.id} />}
      {(open === "CarrierAccept" || open === "AssignDriver") && (
        <DriverPickForm
          key={open}
          type={open}
          pending={command.pending}
          onSubmit={(payload) => run(open, payload)}
        />
      )}
      {open && specs[open] && (
        <SimpleForm
          key={open}
          type={open}
          fields={specs[open]}
          pending={command.pending}
          onSubmit={(values) => run(open, toPayload(open, values))}
        />
      )}
      <QueuedNote queued={command.queued} />
      <RefusalNote refusal={command.refusal} />
    </div>
  );
}

/** Book nests its booking fields; everything else is flat. */
function toPayload(type: string, v: Record<string, string>): object {
  const optional = (s: string | undefined) => (s && s.trim() ? s.trim() : null);
  switch (type) {
    case "Book":
      return {
        booking: {
          bookingNo: v.bookingNo ?? "",
          radNo: optional(v.radNo),
          bookedLitres: Number(v.bookedLitres),
        },
        carrierId: v.carrierId,
      };
    case "Cancel":
      return { reason: optional(v.reason) };
    case "RecordNotDelivered":
      return { reason: v.reason, note: optional(v.note) };
    default:
      return v;
  }
}

function SimpleForm({
  type,
  fields,
  pending,
  onSubmit,
}: {
  type: string;
  fields: FieldSpec[];
  pending: boolean;
  onSubmit: (values: Record<string, string>) => void;
}) {
  const t = useT();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((f) => [
        f.name,
        f.kind === "number" && f.initial !== undefined
          ? String(f.initial)
          : f.kind === "select"
            ? (f.options[0]?.value ?? "")
            : "",
      ]),
    ),
  );
  const set = (name: string, value: string) => setValues((v) => ({ ...v, [name]: value }));
  return (
    <form
      className="form"
      style={{ marginTop: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
    >
      {fields.map((f) => (
        <Field key={f.name} label={f.label}>
          {f.kind === "select" ? (
            <select value={values[f.name]} onChange={(e) => set(f.name, e.target.value)}>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              inputMode={f.kind === "number" ? "numeric" : undefined}
              required={f.kind !== "optional"}
              value={values[f.name]}
              onChange={(e) => set(f.name, e.target.value)}
            />
          )}
        </Field>
      ))}
      <button className="btn acc" disabled={pending}>
        {t(type)}
      </button>
    </form>
  );
}
