import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBackend } from "../../app/backend-context";
import { fmtLitres, fmtSar, fmtTime, useName, useT } from "../../app/i18n";
import { Num } from "../../app/ui";
import type { SettingsData } from "../../backend/types";
import { Editor, type FieldDef } from "./Editor";
import { GoLivePanel } from "./GoLivePanel";
import { UsersPanel } from "./UsersPanel";

const SECTIONS = [
  "setRegions",
  "setProducts",
  "setStations",
  "setTanks",
  "setPayments",
  "setCarriers",
  "setUsers",
] as const;

export function useSettings() {
  const backend = useBackend();
  return useQuery({ queryKey: ["settings"], queryFn: () => backend.settings() });
}

/** Management's settings: what the organization runs on, in the order it is set up. */
export function SettingsPage() {
  const t = useT();
  const settings = useSettings();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("setRegions");
  return (
    <>
      <div className="note i" style={{ marginBottom: 12 }}>
        {t("setupOrder")}
      </div>
      <div className="tabs" role="tablist">
        {SECTIONS.map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={section === key}
            className={section === key ? "on" : ""}
            onClick={() => setSection(key)}
          >
            {t(key)}
          </button>
        ))}
      </div>
      {!settings.data ? (
        <p className="mut">{t("loading")}</p>
      ) : (
        <Section section={section} data={settings.data} />
      )}
    </>
  );
}

