import { useState } from "react";
import { View } from "react-native";
import { fuelRequest } from "@okten/domain";
import { jobViewOf, OPEN_FOR_DRIVER, type JobView, type Profile } from "@okten/client";
import { useCatalog, useCommand, useRequests } from "../lib/app-context";
import { fmtLitres, useName, useT } from "../lib/i18n";
import { Choice } from "../ui/Choice";
import { PhotoPicker } from "../ui/PhotoPicker";
import { QrScanner } from "../ui/QrScanner";
import { TopBar } from "../ui/top-bar";
import { Plate, RouteStrip } from "../ui/brand";
import {
  Button,
  Card,
  Field,
  Figures,
  Loading,
  Note,
  QueuedNote,
  RefusalNote,
  Row,
  Screen,
  StatusPill,
  T,
  Txt,
} from "../ui/kit";
import { C } from "../ui/theme";

/**
 * A signed-in driver's open jobs. Row-level security already limits the requests to the jobs
 * given to this driver; the list keeps those with a step left for them.
 */
export function MyJobs({ me }: { me: Profile }) {
  const t = useT();
  const requests = useRequests();
  const catalog = useCatalog();
  const open = (requests.data ?? []).filter((r) => OPEN_FOR_DRIVER.has(r.status));
  return (
    <Screen header={<TopBar me={me} title={t("tabMyJobs")} />}>
      {!requests.data || !catalog.data ? (
        <Loading />
      ) : open.length === 0 ? (
        <Note tone="info">{t("noOpenJobs")}</Note>
      ) : (
        open.map((r) => <JobSteps key={r.id} job={jobViewOf(r, catalog.data)} />)
      )}
    </Screen>
  );
}

const digits = (v: string) => v.replace(/\D/g, "");

/**
 * A driver's steps on one job: record loading, check the station's QR code, record delivery with
 * a photo of the delivery note, or say why it was not delivered. Each step works offline.
 */
export function JobSteps({ job: j }: { job: JobView }) {
  const t = useT();
  const name = useName();
  const command = useCommand();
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
    }
  };

  return (
    <View style={{ gap: 12 }} testID={`job-${j.no}`}>
      <Card>
        <Row>
          <Txt kind="latin" style={{ fontSize: 13, color: C.mut }}>
            #{j.no}
          </Txt>
          <StatusPill status={j.status} />
        </Row>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Plate>{j.productCode}</Plate>
          <Txt weight={600} kind="latin" style={{ fontSize: 22, color: C.ink }}>
            {fmtLitres(j.bookedLitres ?? j.requestedLitres)}
          </Txt>
          <T muted>{t("litres")}</T>
        </View>
        <RouteStrip status={j.status} />
        <Figures
          items={[
            {
              label: t("deliveryStation"),
              value: j.station ? `${j.station.code} · ${name(j.station)}` : j.customerName,
              latin: false,
            },
            { label: t("bookingNo"), value: j.bookingNo },
            { label: t("plate"), value: j.plate },
            ...(j.loadedLitres !== null
              ? [{ label: t("loadedLitres"), value: fmtLitres(j.loadedLitres) }]
              : []),
          ]}
        />
      </Card>

      {!notDelivered && j.status === "accepted" && (
        <Card>
          <Field
            label={t("loadedLitres")}
            keyboardType="number-pad"
            value={litres}
            onChangeText={(v) => setLitres(digits(v))}
          />
          <Button
            label={t("RecordLoaded")}
            disabled={!litres || command.pending}
            onPress={() => void send("RecordLoaded", { loadedLitres: Number(litres) })}
          />
        </Card>
      )}

      {!notDelivered && j.status === "in_transit" && j.qr === null && (
        <Card>
          <QrScanner onCode={(scanned) => void send("CheckQr", { code: scanned })} />
          <Field
            label={t("stationQr")}
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <Button
            label={t("CheckQr")}
            disabled={!code || command.pending}
            onPress={() => void send("CheckQr", { code: code.trim() })}
          />
        </Card>
      )}

      {!notDelivered && j.status === "in_transit" && j.qr !== null && (
        <Card>
          <Field
            label={t("deliveredLitres")}
            keyboardType="number-pad"
            value={litres}
            onChangeText={(v) => setLitres(digits(v))}
          />
          <PhotoPicker folder="delivery-notes" label={t("deliveryNote")} onPath={setNotePath} />
          <Button
            label={t("RecordDelivered")}
            disabled={!litres || !notePath || command.pending}
            onPress={() =>
              void send("RecordDelivered", {
                deliveredLitres: Number(litres),
                deliveryNotePath: notePath,
              })
            }
          />
        </Card>
      )}

      {notDelivered ? (
        <Card>
          <Choice
            label={t("reason")}
            value={reason}
            onChange={setReason}
            options={fuelRequest.NOT_DELIVERED_REASONS.map((r) => ({ value: r, label: t(r) }))}
          />
          <Button
            tone="bad"
            label={t("RecordNotDelivered")}
            disabled={command.pending}
            onPress={() => void send("RecordNotDelivered", { reason, note: null })}
          />
          <Button tone="ghost" label={t("back")} onPress={() => setNotDelivered(false)} />
        </Card>
      ) : (
        <Button
          tone="danger"
          label={t("RecordNotDelivered")}
          onPress={() => setNotDelivered(true)}
        />
      )}
      <QueuedNote queued={command.queued} />
      <RefusalNote refusal={command.refusal} />
    </View>
  );
}
