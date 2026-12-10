import { useState } from "react";
import { useCommand } from "../../app/backend-context";
import { useName, useT } from "../../app/i18n";
import { Field, RefusalNote } from "../../app/ui";
import type { Catalog } from "../../backend/types";

type Form = "createForStation" | "externalDelivery" | null;

/**
 * The movement supervisor's own requests: Create for station (a request raised from the office
 * for a station of their region) and External delivery (a bulk sale to an outside customer, booked
 * straight onto a carrier).
 */
export function OfficeForms({ catalog }: { catalog: Catalog }) {
  const t = useT();
  const [open, setOpen] = useState<Form>(null);
  return (
    <div className="card">
      <div className="acts" style={{ marginTop: 0 }}>
        {(["createForStation", "externalDelivery"] as const).map((key) => (
          <button
            key={key}
            className={`btn ${open === key ? "acc" : "gh"}`}
            onClick={() => setOpen(open === key ? null : key)}
          >
            {t(key)}
          </button>
        ))}
      </div>
      {open === "createForStation" && (
        <CreateForStationForm catalog={catalog} onDone={() => setOpen(null)} />
      )}
      {open === "externalDelivery" && (
        <ExternalDeliveryForm catalog={catalog} onDone={() => setOpen(null)} />
      )}
    </div>
  );
}

const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : 0);

function CreateForStationForm({ catalog, onDone }: { catalog: Catalog; onDone: () => void }) {
  const t = useT();
  const name = useName();
  const { send, pending, refusal } = useCommand();
  const [stationId, setStationId] = useState("");
  const [productId, setProductId] = useState("");
  const [litres, setLitres] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [notes, setNotes] = useState("");
  const products = catalog.products.filter((p) =>
    catalog.tanks.some((k) => k.stationId === stationId && k.productId === p.id),
  );
  return (
    <form
      style={{ marginTop: 12 }}
      data-testid="create-for-station"
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await send("CreateForStation", {
          requestId: crypto.randomUUID(),
          stationId,
          productId,
          litres: whole(litres),
          neededBy: neededBy ? new Date(neededBy).toISOString() : null,
          notes: notes.trim() || null,
        });
        if (outcome.status === "accepted") onDone();
      }}
    >
      <div className="form">
        <Field label={t("station")}>
          <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
            <option value="">{t("choose")}</option>
            {catalog.stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {name(s)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("product")}>
          <select value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">{t("choose")}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {name(p)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("requestedLitres")}>
          <input inputMode="numeric" value={litres} onChange={(e) => setLitres(e.target.value)} />
        </Field>
        <Field label={t("neededBy")}>
          <input
            type="datetime-local"
            value={neededBy}
            onChange={(e) => setNeededBy(e.target.value)}
          />
        </Field>
        <Field label={t("notes")}>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      <RefusalNote refusal={refusal} />
      <div className="acts">
        <button className="btn acc" type="submit" disabled={pending}>
          {t("createForStation")}
        </button>
      </div>
    </form>
  );
}

function ExternalDeliveryForm({ catalog, onDone }: { catalog: Catalog; onDone: () => void }) {
  const t = useT();
  const name = useName();
  const { send, pending, refusal } = useCommand();
  const [v, setV] = useState({
    customerName: "",
    productId: "",
    terminalId: "",
    carrierId: "",
    bookingNo: "",
    radNo: "",
    bookedLitres: "",
  });
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  const select = (
    key: "productId" | "terminalId" | "carrierId",
    rows: { id: string; code: string; nameAr: string; nameEn: string }[],
  ) => (
    <select value={v[key]} onChange={(e) => set({ [key]: e.target.value })}>
      <option value="">{t("choose")}</option>
      {rows.map((r) => (
        <option key={r.id} value={r.id}>
          {r.code} · {name(r)}
        </option>
      ))}
    </select>
  );
  return (
    <form
      style={{ marginTop: 12 }}
      data-testid="external-delivery"
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await send("BookExternalDelivery", {
          requestId: crypto.randomUUID(),
          customerName: v.customerName,
          productId: v.productId,
          terminalId: v.terminalId,
          carrierId: v.carrierId,
          booking: {
            bookingNo: v.bookingNo,
            radNo: v.radNo.trim() || null,
            bookedLitres: whole(v.bookedLitres),
          },
        });
        if (outcome.status === "accepted") onDone();
      }}
    >
      <div className="form">
        <Field label={t("customerName")}>
          <input value={v.customerName} onChange={(e) => set({ customerName: e.target.value })} />
        </Field>
        <Field label={t("product")}>{select("productId", catalog.products)}</Field>
        <Field label={t("terminal")}>{select("terminalId", catalog.terminals)}</Field>
        <Field label={t("bookingNo")}>
          <input
            dir="ltr"
            value={v.bookingNo}
            onChange={(e) => set({ bookingNo: e.target.value })}
          />
        </Field>
        <Field label={t("radNo")}>
          <input dir="ltr" value={v.radNo} onChange={(e) => set({ radNo: e.target.value })} />
        </Field>
        <Field label={t("bookedLitres")}>
          <input
            inputMode="numeric"
            value={v.bookedLitres}
            onChange={(e) => set({ bookedLitres: e.target.value })}
          />
        </Field>
        <Field label={t("carrier")}>{select("carrierId", catalog.carriers)}</Field>
      </div>
      <RefusalNote refusal={refusal} />
      <div className="acts">
        <button className="btn acc" type="submit" disabled={pending}>
          {t("externalDelivery")}
        </button>
      </div>
    </form>
  );
}
