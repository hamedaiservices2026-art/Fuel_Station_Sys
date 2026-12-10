import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { shiftClose, type fuelRequest } from "@okten/domain";
import type { Outcome } from "@okten/gateway";
import { OfflineError, type Envelope } from "./offline/outbox";
import type {
  Backend,
  Catalog,
  ClosedShiftRecord,
  CorrectionRequestRow,
  DayLockRow,
  JobView,
  Notice,
  OpenShift,
  Profile,
  RequestRow,
  SettingKind,
  SettingsData,
} from "./types";

/** Sign-in is by user code: accounts are created by Management as `<code>@okten.local` (grilling 16). */
const emailOf = (code: string) => `${code.trim().toLowerCase()}@okten.local`;

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const date = (v: unknown) => (v ? new Date(String(v)) : null);
const many = (v: unknown): Row[] => (Array.isArray(v) ? v : v ? [v as Row] : []);

/** A fuel_requests row with its current booking, its latest carrier job and its receipt. */
function toRequest(r: Row): RequestRow {
  const booking = many(r.aramco_bookings).find((b) => !b.superseded_at);
  const jobs = many(r.carrier_jobs).sort((a, b) =>
    String(b.assigned_at).localeCompare(String(a.assigned_at)),
  );
  const job = jobs.find((j) => !j.ended_at) ?? jobs[0];
  const receipt = many(r.receipts)[0];
  return {
    id: String(r.id),
    no: Number(r.no),
    kind: r.kind as "station" | "external",
    stationId: str(r.station_id),
    deliveryStationId: str(r.delivery_station_id),
    customerName: str(r.customer_name),
    productId: String(r.product_id),
    requestedLitres: Number(r.requested_litres),
    neededBy: date(r.needed_by),
    notes: str(r.notes),
    status: r.status as fuelRequest.RequestStatus,
    ownerId: str(r.owner_id),
    booking: booking
      ? {
          bookingNo: String(booking.booking_no),
          radNo: str(booking.rad_no),
          terminalId: String(booking.terminal_id),
          slotAt: date(booking.slot_at),
          bookedLitres: Number(booking.booked_litres),
          proofPath: str(booking.proof_path),
        }
      : null,
    job: job
      ? {
          carrierId: String(job.carrier_id),
          driverId: str(job.driver_id),
          driverName: str(job.driver_name),
          plate: str(job.plate),
          driverMobile: str(job.driver_mobile),
          loadedLitres: num(job.loaded_litres),
          deliveredLitres: num(job.delivered_litres),
          deliveryNotePath: str(job.delivery_note_path),
          qr: (job.qr as "checked" | "skipped" | null) ?? null,
          notDeliveredReason: (job.not_delivered_reason as fuelRequest.NotDeliveredReason) ?? null,
          notDeliveredNote: str(job.not_delivered_note),
        }
      : null,
    assignedAt: date(r.assigned_at),
    dueAt: date(r.due_at),
    deliveredAt: date(r.delivered_at),
    receipt: receipt
      ? {
          tanks: many(receipt.receipt_tanks).map((t) => ({
            tankId: String(t.tank_id),
            dipBefore: Number(t.dip_before),
            dipAfter: Number(t.dip_after),
            receivedLitres: Number(t.received_litres),
          })),
          receivedLitres: Number(receipt.received_litres),
          dipAfterAt: new Date(String(receipt.dip_after_at)),
          deliveryVariance: Number(receipt.delivery_variance),
        }
      : null,
    reason: str(r.reason),
    reviewNote: str(r.review_note),
  };
}

const named = (r: Row) => ({
  id: String(r.id),
  code: String(r.code),
  nameAr: String(r.name_ar),
  nameEn: String(r.name_en),
});

