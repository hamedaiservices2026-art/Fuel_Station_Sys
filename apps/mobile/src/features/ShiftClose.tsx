import { useMemo, useState } from "react";
import { View } from "react-native";
import { shiftClose } from "@okten/domain";
import type { Catalog, OpenShift } from "@okten/client";
import { useCommand, useOpenShift } from "../lib/app-context";
import { fmtLitres, fmtSar, fmtTime, useName, useT } from "../lib/i18n";
import { PhotoPicker } from "../ui/PhotoPicker";
import {
  Button,
  C,
  Card,
  Field,
  H,
  Loading,
  Note,
  Num,
  Pill,
  RefusalNote,
  Row,
  T,
} from "../ui/kit";

/** The station's next shift to close: readings, dips and takings, previewed by the domain. */
export function ShiftClose({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const open = useOpenShift(stationId);
  if (open.isLoading) return <Loading />;
  if (!open.data) return <Note tone="bad">{String(open.error ?? "")}</Note>;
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

const whole = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\D/g, "")));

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
      .map((x) => x.trim())
      .filter(Boolean),
  });
  const payload = () => ({ stationId, businessDate: open.businessDate, shift: open.shift });
  const blockers = preview.blockers.filter((b) => b.code !== "already_closed");
  const opensAt = shiftClose.closableFrom(context.end);
  const tooEarly = Date.now() < opensAt.getTime();

  return (
    <>
      <Card>
        <H>
          {t("shift")} {t(open.shift)} · {t("businessDay")} {open.businessDate}
        </H>
        <T muted>
          {fmtTime(context.start)} → {fmtTime(context.end)}
        </T>
        <Field label={t("attendants")} value={attendants} onChangeText={setAttendants} />
      </Card>

      <Card>
        <H>{t("nozzle")}</H>
        {context.nozzles.map((n) => {
          const nozzle = nozzleOf(n.id);
          const reading = draft.readings.find((r) => r.nozzleId === n.id);
          const figures = preview.nozzles.find((x) => x.nozzleId === n.id);
          const label = `${nozzle?.pumpNo}/${nozzle?.nozzleNo}`;
          return (
            <View
              key={n.id}
              style={{ gap: 6, borderTopWidth: 1, borderColor: C.bd, paddingTop: 8 }}
            >
              <Row>
                <T>
                  {t("pump")} {label} · {productOf(n.tankId)?.code}
                </T>
                {figures?.unusual && <Pill tone="warn" label={t("unusual")} />}
              </Row>
              <Row>
                <T muted>{t("previousReading")}</T>
                <Num>{fmtLitres(n.previous)}</Num>
              </Row>
              <Field
                label={`${t("currentReading")} ${label}`}
                keyboardType="number-pad"
                value={
                  reading?.current === null || reading?.current === undefined
                    ? ""
                    : String(reading.current)
                }
                onChangeText={(v) => setReading(n.id, { current: whole(v) })}
              />
              <PhotoPicker
                folder="meters"
                label={t("photo")}
                onPath={(photoPath) => setReading(n.id, { photoPath })}
              />
              <Row>
                <T muted>{t("dispensed")}</T>
                <Num>{figures?.dispensed ?? "–"}</Num>
              </Row>
            </View>
          );
        })}
      </Card>

      <Card>
        <H>{t("tank")}</H>
        {preview.tanks.map((k) => {
          const dip = draft.dips.find((d) => d.tankId === k.tankId)?.dip;
          return (
            <View
              key={k.tankId}
              style={{ gap: 4, borderTopWidth: 1, borderColor: C.bd, paddingTop: 8 }}
            >
              <T>
                {tankOf(k.tankId)?.code} · {productOf(k.tankId)?.code}
              </T>
              <Row>
                <T muted>{t("book")}</T>
                <Num>{fmtLitres(k.book)}</Num>
              </Row>
              <Field
                label={`${t("dip")} ${tankOf(k.tankId)?.code}`}
                keyboardType="number-pad"
                value={dip === null || dip === undefined ? "" : String(dip)}
                onChangeText={(v) => setDip(k.tankId, whole(v))}
              />
              <Row>
                <T muted>{t("stockVariance")}</T>
                <Num>{k.stockVariance ?? "–"}</Num>
              </Row>
            </View>
          );
        })}
      </Card>

      <Card>
        <H>{t("takings")}</H>
        {catalog.paymentMethods.map((m) => {
          const amount = draft.takings.find((x) => x.methodId === m.id)?.amountHalalas;
          return (
            <Field
              key={m.id}
              label={`${name(m)} (${t("sar")})`}
              keyboardType="decimal-pad"
              defaultValue={amount === undefined ? "" : String(amount / 100)}
              onChangeText={(v) => setTaking(m.id, v)}
            />
          );
        })}
        <Row>
          <T muted>{t("nozzleSales")}</T>
          <Num>{fmtSar(preview.money.nozzleSalesHalalas)}</Num>
        </Row>
        <Row>
          <T muted>{t("vat")}</T>
          <Num>{fmtSar(preview.money.vatHalalas)}</Num>
        </Row>
        <Row>
          <T muted>{t("takings")}</T>
          <Num>{fmtSar(preview.money.takingsHalalas)}</Num>
        </Row>
        <Row>
          <T muted>{t("cashGap")}</T>
          <Num>{fmtSar(preview.money.cashGapHalalas)}</Num>
        </Row>
      </Card>

      {blockers.length > 0 && (
        <Note tone="info">
          {t("blockers")}: {[...new Set(blockers.map((b) => t(b.code)))].join("، ")}
        </Note>
      )}
      {tooEarly && (
        <Note tone="info">
          {t("closesFrom")} {fmtTime(opensAt)}
        </Note>
      )}
      {open.closedWaiting && !message && <Note tone="info">{t("shiftClosedWaiting")}</Note>}
      {message && <Note tone="ok">{message}</Note>}
      <RefusalNote refusal={command.refusal} />
      <Button
        tone="ghost"
        label={t("saveDraft")}
        disabled={command.pending}
        onPress={async () => {
          const outcome = await command.send("SaveShiftDraft", {
            ...payload(),
            draft: withNames(),
          });
          if (outcome.status !== "refused")
            setMessage(t(outcome.status === "queued" ? "savedOnPhone" : "draftSaved"));
        }}
      />
      <Button
        label={t("closeShift")}
        disabled={
          command.pending ||
          open.closedWaiting === true ||
          tooEarly ||
          blockers.length > 0 ||
          withNames().attendantNames.length === 0
        }
        onPress={async () => {
          const outcome = await command.send("CloseShift", {
            ...payload(),
            ...withNames(),
            shiftId: context.shiftId,
          });
          if (outcome.status !== "refused")
            setMessage(t(outcome.status === "queued" ? "shiftClosedWaiting" : "shiftClosed"));
        }}
      />
    </>
  );
}
