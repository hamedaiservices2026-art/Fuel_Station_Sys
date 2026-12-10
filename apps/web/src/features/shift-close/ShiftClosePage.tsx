import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { shiftClose } from "@okten/domain";
import type { Catalog, OpenShift } from "../../backend/types";
import { useBackend, useCommand } from "../../app/backend-context";
import { fmtLitres, fmtSar, fmtTime, useName, useT } from "../../app/i18n";
import { Icon } from "../../app/brand";
import { Field, RefusalNote } from "../../app/ui";
import { shelvePhoto } from "../../offline/photos";

/** The station's next shift to close: readings, dips and takings, previewed by the domain. */
export function ShiftClosePage({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const backend = useBackend();
  const t = useT();
  const open = useQuery({
    queryKey: ["openShift", stationId],
    queryFn: () => backend.openShift(stationId),
  });
  if (open.isLoading) return <p className="mut">{t("loading")}</p>;
  if (!open.data) return <div className="note e">{String(open.error ?? "")}</div>;
  return (
    <ShiftForm
      key={`${open.data.businessDate}-${open.data.shift}`}
      open={open.data}
      stationId={stationId}
      catalog={catalog}
    />
  );
}

const emptyDraft = (open: OpenShift): shiftClose.ShiftDraft => ({
  attendantNames: [],
  readings: open.context.nozzles.map((n) => ({ nozzleId: n.id, current: null, photoPath: null })),
  dips: open.context.tanks.map((k) => ({ tankId: k.id, dip: null })),
  takings: [],
});

function ShiftForm({
  open,
  stationId,
  catalog,
}: {
  open: OpenShift;
  stationId: string;
  catalog: Catalog;
}) {
  const t = useT();
  const name = useName();
  const command = useCommand();
  const [draft, setDraft] = useState<shiftClose.ShiftDraft>(() => open.draft ?? emptyDraft(open));
  const [attendants, setAttendants] = useState(draft.attendantNames.join("، "));
  const [message, setMessage] = useState<string | null>(null);
  const preview = useMemo(
    () => shiftClose.evaluateShift(draft, open.context),
    [draft, open.context],
  );
  const { context } = open;
  const tankOf = (id: string) => catalog.tanks.find((k) => k.id === id);
  const nozzleOf = (id: string) => catalog.nozzles.find((n) => n.id === id);
  const productOf = (tankId: string) =>
    catalog.products.find((p) => p.id === tankOf(tankId)?.productId);
  const whole = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\D/g, "")));

  const setReading = (
    nozzleId: string,
    patch: Partial<shiftClose.ShiftDraft["readings"][number]>,
  ) =>
    setDraft((d) => ({
      ...d,
      readings: d.readings.map((r) => (r.nozzleId === nozzleId ? { ...r, ...patch } : r)),
    }));
  const setDip = (tankId: string, dip: number | null) =>
    setDraft((d) => ({ ...d, dips: d.dips.map((x) => (x.tankId === tankId ? { ...x, dip } : x)) }));
  const setTaking = (methodId: string, sar: string) =>
    setDraft((d) => {
      const others = d.takings.filter((x) => x.methodId !== methodId);
      const halalas = Math.round(Number(sar.replace(/[^\d.]/g, "")) * 100);
      return {
        ...d,
        takings: sar.trim() === "" ? others : [...others, { methodId, amountHalalas: halalas }],
      };
    });
  const withNames = (): shiftClose.ShiftDraft => ({
    ...draft,
    attendantNames: attendants
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean),
  });
  const payload = () => ({
    stationId,
    businessDate: open.businessDate,
    shift: open.shift,
  });
  const blockers = preview.blockers.filter((b) => b.code !== "already_closed");
  const opensAt = shiftClose.closableFrom(context.end);
  const tooEarly = Date.now() < opensAt.getTime();

  return (
    <>
      <div className="card">
        <h3>
          <span>
            {t("shift")} {t(open.shift)} · {t("businessDay")}{" "}
            <span className="num">{open.businessDate}</span>
          </span>
          <span className="mut sm num">
            {fmtTime(context.start)} → {fmtTime(context.end)}
          </span>
        </h3>
        <Field label={t("attendants")}>
          <input value={attendants} onChange={(e) => setAttendants(e.target.value)} />
        </Field>
      </div>

      <div className="card sect-m">
        <h3>{t("nozzle")}</h3>
        <div className="tw">
          <table className="t stack">
            <thead>
              <tr>
                <th>{t("nozzle")}</th>
                <th>{t("previousReading")}</th>
                <th>{t("currentReading")}</th>
                <th>{t("photo")}</th>
                <th>{t("dispensed")}</th>
              </tr>
            </thead>
            <tbody>
              {context.nozzles.map((n) => {
                const nozzle = nozzleOf(n.id);
                const reading = draft.readings.find((r) => r.nozzleId === n.id);
                const figures = preview.nozzles.find((x) => x.nozzleId === n.id);
                return (
                  <tr
                    key={n.id}
                    className={reading?.current !== undefined && reading?.photoPath ? "done" : ""}
                  >
                    <td className="lead">
                      <span className="plate" title={t("pump")}>
                        <span className="num">
                          {nozzle?.pumpNo}/{nozzle?.nozzleNo}
                        </span>
                      </span>{" "}
                      <span className="sr">{t("pump")} </span>
                      <b>{productOf(n.tankId)?.code}</b>
                    </td>
                    <td className="num" data-label={t("previousReading")}>
                      {fmtLitres(n.previous)}
                    </td>
                    <td data-label={t("currentReading")}>
                      <input
                        aria-label={`${t("currentReading")} ${nozzle?.pumpNo}/${nozzle?.nozzleNo}`}
                        inputMode="numeric"
                        value={reading?.current ?? ""}
                        onChange={(e) => setReading(n.id, { current: whole(e.target.value) })}
                      />
                    </td>
                    <td data-label={t("photo")}>
                      <label className={`photo ${reading?.photoPath ? "has" : ""}`}>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          aria-label={`${t("photo")} ${nozzle?.pumpNo}/${nozzle?.nozzleNo}`}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file)
                              setReading(n.id, {
                                photoPath: shelvePhoto("meters", file),
                              });
                          }}
                        />
                        <Icon name={reading?.photoPath ? "check" : "camera"} size={20} />
                        <span>{t("photo")}</span>
                      </label>
                    </td>
                    <td className="num" data-label={t("dispensed")}>
                      {figures?.dispensed ?? "–"}
                      {figures?.unusual && <span className="pill warn">{t("unusual")}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card sect-m">
        <h3>{t("tank")}</h3>
        <div className="tw">
          <table className="t stack">
            <thead>
              <tr>
                <th>{t("tank")}</th>
                <th>{t("opening")}</th>
                <th>{t("received")}</th>
                <th>{t("dispensed")}</th>
                <th>{t("book")}</th>
                <th>{t("dip")}</th>
                <th>{t("stockVariance")}</th>
              </tr>
            </thead>
            <tbody>
              {preview.tanks.map((k) => (
                <tr key={k.tankId}>
                  <td className="lead">
                    <span className="plate">{tankOf(k.tankId)?.code}</span>{" "}
                    <b>{productOf(k.tankId)?.code}</b>
                  </td>
                  <td className="num" data-label={t("opening")}>
                    {fmtLitres(k.opening)}
                  </td>
                  <td className="num" data-label={t("received")}>
                    {fmtLitres(k.received)}
                  </td>
                  <td className="num" data-label={t("dispensed")}>
                    {fmtLitres(k.dispensed)}
                  </td>
                  <td className="num" data-label={t("book")}>
                    {fmtLitres(k.book)}
                  </td>
                  <td data-label={t("dip")} className="wide">
                    <input
                      aria-label={`${t("dip")} ${tankOf(k.tankId)?.code}`}
                      inputMode="numeric"
                      value={draft.dips.find((d) => d.tankId === k.tankId)?.dip ?? ""}
                      onChange={(e) => setDip(k.tankId, whole(e.target.value))}
                    />
                  </td>
                  <td className={k.red ? "neg num" : "num"} data-label={t("stockVariance")}>
                    {k.stockVariance ?? "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>{t("takings")}</h3>
        <div className="form">
          {catalog.paymentMethods.map((m) => {
            const amount = draft.takings.find((x) => x.methodId === m.id)?.amountHalalas;
            return (
              <Field key={m.id} label={`${name(m)} (${t("sar")})`}>
                <input
                  inputMode="decimal"
                  defaultValue={amount === undefined ? "" : String(amount / 100)}
                  onChange={(e) => setTaking(m.id, e.target.value)}
                />
              </Field>
            );
          })}
        </div>
        <div className="kv">
          <div>
            <span>{t("nozzleSales")}</span>
            <b className="num">{fmtSar(preview.money.nozzleSalesHalalas)}</b>
          </div>
          <div>
            <span>{t("vat")}</span>
            <b className="num">{fmtSar(preview.money.vatHalalas)}</b>
          </div>
          <div>
            <span>{t("takings")}</span>
            <b className="num">{fmtSar(preview.money.takingsHalalas)}</b>
          </div>
          <div>
            <span>{t("cashGap")}</span>
            <b className={`num ${preview.money.cashGapHalalas < 0 ? "neg" : ""}`}>
              {fmtSar(preview.money.cashGapHalalas)}
            </b>
          </div>
        </div>
      </div>

      {blockers.length > 0 && (
        <div className="note">
          <b>{t("blockers")}: </b>
          {[...new Set(blockers.map((b) => t(b.code)))].join("، ")}
        </div>
      )}
      {tooEarly && (
        <div className="note i">
          {t("closesFrom")} <span className="num">{fmtTime(opensAt)}</span>
        </div>
      )}
      {open.closedWaiting && !message && <div className="note i">{t("shiftClosedWaiting")}</div>}
      {message && <div className="note s">{message}</div>}
      <RefusalNote refusal={command.refusal} />
      <div className="acts sticky-acts">
        <button
          className="btn gh"
          disabled={command.pending}
          onClick={async () => {
            const outcome = await command.send("SaveShiftDraft", {
              ...payload(),
              draft: withNames(),
            });
            if (outcome.status !== "refused")
              setMessage(t(outcome.status === "queued" ? "savedOnPhone" : "draftSaved"));
          }}
        >
          {t("saveDraft")}
        </button>
        <button
          className="btn acc"
          disabled={
            command.pending ||
            open.closedWaiting === true ||
            tooEarly ||
            blockers.length > 0 ||
            withNames().attendantNames.length === 0
          }
          onClick={async () => {
            const outcome = await command.send("CloseShift", {
              ...payload(),
              ...withNames(),
              shiftId: context.shiftId,
            });
            if (outcome.status !== "refused")
              setMessage(t(outcome.status === "queued" ? "shiftClosedWaiting" : "shiftClosed"));
          }}
        >
          {t("closeShift")}
        </button>
      </div>
    </>
  );
}
