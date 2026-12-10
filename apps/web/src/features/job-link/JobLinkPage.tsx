import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fuelRequest } from "@okten/domain";
import { useBackend, useCommand, useOutboxSync } from "../../app/backend-context";
import { fmtLitres, LangSwitch, useName, useT } from "../../app/i18n";
import { Field, QueuedNote, RefusalNote, StatusPill } from "../../app/ui";
import type { JobView } from "../../backend/types";
import { OutboxBar } from "../../offline/OutboxBar";
import { shelvePhoto } from "../../offline/photos";

/**
 * The Driver's page, opened from a Job link with no account (ADR 0005): record loading, check the
 * station's QR code, record delivery with a photo of the delivery note, or say why not delivered.
 */
export function JobLinkPage({ token }: { token: string }) {
  const t = useT();
  const backend = useBackend();
  const command = useCommand(token);
  const job = useQuery({ queryKey: ["job", token], queryFn: () => backend.jobForLink(token) });
  const [finished, setFinished] = useState(false);
  useOutboxSync();

  const header = (
    <div className="row" style={{ marginBottom: 12 }}>
      <b style={{ letterSpacing: 2 }}>OKTEN · {t("jobLink")}</b>
      <OutboxBar />
      <LangSwitch />
    </div>
  );
  if (finished)
    return (
      <div className="driver">
        {header}
        <div className="note s">{t("jobFinished")}</div>
      </div>
    );
  if (job.isLoading) return <div className="driver">{t("loading")}</div>;
  const j = job.data;
  if (!j)
    return (
      <div className="driver">
        {header}
        <div className="note e">{t("linkInvalid")}</div>
      </div>
    );

  return (
    <div className="driver">
      {header}
      <DriverJobSteps job={j} command={command} onFinished={() => setFinished(true)} />
    </div>
  );
}

/**
 * A Driver's steps on one job, shared by the Job link page and the signed-in driver's My jobs
 * tab: record loading, check the station's QR code, record delivery with a photo of the
 * delivery note, or say why it was not delivered.
 */
export function DriverJobSteps({
  job: j,
  command,
  onFinished,
}: {
  job: JobView;
  command: ReturnType<typeof useCommand>;
  onFinished?: () => void;
}) {
  const t = useT();
  const name = useName();
  const [litres, setLitres] = useState("");
  const [code, setCode] = useState("");
  const [notePath, setNotePath] = useState<string | null>(null);
  const [notDelivered, setNotDelivered] = useState(false);
  const [reason, setReason] = useState<string>(fuelRequest.NOT_DELIVERED_REASONS[0]);

  const send = async (type: string, payload: object) => {
    const outcome = await command.send(type, { requestId: j.requestId, ...payload });
    if (outcome.status !== "refused") {
      setLitres("");
      setCode("");
      if (type === "RecordDelivered" || type === "RecordNotDelivered") onFinished?.();
    }
  };
  const digits = (v: string) => v.replace(/\D/g, "");

  return (
    <div data-testid={`job-${j.no}`}>
      <div className="card">
        <div className="row">
          <span className="mut sm">#{j.no}</span>
          <StatusPill status={j.status} />
        </div>
        <div className="rq-t">
          {j.productCode} ·{" "}
          <span className="num">{fmtLitres(j.bookedLitres ?? j.requestedLitres)}</span>{" "}
          {t("litres")}
        </div>
        <div className="kv">
          <div>
            <span>{t("deliveryStation")}</span>
            <b>{j.station ? `${j.station.code} · ${name(j.station)}` : j.customerName}</b>
          </div>
          <div>
            <span>{t("bookingNo")}</span>
            <b className="num">{j.bookingNo}</b>
          </div>
          <div>
            <span>{t("plate")}</span>
            <b className="num">{j.plate}</b>
          </div>
          {j.loadedLitres !== null && (
            <div>
              <span>{t("loadedLitres")}</span>
              <b className="num">{fmtLitres(j.loadedLitres)}</b>
            </div>
          )}
        </div>
      </div>

      {!notDelivered && j.status === "accepted" && (
        <div className="card">
          <Field label={t("loadedLitres")}>
            <input
              inputMode="numeric"
              value={litres}
              onChange={(e) => setLitres(digits(e.target.value))}
            />
          </Field>
          <div className="acts">
            <button
              className="btn acc"
              disabled={!litres || command.pending}
              onClick={() => send("RecordLoaded", { loadedLitres: Number(litres) })}
            >
              {t("RecordLoaded")}
            </button>
          </div>
        </div>
      )}

      {!notDelivered && j.status === "in_transit" && j.qr === null && (
        <div className="card">
          <Field label={t("stationQr")}>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoCapitalize="characters"
            />
          </Field>
          <div className="acts">
            <button
              className="btn acc"
              disabled={!code || command.pending}
              onClick={() => send("CheckQr", { code: code.trim() })}
            >
              {t("CheckQr")}
            </button>
          </div>
        </div>
      )}

      {!notDelivered && j.status === "in_transit" && j.qr !== null && (
        <div className="card">
          <Field label={t("deliveredLitres")}>
            <input
              inputMode="numeric"
              value={litres}
              onChange={(e) => setLitres(digits(e.target.value))}
            />
          </Field>
          <Field label={t("deliveryNote")}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setNotePath(shelvePhoto("delivery-notes", file));
              }}
            />
          </Field>
          <div className="acts">
            <button
              className="btn ok"
              disabled={!litres || !notePath || command.pending}
              onClick={() =>
                send("RecordDelivered", {
                  deliveredLitres: Number(litres),
                  deliveryNotePath: notePath,
                })
              }
            >
              {t("RecordDelivered")}
            </button>
          </div>
        </div>
      )}

      {notDelivered ? (
        <div className="card">
          <Field label={t("reason")}>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {fuelRequest.NOT_DELIVERED_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(r)}
                </option>
              ))}
            </select>
          </Field>
          <div className="acts">
            <button
              className="btn bad"
              disabled={command.pending}
              onClick={() => send("RecordNotDelivered", { reason, note: null })}
            >
              {t("RecordNotDelivered")}
            </button>
            <button className="btn gh" onClick={() => setNotDelivered(false)}>
              {t("back")}
            </button>
          </div>
        </div>
      ) : (
        <button className="btn gh" onClick={() => setNotDelivered(true)}>
          {t("RecordNotDelivered")}
        </button>
      )}
      <QueuedNote queued={command.queued} />
      <RefusalNote refusal={command.refusal} />
    </div>
  );
}
