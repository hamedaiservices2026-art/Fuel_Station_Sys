import { useMemo, useState } from "react";
import { View } from "react-native";
import { shiftClose } from "@okten/domain";
import type { Catalog, OpenShift } from "@okten/client";
import { useCommand, useOpenShift } from "../lib/app-context";
import { fmtLitres, fmtSar, fmtTime, useName, useT } from "../lib/i18n";
import { PhotoPicker } from "../ui/PhotoPicker";
import { Plate } from "../ui/brand";
import {
  Body,
  Button,
  Card,
  Field,
  Figures,
  H,
  Loading,
  Note,
  Pill,
  RefusalNote,
  Section,
  Txt,
} from "../ui/kit";
import { C } from "../ui/theme";

/** The station's next shift to close: readings, dips and takings, previewed by the domain. */
export function ShiftClose({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const open = useOpenShift(stationId);
  if (open.isLoading) return <Loading />;
  if (!open.data)
    return (
      <Body>
        <Note tone="bad">{String(open.error ?? "")}</Note>
      </Body>
    );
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

/** A date and time that does not break across lines. */
const keep = (text: string) => text.replace(/ /g, "\u00a0");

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
      <Body>
        <Card>
          <H>
            {t("shift")} {t(open.shift)}
          </H>
          <Txt style={{ fontSize: 14, color: C.mut }}>
            {t("businessDay")} {open.businessDate}
          </Txt>
          <Txt kind="latin" style={{ fontSize: 14, color: C.mut, writingDirection: "ltr" }}>
            {keep(fmtTime(context.start))} → {keep(fmtTime(context.end))}
          </Txt>
          <Field label={t("attendants")} value={attendants} onChangeText={setAttendants} />
        </Card>

        <Section title={t("nozzle")}>
          {context.nozzles.map((n) => {
            const nozzle = nozzleOf(n.id);
            const reading = draft.readings.find((r) => r.nozzleId === n.id);
            const figures = preview.nozzles.find((x) => x.nozzleId === n.id);
            const label = `${nozzle?.pumpNo}/${nozzle?.nozzleNo}`;
            const done = reading?.current != null && !!reading.photoPath;
            return (
              <Card key={n.id} tone={done ? "done" : undefined}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Plate label={`${t("pump")} ${label}`}>{label}</Plate>
                  <Txt weight={700} kind="latin" style={{ fontSize: 16 }}>
                    {productOf(n.tankId)?.code}
                  </Txt>
                  <View style={{ flex: 1 }} />
                  {figures?.unusual && <Pill tone="warn" label={t("unusual")} />}
                </View>
                <Figures
                  items={[
                    { label: t("previousReading"), value: fmtLitres(n.previous) },
                    { label: t("dispensed"), value: figures?.dispensed ?? "–" },
                  ]}
                />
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
              </Card>
            );
          })}
        </Section>

        <Section title={t("tank")}>
          {preview.tanks.map((k) => {
            const dip = draft.dips.find((d) => d.tankId === k.tankId)?.dip;
            return (
              <Card key={k.tankId}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Plate>{tankOf(k.tankId)?.code}</Plate>
                  <Txt weight={700} kind="latin" style={{ fontSize: 16 }}>
                    {productOf(k.tankId)?.code}
                  </Txt>
                </View>
                <Figures
                  items={[
                    { label: t("opening"), value: fmtLitres(k.opening) },
                    { label: t("received"), value: fmtLitres(k.received) },
                    { label: t("dispensed"), value: fmtLitres(k.dispensed) },
                    { label: t("book"), value: fmtLitres(k.book) },
                  ]}
                />
                <Field
                  label={`${t("dip")} ${tankOf(k.tankId)?.code}`}
                  keyboardType="number-pad"
                  value={dip === null || dip === undefined ? "" : String(dip)}
                  onChangeText={(v) => setDip(k.tankId, whole(v))}
                />
                <Figures
                  items={[{ label: t("stockVariance"), value: k.stockVariance ?? "–", bad: k.red }]}
                />
              </Card>
            );
          })}
        </Section>

        <Section title={t("takings")}>
          <Card>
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
            <Figures
              items={[
                { label: t("nozzleSales"), value: fmtSar(preview.money.nozzleSalesHalalas) },
                { label: t("vat"), value: fmtSar(preview.money.vatHalalas) },
                { label: t("takings"), value: fmtSar(preview.money.takingsHalalas) },
                {
                  label: t("cashGap"),
                  value: fmtSar(preview.money.cashGapHalalas),
                  bad: preview.money.cashGapHalalas < 0,
                },
              ]}
            />
          </Card>
        </Section>

        {blockers.length > 0 && (
          <Note tone="warn">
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
      </Body>
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          padding: 10,
          backgroundColor: C.card,
          borderTopWidth: 1,
          borderColor: C.line,
        }}
      >
        <Button
          flex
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
          flex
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
      </View>
    </>
  );
}
