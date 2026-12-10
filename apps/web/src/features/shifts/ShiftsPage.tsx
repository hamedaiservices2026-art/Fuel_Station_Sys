import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { corrections, ledger } from "@okten/domain";
import { useBackend, useCommand } from "../../app/backend-context";
import { fmtTime, useName, useT } from "../../app/i18n";
import { Field, Num, RefusalNote } from "../../app/ui";
import type { Catalog, ClosedShiftRecord, Profile } from "../../backend/types";
import { ShiftFigures, type CorrectTarget } from "./ShiftFigures";

export const todayBusinessDay = () => ledger.businessDayOf(new Date(), { morningStart: "06:00" });

export function useClosedShifts(stationId: string, from: string, to: string) {
  const backend = useBackend();
  return useQuery({
    queryKey: ["closedShifts", stationId, from, to],
    queryFn: () => backend.closedShifts(stationId, from, to),
    enabled: stationId !== "",
  });
}

/**
 * Closed shifts of a station and Business day. Management corrects figures and locks days; a
 * station supervisor asks Management to correct one of the station's shifts.
 */
export function ShiftsPage({ me, catalog }: { me: Profile; catalog: Catalog }) {
  const t = useT();
  const name = useName();
  const backend = useBackend();
  const client = useQueryClient();
  const isManagement = me.role === "management";
  const [stationId, setStationId] = useState(me.stationId ?? catalog.stations[0]?.id ?? "");
  const [date, setDate] = useState(todayBusinessDay());
  const shifts = useClosedShifts(stationId, date, date);
  const locks = useQuery({ queryKey: ["dayLocks"], queryFn: () => backend.dayLocks() });
  const requests = useQuery({
    queryKey: ["correctionRequests"],
    queryFn: () => backend.correctionRequests(),
  });
  const lock = useMutation({
    mutationFn: (all: boolean) =>
      backend.lockDay({ stationId: all ? null : stationId, businessDate: date }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["dayLocks"] }),
  });
  const manual = (locks.data ?? [])
    .filter((l) => l.stationId === null || l.stationId === stationId)
    .map((l) => ({ day: l.businessDate }));
  const locked = corrections.isLocked(date, new Date(), manual);
  const open = (requests.data ?? []).filter((r) => !r.done);

  return (
    <>
      {isManagement && open.length > 0 && (
        <div className="card">
          <h3>{t("correctionRequests")}</h3>
          <div className="tw">
            <table className="t">
              <tbody>
                {open.map((r) => (
                  <tr key={r.id}>
                    <td>{catalog.stations.find((s) => s.id === r.stationId)?.code}</td>
                    <td className="num">{r.businessDate}</td>
                    <td>{t(r.shift)}</td>
                    <td>{r.note}</td>
                    <td>
                      <button
                        className="btn gh sm"
                        onClick={() => {
                          setStationId(r.stationId);
                          setDate(r.businessDate);
                        }}
                      >
                        {t("open")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="card">
        <div className="form">
          {!me.stationId && (
            <Field label={t("station")}>
              <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
                {catalog.stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {name(s)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t("businessDay")}>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </Field>
          <div>
            <span className={`pill ${locked ? "bad" : "ok"}`}>
              {t(locked ? "dayLocked" : "dayOpen")}
            </span>
          </div>
        </div>
        {isManagement && !locked && (
          <div className="acts">
            <button className="btn" onClick={() => lock.mutate(false)} disabled={lock.isPending}>
              {t("lockDayStation")}
            </button>
            <button className="btn gh" onClick={() => lock.mutate(true)} disabled={lock.isPending}>
              {t("lockDayAll")}
            </button>
          </div>
        )}
        {lock.error && (
          <div className="note e" role="alert">
            {lock.error.message}
          </div>
        )}
      </div>
      {!shifts.data ? (
        <p className="mut">{t("loading")}</p>
      ) : shifts.data.length === 0 ? (
        <p className="mut">{t("noClosedShifts")}</p>
      ) : (
        shifts.data.map((record) => (
          <ShiftCard
            key={record.id}
            record={record}
            catalog={catalog}
            me={me}
            locked={locked}
            requestId={open.find((r) => r.shiftId === record.id)?.id}
          />
        ))
      )}
    </>
  );
}

function ShiftCard({
  record,
  catalog,
  me,
  locked,
  requestId,
}: {
  record: ClosedShiftRecord;
  catalog: Catalog;
  me: Profile;
  locked: boolean;
  requestId: string | undefined;
}) {
  const t = useT();
  const [target, setTarget] = useState<CorrectTarget | null>(null);
  const canCorrect = me.role === "management" && !locked;
  return (
    <div className="card" data-testid={`shift-${record.shift}`}>
      <div className="row">
        <h3>
          {t("shift")} {t(record.shift)} · <Num>{record.businessDate}</Num>
        </h3>
        <span className="mut sm">
          {t("shiftClosed")} <Num>{fmtTime(record.closedAt)}</Num>
        </span>
      </div>
      {record.draft.attendantNames.length > 0 && (
        <p className="mut sm">
          {t("attendantsLabel")}: {record.draft.attendantNames.join("، ")}
        </p>
      )}
      <ShiftFigures
        record={record}
        catalog={catalog}
        onCorrect={canCorrect ? setTarget : undefined}
      />
      {target && (
        <CorrectForm
          key={JSON.stringify(target)}
          shiftId={record.id}
          target={target}
          requestId={requestId}
          onDone={() => setTarget(null)}
        />
      )}
      {me.role === "station_supervisor" && <RequestCorrectionForm shiftId={record.id} />}
    </div>
  );
}

function CorrectForm({
  shiftId,
  target,
  requestId,
  onDone,
}: {
  shiftId: string;
  target: CorrectTarget;
  requestId: string | undefined;
  onDone: () => void;
}) {
  const t = useT();
  const { send, pending, refusal } = useCommand();
  const money = target.kind === "takings";
  const [value, setValue] = useState(
    money ? (target.value / 100).toFixed(2) : String(target.value),
  );
  const [reason, setReason] = useState("");
  const parsed = money
    ? /^\d+(\.\d{1,2})?$/.test(value.trim())
      ? Math.round(Number(value) * 100)
      : -1
    : /^\d+$/.test(value.trim())
      ? Number(value)
      : -1;
  return (
    <form
      className="note i"
      style={{ marginTop: 10 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const change =
          target.kind === "meter_reading"
            ? { kind: target.kind, nozzleId: target.nozzleId, current: parsed }
            : target.kind === "dip"
              ? { kind: target.kind, tankId: target.tankId, dip: parsed }
              : { kind: target.kind, methodId: target.methodId, amountHalalas: parsed };
        const outcome = await send("CorrectShift", {
          correctionId: crypto.randomUUID(),
          shiftId,
          change,
          reason,
          ...(requestId ? { correctionRequestId: requestId } : {}),
        });
        if (outcome.status === "accepted") onDone();
      }}
    >
      <b>
        {t("correct")}: {target.label}
      </b>
      <div className="form" style={{ marginTop: 8 }}>
        <Field label={t("newValue")}>
          <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label={t("reason")}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      <RefusalNote refusal={refusal} />
      <div className="acts">
        <button className="btn acc" type="submit" disabled={pending}>
          {t("save")}
        </button>
        <button className="btn gh" type="button" onClick={onDone}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

function RequestCorrectionForm({ shiftId }: { shiftId: string }) {
  const t = useT();
  const { send, pending, refusal } = useCommand();
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <form
      style={{ marginTop: 10 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await send("RequestCorrection", {
          correctionRequestId: crypto.randomUUID(),
          shiftId,
          note,
        });
        if (outcome.status === "accepted") {
          setSent(true);
          setNote("");
        }
      }}
    >
      <div className="form">
        <Field label={t("requestCorrection")}>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <RefusalNote refusal={refusal} />
      {sent && (
        <div className="note i" role="status">
          {t("correctionRequested")}
        </div>
      )}
      <div className="acts">
        <button className="btn" type="submit" disabled={pending || !note.trim()}>
          {t("send")}
        </button>
      </div>
    </form>
  );
}