/** Where each settings kind lives. */
const SETTING_TABLES: Record<SettingKind, string> = {
  region: "regions",
  terminal: "terminals",
  station: "stations",
  product: "products",
  price: "product_prices",
  tank: "tanks",
  nozzle: "nozzles",
  carrier: "carriers",
  paymentMethod: "payment_methods",
  regionOwner: "region_owners",
  user: "profiles",
};
const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const TIME = /^\d{2}:\d{2}:\d{2}$/;
/** A table row as the screens use it: camelCase keys, times as "HH:MM", no org or audit columns. */
function fromRow(row: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (["org_id", "created_at", "updated_at", "created_by"].includes(key)) continue;
    out[camel(key)] = typeof value === "string" && TIME.test(value) ? value.slice(0, 5) : value;
  }
  return out;
}
function toRow(row: Record<string, unknown>): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) if (key !== "id") out[snake(key)] = value;
  return out;
}

/**
 * The Supabase adapter: Supabase Auth for sign-in, table and view reads under row-level security,
 * and every write as a command to the `commands` Edge Function.
 */
/** What differs between the browser and the native app. */
export interface SupabaseBackendOptions {
  /** Where the sign-in session is kept; the browser's localStorage when left out. */
  storage?: {
    getItem(key: string): Promise<string | null> | string | null;
    setItem(key: string, value: string): Promise<void> | void;
    removeItem(key: string): Promise<void> | void;
  };
  /** Whether the device knows it has no signal; the browser's navigator.onLine when left out. */
  isOffline?: () => boolean;
  /** Sent with every command, to tell the web app and the native app apart in the logs. */
  deviceId?: string;
}

