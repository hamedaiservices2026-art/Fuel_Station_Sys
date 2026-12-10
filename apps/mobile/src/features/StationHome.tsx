import { useState } from "react";
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { fuelRequest } from "@okten/domain";
import { stationFacts, type Catalog, type Profile, type RequestRow } from "@okten/client";
import { useBackend, useCatalog, useCommand, useRequests, useStock } from "../lib/app-context";
import { fmtLitres, useName, useT } from "../lib/i18n";
import { TabBar, TopBar } from "../ui/top-bar";
import { Plate, RouteStrip, TankGauge } from "../ui/brand";
import {
  Button,
  Card,
  Field,
  Figures,
  Loading,
  Note,
  Pill,
  QueuedNote,
  RefusalNote,
  Row,
  Screen,
  Section,
  StatusPill,
  T,
  Txt,
} from "../ui/kit";
import { C } from "../ui/theme";
import { ShiftClose } from "./ShiftClose";

type Tab = "tabStation" | "tabShift";

/** A station supervisor's two tabs (default 66): the station, and closing the shift. */
export function StationHome({ me }: { me: Profile }) {
  const t = useT();
  const [tab, setTab] = useState<Tab>("tabStation");
  const catalog = useCatalog();
  const stationId = me.stationId ?? "";
  return (
    <Screen
      scroll={tab !== "tabShift"}
      header={<TopBar me={me} title={t(tab)} />}
      footer={
        <TabBar
          current={tab}
          onChange={setTab}
          tabs={[
            { key: "tabStation", label: t("tabStation"), icon: "station" },
            { key: "tabShift", label: t("tabShift"), icon: "shift" },
          ]}
        />
      }
    >
      {!catalog.data ? (
        <Loading />
      ) : tab === "tabStation" ? (
        <>
          <StockPanel stationId={stationId} catalog={catalog.data} />
          <Receipts stationId={stationId} catalog={catalog.data} />
          <RaiseRequest stationId={stationId} catalog={catalog.data} />
        </>
      ) : (
        <ShiftTab stationId={stationId} catalog={catalog.data} />
      )}
    </Screen>
  );
}

