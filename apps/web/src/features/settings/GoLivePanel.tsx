import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBackend, useCatalog, useCommand } from "../../app/backend-context";
import { fmtLitres, fmtTime, useName, useT } from "../../app/i18n";
import { Num, RefusalNote } from "../../app/ui";
import type { Station } from "../../backend/types";

export function useGoLiveAt(stationId: string) {
  const backend = useBackend();
  return useQuery({
    queryKey: ["goLive", stationId],
    queryFn: () => backend.goLiveAt(stationId),
    enabled: stationId !== "",
  });
}

/** Management picks a station and types its opening figures. */
export function GoLivePanel({
  stations,
}: {
  stations: Pick<Station, "id" | "code" | "nameAr" | "nameEn">[];
}) {
  const t = useT();
  const name = useName();
  const [stationId, setStationId] = useState(stations[0]?.id ?? "");
  return (
    <div className="card" data-testid="go-live">
      <h3>{t("goLive")}</h3>
      <label className="f" style={{ maxWidth: 320 }}>
        <span>{t("station")}</span>
        <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
          {stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} · {name(s)}
            </option>
          ))}
        </select>
      </label>
      {stationId && <GoLiveForm key={stationId} stationId={stationId} />}
    </div>
  );
}

/**
 * Go-live: the opening Meter reading of every nozzle and Dip of every tank, typed once before the
 * station's first shift (ADR 0007). The first shift starts from these.
 */
export function GoLiveForm({ stationId }: { stationId: string }) {
  const t = useT();
  const catalog = useCatalog();
  const live = useGoLiveAt(stationId);
  const { send, pending, refusal } = useCommand();
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [dips, setDips] = useState<Record<string, string>>({});
  if (!catalog.data || live.isLoading) return <p className="mut">{t("loading")}</p>;
  if (live.data)
    return (
      <p className="note i" style={{ marginTop: 10 }}>
        {t("liveSince")} <Num>{fmtTime(live.data)}</Num>
      </p>
    );
  const tanks = catalog.data.tanks.filter((k) => k.stationId === stationId);
  const nozzles = catalog.data.nozzles.filter((n) => n.stationId === stationId);
  if (tanks.length === 0 || nozzles.length === 0)
    return (
      <p className="note" style={{ marginTop: 10 }}>
        {t("noNozzles")}
      </p>
    );
  const product = (id: string) => catalog.data?.products.find((p) => p.id === id)?.code ?? "";
  const whole = (text: string | undefined) =>
    /^\d+$/.test(text?.trim() ?? "") ? Number(text) : -1;
  return (
    <form
      style={{ marginTop: 10 }}
      onSubmit={async (e) => {
        e.preventDefault();
        await send("GoLive", {
          stationId,
          at: new Date().toISOString(),
          readings: nozzles.map((n) => ({ nozzleId: n.id, reading: whole(readings[n.id]) })),
          dips: tanks.map((k) => ({
            tankId: k.id,
            dip: whole(dips[k.id]),
            movementId: crypto.randomUUID(),
          })),
        });
      }}
    >
      <p className="mut sm">{t("goLiveIntro")}</p>
      <div className="tw">
        <table className="t">
          <thead>
            <tr>
              <th>{t("pump")}</th>
              <th>{t("nozzle")}</th>
              <th>{t("product")}</th>
              <th>{t("openingReading")}</th>
            </tr>
          </thead>
          <tbody>
            {nozzles.map((n) => (
              <tr key={n.id}>
                <td className="num">{n.pumpNo}</td>
                <td className="num">{n.nozzleNo}</td>
                <td>{product(tanks.find((k) => k.id === n.tankId)?.productId ?? "")}</td>
                <td>
                  <input
                    inputMode="numeric"
                    aria-label={`${t("openingReading")} ${n.pumpNo}-${n.nozzleNo}`}
                    value={readings[n.id] ?? ""}
                    onChange={(e) => setReadings({ ...readings, [n.id]: e.target.value })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tw" style={{ marginTop: 10 }}>
        <table className="t">
          <thead>
            <tr>
              <th>{t("tank")}</th>
              <th>{t("product")}</th>
              <th>{t("capacityL")}</th>
              <th>{t("openingDip")}</th>
            </tr>
          </thead>
          <tbody>
            {tanks.map((k) => (
              <tr key={k.id}>
                <td>{k.code}</td>
                <td>{product(k.productId)}</td>
                <td className="num">{fmtLitres(k.capacityLitres)}</td>
                <td>
                  <input
                    inputMode="numeric"
                    aria-label={`${t("openingDip")} ${k.code}`}
                    value={dips[k.id] ?? ""}
                    onChange={(e) => setDips({ ...dips, [k.id]: e.target.value })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RefusalNote refusal={refusal} />
      <div className="acts">
        <button className="btn acc" type="submit" disabled={pending}>
          {t("goLive")}
        </button>
      </div>
    </form>
  );
}
