import { shiftClose } from "@okten/domain";
import { fmtLitres, fmtSar, useName, useT } from "../../app/i18n";
import { Num } from "../../app/ui";
import type { Catalog, ClosedShiftRecord } from "../../backend/types";

/** A closed shift's figures, recomputed from its effective inputs with the domain. */
export function evaluate(record: ClosedShiftRecord): shiftClose.ShiftEvaluation {
  return shiftClose.evaluateShift(record.draft, record.context);
}

export type CorrectTarget =
  | { kind: "meter_reading"; nozzleId: string; label: string; value: number }
  | { kind: "dip"; tankId: string; label: string; value: number }
  | { kind: "takings"; methodId: string; label: string; value: number };

/**
 * The figures of one closed shift: nozzles, tanks, and money where the user may see it. With
 * onCorrect, each typed figure gets a Correct button (Management).
 */
export function ShiftFigures({
  record,
  catalog,
  onCorrect,
}: {
  record: ClosedShiftRecord;
  catalog: Catalog;
  onCorrect?: ((target: CorrectTarget) => void) | undefined;
}) {
  const t = useT();
  const name = useName();
  const e = evaluate(record);
  const nozzle = (id: string) => catalog.nozzles.find((n) => n.id === id);
  const tank = (id: string) => catalog.tanks.find((k) => k.id === id);
  const product = (id: string | undefined) => catalog.products.find((p) => p.id === id)?.code ?? "";
  const fix = (target: CorrectTarget) =>
    onCorrect && (
      <button type="button" className="btn gh sm" onClick={() => onCorrect(target)}>
        {t("correct")}
      </button>
    );
  return (
    <>
      <div className="tw">
        <table className="t">
          <thead>
            <tr>
              <th>{t("pump")}</th>
              <th>{t("nozzle")}</th>
              <th>{t("product")}</th>
              <th>{t("previousReading")}</th>
              <th>{t("currentReading")}</th>
              <th>{t("dispensed")}</th>
              {record.hasMoney && <th>{t("nozzleSales")}</th>}
              {onCorrect && <th />}
            </tr>
          </thead>
          <tbody>
            {e.nozzles.map((n) => {
              const z = nozzle(n.nozzleId);
              return (
                <tr key={n.nozzleId}>
                  <td className="num">{z?.pumpNo}</td>
                  <td className="num">{z?.nozzleNo}</td>
                  <td>{product(tank(n.tankId)?.productId)}</td>
                  <td className="num">{fmtLitres(n.previous)}</td>
                  <td className="num">{n.current === null ? "—" : fmtLitres(n.current)}</td>
                  <td className="num">{n.dispensed === null ? "—" : fmtLitres(n.dispensed)}</td>
                  {record.hasMoney && (
                    <td className="num">
                      {n.salesHalalas === null ? "—" : fmtSar(n.salesHalalas)}
                    </td>
                  )}
                  {onCorrect && (
                    <td>
                      {fix({
                        kind: "meter_reading",
                        nozzleId: n.nozzleId,
                        label: `${t("currentReading")} ${z?.pumpNo ?? ""}-${z?.nozzleNo ?? ""}`,
                        value: n.current ?? 0,
                      })}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="tw" style={{ marginTop: 10 }}>
        <table className="t">
          <thead>
            <tr>
              <th>{t("tank")}</th>
              <th>{t("opening")}</th>
              <th>{t("received")}</th>
              <th>{t("dispensed")}</th>
              <th>{t("book")}</th>
              <th>{t("dip")}</th>
              <th>{t("stockVariance")}</th>
              {onCorrect && <th />}
            </tr>
          </thead>
          <tbody>
            {e.tanks.map((k) => (
              <tr key={k.tankId}>
                <td>
                  {tank(k.tankId)?.code} · {product(k.productId)}
                </td>
                <td className="num">{fmtLitres(k.opening)}</td>
                <td className="num">{fmtLitres(k.received)}</td>
                <td className="num">{fmtLitres(k.dispensed)}</td>
                <td className="num">{fmtLitres(k.book)}</td>
                <td className="num">{k.dip === null ? "—" : fmtLitres(k.dip)}</td>
                <td className={`num ${k.red ? "neg" : ""}`}>
                  {k.stockVariance === null ? "—" : fmtLitres(k.stockVariance)}
                </td>
                {onCorrect && (
                  <td>
                    {fix({
                      kind: "dip",
                      tankId: k.tankId,
                      label: `${t("dip")} ${tank(k.tankId)?.code ?? ""}`,
                      value: k.dip ?? 0,
                    })}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {record.hasMoney && (
        <div className="tw" style={{ marginTop: 10 }}>
          <table className="t">
            <tbody>
              {catalog.paymentMethods.map((m) => {
                const amount =
                  record.draft.takings.find((x) => x.methodId === m.id)?.amountHalalas ?? 0;
                return (
                  <tr key={m.id}>
                    <td>
                      {t("takings")} · {name(m)}
                    </td>
                    <td className="num">{fmtSar(amount)}</td>
                    {onCorrect && (
                      <td>
                        {fix({
                          kind: "takings",
                          methodId: m.id,
                          label: `${t("takings")} · ${name(m)}`,
                          value: amount,
                        })}
                      </td>
                    )}
                  </tr>
                );
              })}
              <tr>
                <td>{t("nozzleSales")}</td>
                <td className="num">{fmtSar(e.money.nozzleSalesHalalas)}</td>
              </tr>
              <tr>
                <td>{t("vat")}</td>
                <td className="num">{fmtSar(e.money.vatHalalas)}</td>
              </tr>
              <tr>
                <td>
                  <b>{t("cashGap")}</b>
                </td>
                <td className={`num ${e.money.cashGapHalalas < 0 ? "neg" : ""}`}>
                  <Num>{fmtSar(e.money.cashGapHalalas)}</Num>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