/** The station's tanks: stock (sum of movements, ADR 0002) against capacity. */
function StockPanel({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const stock = useStock(stationId);
  const tanks = catalog.tanks.filter((k) => k.stationId === stationId);
  return (
    <Section title={t("stock")}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {tanks.map((k) => {
          const litres = stock.data?.find((x) => x.tankId === k.id)?.litres ?? 0;
          const product = catalog.products.find((p) => p.id === k.productId);
          const share = Math.max(0, Math.min(100, (litres / k.capacityLitres) * 100));
          const low = share < 25;
          return (
            <View key={k.id} testID={`tank-${k.code}`} style={{ width: "48.5%", flexGrow: 1 }}>
              <Card tone={low ? "low" : undefined}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Plate>{k.code}</Plate>
                  <Txt weight={700} kind="latin">
                    {product?.code}
                  </Txt>
                </View>
                {low && <Pill tone="warn" label={t("lowStock")} />}
                <View style={{ alignItems: "center" }}>
                  <TankGauge share={share} />
                  <Txt
                    weight={600}
                    kind="latin"
                    style={{ position: "absolute", bottom: 0, color: C.indigo, fontSize: 15 }}
                  >
                    {Math.round(share)}%
                  </Txt>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Txt weight={700} kind="latin" style={{ fontSize: 20 }}>
                    {fmtLitres(litres)}
                  </Txt>
                  <Txt kind="latin" style={{ fontSize: 13, color: C.mut }}>
                    / {fmtLitres(k.capacityLitres)} {t("litres")}
                  </Txt>
                  <Txt style={{ fontSize: 13, color: C.mut }}>
                    {t("room")}: {fmtLitres(Math.max(0, k.capacityLitres - litres))}
                  </Txt>
                </View>
              </Card>
            </View>
          );
        })}
      </View>
    </Section>
  );
}

/** Loads on their way to this station; a delivered one waits for the station's receipt. */
const COMING = new Set(["approved", "assigned", "accepted", "in_transit", "delivered"]);

function Receipts({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const requests = useRequests();
  const coming = (requests.data ?? []).filter(
    (r) => r.deliveryStationId === stationId && COMING.has(r.status),
  );
  return (
    <Section title={t("incoming")}>
      {coming.length === 0 && (
        <Card>
          <T muted>{t("nothingIncoming")}</T>
        </Card>
      )}
      {coming.map((r) => (
        <Incoming key={r.id} request={r} catalog={catalog} />
      ))}
    </Section>
  );
}

function Incoming({ request: r, catalog }: { request: RequestRow; catalog: Catalog }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const product = catalog.products.find((p) => p.id === r.productId);
  return (
    <View testID={`req-${r.no}`}>
      <Card>
        <Row>
          <Txt kind="latin" style={{ fontSize: 13, color: C.mut }}>
            #{r.no}
          </Txt>
          <StatusPill status={r.waiting ? "waiting" : r.status} />
        </Row>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Plate>{product?.code}</Plate>
          <Txt weight={600} kind="latin" style={{ fontSize: 20 }}>
            {fmtLitres(r.booking?.bookedLitres ?? r.requestedLitres)}
          </Txt>
          <T muted>{t("litres")}</T>
        </View>
        <RouteStrip status={r.status} />
        {r.job?.plate && <Figures items={[{ label: t("plate"), value: r.job.plate }]} />}
        {r.status === "delivered" &&
          fuelRequest.ALLOWED_FROM.ConfirmReceipt.includes(r.status) &&
          (open ? (
            <ConfirmReceipt request={r} catalog={catalog} onDone={() => setOpen(false)} />
          ) : (
            <Button label={t("ConfirmReceipt")} onPress={() => setOpen(true)} />
          ))}
      </Card>
    </View>
  );
}

const digits = (v: string) => v.replace(/\D/g, "");

/**
 * The station's Receipt: a dip before and after unloading for each tank of the product; received
 * litres per tank are the difference.
 */
function ConfirmReceipt({
  request: r,
  catalog,
  onDone,
}: {
  request: RequestRow;
  catalog: Catalog;
  onDone: () => void;
}) {
  const t = useT();
  const command = useCommand();
  const tanks = catalog.tanks.filter(
    (k) => k.stationId === r.deliveryStationId && k.productId === r.productId,
  );
  const [dips, setDips] = useState<Record<string, { before: string; after: string }>>({});
  const filled = tanks.flatMap((k) => {
    const d = dips[k.id];
    if (!d?.before || !d.after) return [];
    const dipBefore = Number(d.before);
    const dipAfter = Number(d.after);
    return [{ tankId: k.id, dipBefore, dipAfter, receivedLitres: dipAfter - dipBefore }];
  });
  const received = filled.reduce((sum, k) => sum + k.receivedLitres, 0);
  const delivered = r.job?.deliveredLitres ?? 0;
  const set = (tankId: string, key: "before" | "after", value: string) =>
    setDips((d) => ({
      ...d,
      [tankId]: { before: "", after: "", ...d[tankId], [key]: digits(value) },
    }));

  return (
    <View style={{ gap: 8 }}>
      {tanks.map((k) => (
        <View key={k.id} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Plate>{k.code}</Plate>
          </View>
          <Field
            label={`${t("tank")} ${k.code} · ${t("dipBefore")}`}
            keyboardType="number-pad"
            value={dips[k.id]?.before ?? ""}
            onChangeText={(v) => set(k.id, "before", v)}
          />
          <Field
            label={`${t("tank")} ${k.code} · ${t("dipAfter")}`}
            keyboardType="number-pad"
            value={dips[k.id]?.after ?? ""}
            onChangeText={(v) => set(k.id, "after", v)}
          />
        </View>
      ))}
      <Figures
        items={[
          { label: t("deliveredLitres"), value: fmtLitres(delivered) },
          { label: t("receivedLitres"), value: fmtLitres(received) },
          {
            label: t("deliveryVariance"),
            value: received - delivered,
            bad: filled.length > 0 && received - delivered < 0,
          },
        ]}
      />
      <Button
        label={t("ConfirmReceipt")}
        disabled={command.pending || filled.length === 0}
        onPress={async () => {
          const outcome = await command.send("ConfirmReceipt", {
            requestId: r.id,
            tanks: filled.map(({ tankId, dipBefore, dipAfter }) => ({
              tankId,
              dipBefore,
              dipAfter,
            })),
            dipAfterAt: new Date().toISOString(),
            movementIds: filled.map(() => globalThis.crypto.randomUUID()),
          });
          if (outcome.status !== "refused") onDone();
        }}
      />
      <QueuedNote queued={command.queued} />
      <RefusalNote refusal={command.refusal} />
    </View>
  );
}

/**
 * One form for every product the station has tanks for; the system splits it into one request per
 * load per product (grilling 3), each with an id made here (ADR 0012).
 */
function RaiseRequest({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const name = useName();
  const command = useCommand();
  const stock = useStock(stationId);
  const tanks = catalog.tanks.filter((k) => k.stationId === stationId);
  const products = catalog.products.filter((p) => tanks.some((k) => k.productId === p.id));
  const balanceOf = (productId: string) =>
    tanks
      .filter((k) => k.productId === productId)
      .reduce((sum, k) => sum + (stock.data?.find((x) => x.tankId === k.id)?.litres ?? 0), 0);
  const [lines, setLines] = useState<
    Record<string, { loads: string; litres: string; balance: string }>
  >({});
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState(false);
  const line = (productId: string) => {
    const p = catalog.products.find((x) => x.id === productId);
    return {
      loads: "0",
      litres: String(p?.defaultLoadLitres ?? 0),
      balance: String(balanceOf(productId)),
      ...lines[productId],
    };
  };
  const set = (productId: string, key: "loads" | "litres" | "balance", value: string) =>
    setLines((l) => ({ ...l, [productId]: { ...line(productId), [key]: digits(value) } }));
  const chosen = products.filter((p) => Number(line(p.id).loads) > 0);
  const crowded = chosen.filter((p) => {
    const l = line(p.id);
    const loads = Array.from({ length: Number(l.loads) }, () => Number(l.litres));
    return !fuelRequest.loadsFitTogether(
      stationFacts(catalog, stationId),
      p.id,
      Number(l.balance),
      loads,
      fuelRequest.DEFAULT_REQUEST_LIMITS,
    ).fits;
  });

  return (
    <Section title={t("newRequest")}>
      <Card>
        {products.map((p) => (
          <View key={p.id} style={{ gap: 8, paddingBottom: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Plate>{p.code}</Plate>
              <T bold>{name(p)}</T>
            </View>
            <Row>
              <View style={{ flex: 1 }}>
                <Field
                  label={`${t("loads")} ${p.code}`}
                  keyboardType="number-pad"
                  value={line(p.id).loads}
                  onChangeText={(v) => set(p.id, "loads", v)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("litresPerLoad")}
                  keyboardType="number-pad"
                  value={line(p.id).litres}
                  onChangeText={(v) => set(p.id, "litres", v)}
                />
              </View>
            </Row>
            <Field
              label={`${t("currentBalance")} ${p.code}`}
              keyboardType="number-pad"
              value={line(p.id).balance}
              onChangeText={(v) => set(p.id, "balance", v)}
            />
          </View>
        ))}
        <Field label={t("notes")} value={notes} onChangeText={setNotes} />
        {crowded.length > 0 && (
          <Note tone="info">
            {crowded.map((p) => p.code).join("، ")}: {t("loadsTogetherWarning")}
          </Note>
        )}
        <Button
          label={t("raise")}
          disabled={command.pending || chosen.length === 0}
          onPress={async () => {
            const outcome = await command.send("RaiseRequests", {
              stationId,
              neededBy: null,
              notes: notes.trim() || null,
              lines: chosen.map((p) => {
                const l = line(p.id);
                return {
                  productId: p.id,
                  litresPerLoad: Number(l.litres),
                  currentBalance: Number(l.balance),
                  requestIds: Array.from({ length: Number(l.loads) }, () =>
                    globalThis.crypto.randomUUID(),
                  ),
                };
              }),
            });
            if (outcome.status !== "refused") {
              setLines({});
              setNotes("");
              setSent(true);
            }
          }}
        />
        {sent && !command.refusal && !command.queued && <Note tone="ok">{t("done")}</Note>}
        <QueuedNote queued={command.queued} />
        <RefusalNote refusal={command.refusal} />
      </Card>
    </Section>
  );
}

/** A station closes shifts once it is live; going live is done once, in the web app. */
function ShiftTab({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const backend = useBackend();
  const live = useQuery({
    queryKey: ["goLive", stationId],
    queryFn: () => backend.goLiveAt(stationId),
    enabled: stationId !== "",
  });
  if (live.isLoading) return <Loading />;
  if (!live.data)
    return (
      <View style={{ padding: 12 }}>
        <Note tone="info">{t("needsGoLiveOnWeb")}</Note>
      </View>
    );
  return <ShiftClose stationId={stationId} catalog={catalog} />;
}