export function createSupabaseBackend(
  url: string,
  anonKey: string,
  options: SupabaseBackendOptions = {},
): Backend {
  const sb: SupabaseClient = createClient(
    url,
    anonKey,
    options.storage
      ? {
          auth: {
            storage: options.storage,
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: false,
          },
        }
      : undefined,
  );
  const must = <T>(result: { data: T | null; error: { message: string } | null }): T => {
    if (result.error) throw new Error(result.error.message);
    return result.data as T;
  };

  let lastProfileId: string | null = null;
  // The session is kept on the phone, so the outbox knows whose items are whose before any
  // network call succeeds (an app opened without a signal).
  void sb.auth.getSession().then(({ data }) => {
    lastProfileId ??= data.session?.user.id ?? null;
  });

  async function profile(): Promise<Profile | null> {
    const { data } = await sb.auth.getUser();
    if (!data.user) return null;
    const rows = must(
      await sb
        .from("profiles")
        .select("id, code, full_name, role, station_id, carrier_id")
        .eq("id", data.user.id),
    ) as Row[];
    const p = rows[0];
    lastProfileId = p ? String(p.id) : null;
    return p
      ? {
          id: String(p.id),
          code: String(p.code),
          fullName: String(p.full_name),
          role: p.role as Profile["role"],
          stationId: str(p.station_id),
          carrierId: str(p.carrier_id),
        }
      : null;
  }

  const offline =
    options.isOffline ?? (() => typeof navigator !== "undefined" && navigator.onLine === false);
  async function submit(envelope: Envelope, jobLink?: string): Promise<Outcome> {
    if (offline()) throw new OfflineError();
    const headers: Record<string, string> = {
      "content-type": "application/json",
      apikey: anonKey,
    };
    if (jobLink) headers["x-job-link"] = jobLink;
    else {
      const { data } = await sb.auth.getSession();
      if (data.session) headers.authorization = `Bearer ${data.session.access_token}`;
    }
    let res: Response;
    try {
      res = await fetch(`${url}/functions/v1/commands`, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...envelope, deviceId: options.deviceId ?? "web" }),
      });
    } catch {
      throw new OfflineError();
    }
    // A gateway that is down or overloaded is retried later, like a lost signal.
    if ([502, 503, 504].includes(res.status)) throw new OfflineError(`gateway ${res.status}`);
    return (await res.json()) as Outcome;
  }

  return {
    mode: "supabase",
    submit,
    currentProfileId: () => lastProfileId,
    async putPhoto(path, file) {
      if (offline()) throw new OfflineError();
      // The native app sends the photo's bytes; it is always a JPEG there.
      const { error } = await sb.storage
        .from("photos")
        .upload(path, file, file instanceof ArrayBuffer ? { contentType: "image/jpeg" } : {});
      if (!error) return;
      const status = String((error as { statusCode?: string | number }).statusCode ?? "");
      if (status === "409" || /exists/i.test(error.message)) return;
      if (error.name === "StorageUnknownError" || offline()) throw new OfflineError();
      throw error;
    },
    async signIn(code, password) {
      const { error } = await sb.auth.signInWithPassword({ email: emailOf(code), password });
      return error ? null : profile();
    },
    async signOut() {
      lastProfileId = null;
      await sb.auth.signOut();
    },
    me: profile,
    async catalog(): Promise<Catalog> {
      const [stations, products, carriers, terminals, tanks, nozzles, methods] = await Promise.all([
        sb.from("stations").select("*").eq("active", true).order("code"),
        sb.from("products").select("*").order("code"),
        sb.from("carriers").select("*").order("code"),
        sb.from("terminals").select("*").order("code"),
        sb.from("tanks").select("*").eq("active", true).order("code"),
        sb.from("nozzles").select("*").eq("active", true).order("pump_no").order("nozzle_no"),
        sb.from("payment_methods").select("*").order("sort"),
      ]).then((results) => results.map((r) => must(r) as Row[]));
      return {
        stations: (stations ?? []).map((s) => ({
          ...named(s),
          regionId: String(s.region_id),
          qrCode: String(s.qr_code),
          terminalId: String(s.terminal_id),
          morningStart: String(s.morning_start).slice(0, 5),
          nightStart: String(s.night_start).slice(0, 5),
        })),
        products: (products ?? []).map((p) => ({
          ...named(p),
          defaultLoadLitres: Number(p.default_load_litres),
        })),
        carriers: (carriers ?? []).map(named),
        terminals: (terminals ?? []).map(named),
        tanks: (tanks ?? []).map((t) => ({
          id: String(t.id),
          stationId: String(t.station_id),
          productId: String(t.product_id),
          code: String(t.code),
          capacityLitres: Number(t.capacity_litres),
        })),
        nozzles: (nozzles ?? []).map((n) => ({
          id: String(n.id),
          stationId: String(n.station_id),
          tankId: String(n.tank_id),
          pumpNo: Number(n.pump_no),
          nozzleNo: Number(n.nozzle_no),
        })),
        paymentMethods: (methods ?? []).map(named),
      };
    },
    async requests() {
      const rows = must(
        await sb
          .from("fuel_requests")
          .select("*, aramco_bookings(*), carrier_jobs(*), receipts(*, receipt_tanks(*))")
          .order("no", { ascending: false })
          .limit(500),
      ) as Row[];
      return rows.map(toRequest);
    },
    async stock(stationId) {
      const rows = must(
        await sb.from("tank_stock").select("tank_id, stock_litres").eq("station_id", stationId),
      ) as Row[];
      return rows.map((r) => ({ tankId: String(r.tank_id), litres: Number(r.stock_litres) }));
    },
    async openShift(stationId): Promise<OpenShift> {
      const [station, last, live, nozzles, tanks, prices, limits] = await Promise.all([
        sb.from("stations").select("morning_start, night_start").eq("id", stationId).single(),
        sb
          .from("shifts")
          .select("business_date, shift")
          .eq("station_id", stationId)
          .order("ends_at", { ascending: false })
          .limit(1),
        sb.from("station_go_live").select("at").eq("station_id", stationId),
        sb.from("nozzle_handover").select("nozzle_id, previous").eq("station_id", stationId),
        sb.from("tank_handover").select("tank_id, opening").eq("station_id", stationId),
        sb.from("product_prices").select("product_id, price_halalas, valid_from"),
        sb.from("settings").select("key, value"),
      ]);
      const s = must(station) as Row;
      const times = {
        morningStart: String(s.morning_start).slice(0, 5),
        nightStart: String(s.night_start).slice(0, 5),
      };
      const lastRow = (must(last) as Row[])[0];
      const goLive = (must(live) as Row[])[0];
      if (!lastRow && !goLive) throw new Error("not_live");
      const next = lastRow
        ? shiftClose.nextShift(String(lastRow.business_date), lastRow.shift as shiftClose.ShiftKind)
        : shiftClose.shiftAt(new Date(String(goLive?.at)), times);
      const { start, end } = shiftClose.shiftHours(next.businessDate, next.shift, times);

      const catalogTanks = must(
        await sb
          .from("tanks")
          .select("id, product_id, capacity_litres")
          .eq("station_id", stationId),
      ) as Row[];
      const nozzleTanks = must(
        await sb.from("nozzles").select("id, tank_id").eq("station_id", stationId),
      ) as Row[];
      const receipts = must(
        await sb
          .from("uncounted_receipt_tanks")
          .select("tank_id, received_litres, dip_after_at")
          .eq("station_id", stationId)
          .lt("dip_after_at", end.toISOString()),
      ) as Row[];
      const draft = must(
        await sb
          .from("shift_drafts")
          .select("draft")
          .eq("station_id", stationId)
          .eq("business_date", next.businessDate)
          .eq("shift", next.shift),
      ) as Row[];
      const setting = (key: string, fallback: number) =>
        Number((must(limits) as Row[]).find((r) => r.key === key)?.value ?? fallback);
      const d = shiftClose.DEFAULT_SHIFT_LIMITS;
      const openings = must(tanks) as Row[];
      return {
        ...next,
        draft: (draft[0]?.draft as shiftClose.ShiftDraft | undefined) ?? null,
        context: {
          shiftId: crypto.randomUUID(),
          start,
          end,
          alreadyClosed: false,
          nozzles: (must(nozzles) as Row[]).map((n) => ({
            id: String(n.nozzle_id),
            tankId: String(nozzleTanks.find((x) => x.id === n.nozzle_id)?.tank_id),
            previous: Number(n.previous),
          })),
          tanks: catalogTanks
            .filter((t) => openings.some((o) => o.tank_id === t.id))
            .map((t) => ({
              id: String(t.id),
              productId: String(t.product_id),
              capacityLitres: Number(t.capacity_litres),
              opening: Number(openings.find((o) => o.tank_id === t.id)?.opening ?? 0),
            })),
          receipts: receipts
            .filter((r) => catalogTanks.some((t) => t.id === r.tank_id))
            .map((r) => ({
              tankId: String(r.tank_id),
              litres: Number(r.received_litres),
              // A late receipt (after an early close) counts in this shift: move it to the start.
              at: new Date(Math.max(start.getTime(), Date.parse(String(r.dip_after_at)))),
            })),
          prices: (must(prices) as Row[]).map((p) => ({
            productId: String(p.product_id),
            priceHalalas: Number(p.price_halalas),
            validFrom: new Date(String(p.valid_from)),
          })),
          limits: {
            tankVarianceBasisPoints: setting("tank_variance_bp", d.tankVarianceBasisPoints),
            tankVarianceMinLitres: setting("tank_variance_min_litres", d.tankVarianceMinLitres),
            unusualReadingLitres: setting("unusual_reading_litres", d.unusualReadingLitres),
          },
        },
      };
    },
    async jobForLink(token) {
      const data = must(await sb.rpc("job_for_link", { token }));
      return (data as JobView | null) ?? null;
    },
    async uploadPhoto(folder, file) {
      const path = `${folder}/${crypto.randomUUID()}-${file.name}`;
      must(await sb.storage.from("photos").upload(path, file));
      return path;
    },
    send(type, payload, jobLink): Promise<Outcome> {
      return submit(
        { commandId: crypto.randomUUID(), type, payload, issuedAt: new Date().toISOString() },
        jobLink,
      );
    },
    async settings(): Promise<SettingsData> {
      const kinds = Object.keys(SETTING_TABLES) as SettingKind[];
      const results = await Promise.all(
        kinds.map((kind) => {
          const query = sb.from(SETTING_TABLES[kind]).select("*");
          return kind === "price"
            ? query.order("valid_from", { ascending: false })
            : kind === "regionOwner"
              ? query.order("from_date", { ascending: false })
              : kind === "nozzle"
                ? query.order("pump_no").order("nozzle_no")
                : query.order("code");
        }),
      );
      const data: Record<string, unknown[]> = {};
      kinds.forEach((kind, i) => {
        data[`${kind}s`] = (must(results[i] as { data: Row[] | null; error: null }) ?? []).map(
          fromRow,
        );
      });
      return data as unknown as SettingsData;
    },
    async saveSetting(kind, row) {
      const table = sb.from(SETTING_TABLES[kind]);
      const values = toRow(row);
      if (row.id) {
        must(await table.update(values).eq("id", row.id));
        return;
      }
      const { data } = await sb.auth.getUser();
      const me = must(
        await sb
          .from("profiles")
          .select("org_id")
          .eq("id", data.user?.id ?? ""),
      ) as Row[];
      must(await table.insert({ ...values, org_id: me[0]?.org_id }));
    },
    async closedShifts(stationId, from, to): Promise<ClosedShiftRecord[]> {
      const shifts = must(
        await sb
          .from("shifts")
          .select("*")
          .eq("station_id", stationId)
          .gte("business_date", from)
          .lte("business_date", to)
          .order("starts_at"),
      ) as Row[];
      if (shifts.length === 0) return [];
      const ids = shifts.map((s) => String(s.id));
      const [readings, dips, takings, prices, tanks, nozzles] = await Promise.all([
        sb.from("effective_nozzle_readings").select("*").in("shift_id", ids),
        sb.from("effective_tank_dips").select("*").in("shift_id", ids),
        sb.from("office_shift_takings").select("*").in("shift_id", ids),
        sb.from("shift_prices").select("*").in("shift_id", ids),
        sb.from("tanks").select("id, product_id, capacity_litres").eq("station_id", stationId),
        sb.from("nozzles").select("id, tank_id").eq("station_id", stationId),
      ]).then((results) => results.map((r) => (must(r) ?? []) as Row[]));
      const of = (rows: Row[] | undefined, shiftId: string) =>
        (rows ?? []).filter((r) => String(r.shift_id) === shiftId);
      const tankOf = new Map((nozzles ?? []).map((n) => [String(n.id), String(n.tank_id)]));
      const tankRow = new Map((tanks ?? []).map((k) => [String(k.id), k]));
      const office = (prices ?? []).length > 0;
      return shifts.map((s) => {
        const id = String(s.id);
        const start = new Date(String(s.starts_at));
        const tankRows = of(dips, id);
        return {
          id,
          stationId,
          businessDate: String(s.business_date),
          shift: s.shift as shiftClose.ShiftKind,
          closedAt: new Date(String(s.closed_at)),
          hasMoney: office,
          draft: {
            attendantNames: (s.attendant_names as string[] | null) ?? [],
            readings: of(readings, id).map((r) => ({
              nozzleId: String(r.nozzle_id),
              current: Number(r.current),
              photoPath: str(r.photo_path),
            })),
            dips: tankRows.map((d) => ({ tankId: String(d.tank_id), dip: Number(d.dip) })),
            takings: of(takings, id)
              .filter((t) => t.amount_halalas !== null)
              .map((t) => ({
                methodId: String(t.method_id),
                amountHalalas: Number(t.amount_halalas),
              })),
          },
          context: {
            shiftId: id,
            start,
            end: new Date(String(s.ends_at)),
            alreadyClosed: false,
            nozzles: of(readings, id).map((r) => ({
              id: String(r.nozzle_id),
              tankId: tankOf.get(String(r.nozzle_id)) ?? "",
              previous: Number(r.previous),
            })),
            tanks: tankRows.map((d) => {
              const k = tankRow.get(String(d.tank_id));
              return {
                id: String(d.tank_id),
                productId: String(k?.product_id ?? ""),
                capacityLitres: Number(k?.capacity_litres ?? 0),
                opening: Number(d.opening),
              };
            }),
            receipts: tankRows
              .filter((d) => Number(d.received) > 0)
              .map((d) => ({ tankId: String(d.tank_id), litres: Number(d.received), at: start })),
            prices: of(prices, id).map((p) => ({
              productId: String(p.product_id),
              priceHalalas: Number(p.price_halalas),
              validFrom: start,
            })),
            limits: shiftClose.DEFAULT_SHIFT_LIMITS,
          },
        };
      });
    },
    async correctionRequests(): Promise<CorrectionRequestRow[]> {
      const rows = must(
        await sb
          .from("correction_requests")
          .select("*, shifts(station_id, business_date, shift)")
          .order("requested_at", { ascending: false })
          .limit(200),
      ) as Row[];
      return rows.map((r) => {
        const s = (r.shifts ?? {}) as Row;
        return {
          id: String(r.id),
          shiftId: String(r.shift_id),
          stationId: String(s.station_id),
          businessDate: String(s.business_date),
          shift: s.shift as shiftClose.ShiftKind,
          note: String(r.note),
          requestedAt: new Date(String(r.requested_at)),
          done: r.correction_id !== null,
        };
      });
    },
    async dayLocks(): Promise<DayLockRow[]> {
      const rows = must(await sb.from("day_locks").select("station_id, business_date")) as Row[];
      return rows.map((r) => ({
        stationId: str(r.station_id),
        businessDate: String(r.business_date),
      }));
    },
    async lockDay(lock) {
      const { data } = await sb.auth.getUser();
      const me = must(
        await sb
          .from("profiles")
          .select("org_id")
          .eq("id", data.user?.id ?? ""),
      ) as Row[];
      must(
        await sb.from("day_locks").insert({
          org_id: me[0]?.org_id,
          station_id: lock.stationId,
          business_date: lock.businessDate,
          locked_by: data.user?.id,
        }),
      );
    },
    async notifications(): Promise<Notice[]> {
      const rows = must(
        await sb
          .from("notifications")
          .select("id, kind, ref, created_at, read_at")
          .order("created_at", { ascending: false })
          .limit(100),
      ) as Row[];
      return rows.map((n) => ({
        id: String(n.id),
        kind: String(n.kind),
        ref: str(n.ref),
        createdAt: new Date(String(n.created_at)),
        readAt: n.read_at ? new Date(String(n.read_at)) : null,
      }));
    },
    async markRead(ids) {
      if (ids.length === 0) return;
      must(
        await sb
          .from("notifications")
          .update({ read_at: new Date().toISOString() })
          .in("id", ids)
          .is("read_at", null),
      );
    },
    async goLiveAt(stationId) {
      const rows = must(
        await sb.from("station_go_live").select("at").eq("station_id", stationId),
      ) as Row[];
      return rows[0] ? new Date(String(rows[0].at)) : null;
    },
    async drivers() {
      // Row-level security lets a dispatcher read only their own carrier's drivers.
      const rows = must(
        await sb
          .from("profiles")
          .select("id, code, full_name, phone, active")
          .eq("role", "driver")
          .order("full_name"),
      ) as Row[];
      return rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        fullName: String(r.full_name),
        phone: str(r.phone),
        active: Boolean(r.active),
      }));
    },
  };
}
