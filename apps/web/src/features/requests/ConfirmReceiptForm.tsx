import { useState } from "react";
import type { Catalog, RequestRow } from "../../backend/types";
import { useCommand } from "../../app/backend-context";
import { fmtLitres, useT } from "../../app/i18n";
import { Field, Num, RefusalNote } from "../../app/ui";

/**
 * The station's Receipt: a dip before and after unloading for each tank of the product it went
 * into; received litres per tank are the difference (design: several tanks of one product).
 */
export function ConfirmReceiptForm({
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
      [tankId]: { before: "", after: "", ...d[tankId], [key]: value.replace(/\D/g, "") },
    }));

  return (
    <form
      style={{ marginTop: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await command.send("ConfirmReceipt", {
          requestId: r.id,
          tanks: filled.map(({ tankId, dipBefore, dipAfter }) => ({ tankId, dipBefore, dipAfter })),
          dipAfterAt: new Date().toISOString(),
          movementIds: filled.map(() => crypto.randomUUID()),
        });
        if (outcome.status === "accepted") onDone();
      }}
    >
      {tanks.map((k) => (
        <div className="form" key={k.id} style={{ marginBottom: 8 }}>
          <Field label={`${t("tank")} ${k.code} · ${t("dipBefore")}`}>
            <input
              inputMode="numeric"
              value={dips[k.id]?.before ?? ""}
              onChange={(e) => set(k.id, "before", e.target.value)}
            />
          </Field>
          <Field label={t("dipAfter")}>
            <input
              inputMode="numeric"
              value={dips[k.id]?.after ?? ""}
              onChange={(e) => set(k.id, "after", e.target.value)}
            />
          </Field>
        </div>
      ))}
      <div className="kv">
        <div>
          <span>{t("deliveredLitres")}</span>
          <b className="num">{fmtLitres(delivered)}</b>
        </div>
        <div>
          <span>{t("receivedLitres")}</span>
          <b className="num">{fmtLitres(received)}</b>
        </div>
        <div>
          <span>{t("deliveryVariance")}</span>
          <b>
            <Num>{received - delivered}</Num>
          </b>
        </div>
      </div>
      <button className="btn ok" disabled={command.pending || filled.length === 0}>
        {t("ConfirmReceipt")}
      </button>
      <RefusalNote refusal={command.refusal} />
    </form>
  );
}
