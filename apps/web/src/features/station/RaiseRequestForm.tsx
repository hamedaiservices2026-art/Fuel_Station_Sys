import { useState } from "react";
import { fuelRequest } from "@okten/domain";
import { stationFacts } from "../requests/CapacityWarning";
import type { Catalog } from "../../backend/types";
import { useCommand, useStock } from "../../app/backend-context";
import { useName, useT } from "../../app/i18n";
import { QueuedNote, RefusalNote } from "../../app/ui";

/**
 * One form for every product the station has tanks for; the system splits it into one request per
 * load per product (grilling 3), each with an id made here (ADR 0012).
 */
export function RaiseRequestForm({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const name = useName();
  const command = useCommand();
  const stock = useStock(stationId);
  const tanks = catalog.tanks.filter((k) => k.stationId === stationId);
  const products = catalog.products.filter((p) => tanks.some((k) => k.productId === p.id));
  const balanceOf = (productId: string) =>
    tanks
      .filter((k) => k.productId === productId)
      .reduce((sum, k) => sum + (stock.data?.find((s) => s.tankId === k.id)?.litres ?? 0), 0);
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
    setLines((l) => ({
      ...l,
      [productId]: { ...line(productId), [key]: value.replace(/\D/g, "") },
    }));
  const chosen = products.filter((p) => Number(line(p.id).loads) > 0);
  // Each load is checked on its own when sent; warn when they do not fit together.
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
    <div className="card sect-m">
      <h3>{t("newRequest")}</h3>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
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
                requestIds: Array.from({ length: Number(l.loads) }, () => crypto.randomUUID()),
              };
            }),
          });
          if (outcome.status !== "refused") {
            setLines({});
            setNotes("");
            setSent(true);
          }
        }}
      >
        <div className="tw">
          <table className="t stack">
            <thead>
              <tr>
                <th>{t("product")}</th>
                <th>{t("loads")}</th>
                <th>{t("litresPerLoad")}</th>
                <th>{t("currentBalance")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="lead">
                    <span className="plate">{p.code}</span>{" "}
                    <span className="mut sm">{name(p)}</span>
                  </td>
                  <td data-label={t("loads")} className="wide">
                    <div className="stepper">
                      <button
                        type="button"
                        aria-label={`${t("loadLess")} · ${p.code}`}
                        onClick={() =>
                          set(p.id, "loads", String(Math.max(0, Number(line(p.id).loads) - 1 || 0)))
                        }
                      >
                        −
                      </button>
                      <input
                        aria-label={`${t("loads")} ${p.code}`}
                        inputMode="numeric"
                        value={line(p.id).loads}
                        onChange={(e) => set(p.id, "loads", e.target.value)}
                      />
                      <button
                        type="button"
                        aria-label={`${t("loadMore")} · ${p.code}`}
                        onClick={() =>
                          set(p.id, "loads", String((Number(line(p.id).loads) || 0) + 1))
                        }
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td data-label={t("litresPerLoad")}>
                    <input
                      aria-label={`${t("litresPerLoad")} ${p.code}`}
                      inputMode="numeric"
                      value={line(p.id).litres}
                      onChange={(e) => set(p.id, "litres", e.target.value)}
                    />
                  </td>
                  <td data-label={t("currentBalance")}>
                    <input
                      aria-label={`${t("currentBalance")} ${p.code}`}
                      inputMode="numeric"
                      value={line(p.id).balance}
                      onChange={(e) => set(p.id, "balance", e.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="form" style={{ marginTop: 10 }}>
          <label className="f">
            <span>{t("notes")}</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <button className="btn acc" disabled={command.pending || chosen.length === 0}>
            {t("raise")}
          </button>
        </div>
        {crowded.length > 0 && (
          <div className="note">
            {crowded.map((p) => p.code).join("، ")}: {t("loadsTogetherWarning")}
          </div>
        )}
        {sent && !command.refusal && <div className="note s">{t("done")}</div>}
        <QueuedNote queued={command.queued} />
        <RefusalNote refusal={command.refusal} />
      </form>
    </div>
  );
}