function Section({ section, data }: { section: string; data: SettingsData }) {
  const t = useT();
  const name = useName();
  const [stationId, setStationId] = useState(data.stations[0]?.id ?? "");
  const named: FieldDef[] = [
    { key: "code", label: t("code"), type: "text" },
    { key: "nameAr", label: t("nameAr"), type: "text" },
    { key: "nameEn", label: t("nameEn"), type: "text" },
  ];
  const activeField: FieldDef = { key: "active", label: t("active"), type: "bool" };
  const options = (rows: { id: string; code: string; nameAr: string; nameEn: string }[]) =>
    rows.map((r) => ({ value: r.id, label: `${r.code} · ${name(r)}` }));
  const codeName = { label: t("code"), cell: (r: { code: string }) => r.code };
  const nameCol = {
    label: t("name"),
    cell: (r: { nameAr: string; nameEn: string }) => name(r),
  };
  const activeCol = {
    label: t("active"),
    cell: (r: { active: boolean }) => (
      <span className={`pill ${r.active ? "ok" : ""}`}>{t(r.active ? "active" : "inactive")}</span>
    ),
  };
  const byId = <R extends { id: string }>(rows: R[], id: string | null) =>
    rows.find((r) => r.id === id);
  const now = new Date();
  const currentPrice = (productId: string) =>
    data.prices
      .filter((p) => p.productId === productId && new Date(p.validFrom) <= now)
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0];

  switch (section) {
    case "setRegions":
      return (
        <>
          <Editor
            kind="region"
            title={t("regions")}
            rows={data.regions}
            columns={[codeName, nameCol]}
            fields={named}
            blank={{}}
          />
          <Editor
            kind="terminal"
            title={t("terminals")}
            rows={data.terminals}
            columns={[codeName, nameCol, activeCol]}
            fields={[...named, activeField]}
            blank={{ active: true }}
          />
          <Editor
            kind="regionOwner"
            title={t("regionOwners")}
            rows={data.regionOwners}
            columns={[
              { label: t("region"), cell: (r) => name(byId(data.regions, r.regionId)) },
              {
                label: t("owner"),
                cell: (r) => byId(data.users, r.profileId)?.fullName ?? "",
              },
              { label: t("fromDate"), cell: (r) => <Num>{r.fromDate}</Num> },
              { label: t("toDate"), cell: (r) => <Num>{r.toDate ?? "—"}</Num> },
              { label: t("isCover"), cell: (r) => (r.isCover ? "✓" : "") },
            ]}
            fields={[
              {
                key: "regionId",
                label: t("region"),
                type: "select",
                options: options(data.regions),
              },
              {
                key: "profileId",
                label: t("owner"),
                type: "select",
                options: data.users
                  .filter((u) => u.role === "movement_supervisor" && u.active)
                  .map((u) => ({ value: u.id, label: `${u.code} · ${u.fullName}` })),
              },
              { key: "fromDate", label: t("fromDate"), type: "date" },
              { key: "toDate", label: t("toDate"), type: "date", optional: true },
              { key: "isCover", label: t("isCover"), type: "bool" },
            ]}
            blank={{ fromDate: now.toISOString().slice(0, 10), isCover: false, toDate: null }}
          />
        </>
      );
    case "setProducts":
      return (
        <>
          <Editor
            kind="product"
            title={t("products")}
            rows={data.products}
            columns={[
              codeName,
              nameCol,
              { label: t("defaultLoad"), cell: (r) => <Num>{fmtLitres(r.defaultLoadLitres)}</Num> },
              {
                label: t("currentPrice"),
                cell: (r) => {
                  const p = currentPrice(r.id);
                  return p ? <Num>{fmtSar(p.priceHalalas)}</Num> : "—";
                },
              },
            ]}
            fields={[
              ...named,
              { key: "defaultLoadLitres", label: t("defaultLoad"), type: "number" },
            ]}
            blank={{ defaultLoadLitres: 32_000 }}
          />
          <Editor
            kind="price"
            title={t("prices")}
            rows={data.prices}
            editable={false}
            columns={[
              { label: t("product"), cell: (r) => byId(data.products, r.productId)?.code ?? "" },
              { label: t("pricePerLitre"), cell: (r) => <Num>{fmtSar(r.priceHalalas)}</Num> },
              { label: t("validFrom"), cell: (r) => <Num>{fmtTime(new Date(r.validFrom))}</Num> },
            ]}
            fields={[
              {
                key: "productId",
                label: t("product"),
                type: "select",
                options: options(data.products),
              },
              { key: "priceHalalas", label: t("pricePerLitre"), type: "money" },
              { key: "validFrom", label: t("validFrom"), type: "datetime" },
            ]}
            blank={{ validFrom: now.toISOString() }}
          />
        </>
      );
    case "setStations":
      return (
        <>
          <Editor
            kind="station"
            title={t("setStations")}
            rows={data.stations}
            columns={[
              codeName,
              nameCol,
              { label: t("region"), cell: (r) => name(byId(data.regions, r.regionId)) },
              {
                label: t("shift"),
                cell: (r) => (
                  <Num>
                    {r.morningStart} / {r.nightStart}
                  </Num>
                ),
              },
              activeCol,
            ]}
            fields={[
              ...named,
              {
                key: "regionId",
                label: t("region"),
                type: "select",
                options: options(data.regions),
              },
              {
                key: "terminalId",
                label: t("terminal"),
                type: "select",
                options: options(data.terminals.filter((x) => x.active)),
              },
              { key: "city", label: t("city"), type: "text", optional: true },
              { key: "qrCode", label: t("stationQr"), type: "text", optional: true },
              { key: "morningStart", label: t("morningStart"), type: "time" },
              { key: "nightStart", label: t("nightStart"), type: "time" },
              activeField,
            ]}
            blank={{ morningStart: "06:00", nightStart: "18:00", active: true, city: null }}
            prepare={(row) => ({ ...row, qrCode: row.qrCode || `QR-${String(row.code)}` })}
          />
          <GoLivePanel stations={data.stations.filter((s) => s.active)} />
        </>
      );
    case "setTanks": {
      const tanks = data.tanks.filter((k) => k.stationId === stationId);
      const tankIds = new Set(tanks.map((k) => k.id));
      return (
        <>
          <div className="card">
            <label className="f" style={{ maxWidth: 320 }}>
              <span>{t("station")}</span>
              <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
                {options(data.stations).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {stationId && (
            <>
              <Editor
                kind="tank"
                title={t("tanks")}
                rows={tanks}
                columns={[
                  codeName,
                  {
                    label: t("product"),
                    cell: (r) => byId(data.products, r.productId)?.code ?? "",
                  },
                  { label: t("capacityL"), cell: (r) => <Num>{fmtLitres(r.capacityLitres)}</Num> },
                  activeCol,
                ]}
                fields={[
                  { key: "code", label: t("code"), type: "text" },
                  {
                    key: "productId",
                    label: t("product"),
                    type: "select",
                    options: options(data.products),
                  },
                  { key: "capacityLitres", label: t("capacityL"), type: "number" },
                  activeField,
                ]}
                blank={{ stationId, active: true }}
              />
              <Editor
                kind="nozzle"
                title={t("nozzles")}
                rows={data.nozzles.filter((n) => tankIds.has(n.tankId))}
                columns={[
                  { label: t("pumpNo"), cell: (r) => <Num>{r.pumpNo}</Num> },
                  { label: t("nozzleNo"), cell: (r) => <Num>{r.nozzleNo}</Num> },
                  {
                    label: t("tank"),
                    cell: (r) => {
                      const k = byId(data.tanks, r.tankId);
                      return k ? `${k.code} · ${byId(data.products, k.productId)?.code ?? ""}` : "";
                    },
                  },
                  { label: t("serialNo"), cell: (r) => r.serialNo ?? "" },
                  activeCol,
                ]}
                fields={[
                  { key: "pumpNo", label: t("pumpNo"), type: "number" },
                  { key: "nozzleNo", label: t("nozzleNo"), type: "number" },
                  {
                    key: "tankId",
                    label: t("tank"),
                    type: "select",
                    options: tanks.map((k) => ({
                      value: k.id,
                      label: `${k.code} · ${byId(data.products, k.productId)?.code ?? ""}`,
                    })),
                  },
                  { key: "serialNo", label: t("serialNo"), type: "text", optional: true },
                  activeField,
                ]}
                blank={{ stationId, active: true, serialNo: null }}
              />
            </>
          )}
        </>
      );
    }
    case "setPayments":
      return (
        <Editor
          kind="paymentMethod"
          title={t("setPayments")}
          rows={[...data.paymentMethods].sort((a, b) => a.sort - b.sort)}
          columns={[
            codeName,
            nameCol,
            { label: t("sort"), cell: (r) => <Num>{r.sort}</Num> },
            activeCol,
          ]}
          fields={[...named, { key: "sort", label: t("sort"), type: "number" }, activeField]}
          blank={{ sort: data.paymentMethods.length, active: true }}
        />
      );
    case "setCarriers":
      return (
        <Editor
          kind="carrier"
          title={t("setCarriers")}
          rows={data.carriers}
          columns={[
            codeName,
            nameCol,
            { label: t("mobile"), cell: (r) => r.phone ?? "" },
            activeCol,
          ]}
          fields={[
            ...named,
            { key: "phone", label: t("mobile"), type: "text", optional: true },
            activeField,
          ]}
          blank={{ active: true, phone: null }}
        />
      );
    case "setUsers":
      return <UsersPanel data={data} />;
    default:
      return null;
  }
}
