import { ledger, shiftClose } from "@okten/domain";
import {
  createGateway,
  hashToken,
  MemoryStore,
  type ActorResolver,
  type Audience,
  type Credentials,
  type JobLinkStore,
  type Outcome,
  type ResolvedActor,
  type ShiftSetup,
  type ShiftStore,
  type ShiftWrite,
} from "@okten/gateway";
import { emailOf, type NewProfile, type UserStore } from "@okten/gateway";
import { OfflineError, type Envelope } from "../../offline/outbox";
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
  SettingsData,
} from "../types";
import {
  catalog as seedCatalog,
  DEMO_PASSWORD,
  driverPhones,
  openingDip,
  openingReading,
  prices as seedPrices,
  profiles as seedProfiles,
  regionOwners as seedRegionOwners,
  regionRows,
} from "./seed";

const ORG = "00000000-0000-0000-0000-000000000001";
/** A carrier job is open, and its Job link works, until delivery or the job ends. */
const OPEN_JOB = new Set(["assigned", "accepted", "in_transit"]);

type ClosedShift = Pick<
  ShiftWrite,
  "stationId" | "businessDate" | "shift" | "context" | "closed" | "draft"
> & { closedAt: Date };

/**
 * The demo backend: the real Command gateway and domain code, run in the browser over in-memory
 * data seeded like supabase/seed.sql. Nothing is saved; a reload starts again. Stations went live
 * at the start of the shift before the current one, so there is a shift ready to close.
 */
export function createDemoBackend(clock: { now(): Date } = { now: () => new Date() }): Backend {
  const lockedDays = new Set<string>();
  const CALENDAR: ledger.DayCalendar = { morningStart: "06:00", lockedDays };
  // Settings, editable in the demo: every list the app reads is rebuilt from these after a save.
  const settings: SettingsData = {
    regions: structuredClone(regionRows),
    terminals: seedCatalog.terminals.map((t) => ({ ...t, active: true })),
    stations: seedCatalog.stations.map((s) => ({
      code: s.code,
      nameAr: s.nameAr,
      nameEn: s.nameEn,
      id: s.id,
      regionId: s.regionId,
      terminalId: s.terminalId,
      qrCode: s.qrCode,
      city: null,
      morningStart: s.morningStart,
      nightStart: s.nightStart,
      active: true,
    })),
    products: structuredClone(seedCatalog.products),
    prices: seedPrices.map((p) => ({
      id: crypto.randomUUID(),
      productId: p.productId,
      priceHalalas: p.priceHalalas,
      validFrom: p.validFrom.toISOString(),
    })),
    tanks: seedCatalog.tanks.map((t) => ({ ...t, active: true })),
    nozzles: seedCatalog.nozzles.map((n) => ({ ...n, serialNo: null, active: true })),
    carriers: seedCatalog.carriers.map((c) => ({ ...c, phone: null, active: true })),
    paymentMethods: seedCatalog.paymentMethods.map((m, i) => ({ ...m, sort: i, active: true })),
    regionOwners: seedRegionOwners.map((o) => ({ ...o, id: crypto.randomUUID() })),
    users: seedProfiles.map((p) => ({ ...p, phone: driverPhones[p.code] ?? null, active: true })),
  };
  const catalog: Catalog = structuredClone(seedCatalog);
  const prices: typeof seedPrices = [];
  const profiles: (Profile & { canChangeDeliveryStation: boolean })[] = [];
  const regionOwners: typeof seedRegionOwners = [];
  const stationFacts: ConstructorParameters<typeof MemoryStore>[0]["stations"] = [];
  const driverFacts: NonNullable<ConstructorParameters<typeof MemoryStore>[0]["drivers"]> = [];
  const passwords = new Map<string, string>();
  const omit = <T extends object, K extends keyof T>(row: T, ...keys: K[]): Omit<T, K> => {
    const drop = new Set<PropertyKey>(keys);
    return Object.fromEntries(Object.entries(row).filter(([k]) => !drop.has(k))) as Omit<T, K>;
  };
  const refill = <T>(list: T[], rows: T[]) => list.splice(0, list.length, ...rows);
  const rebuild = () => {
    const active = <T extends { active: boolean }>(rows: T[]) => rows.filter((r) => r.active);
    refill(
      catalog.stations,
      active(settings.stations).map((r) => omit(r, "city", "active")),
    );
    refill(
      catalog.products,
      settings.products.map((p) => ({ ...p })),
    );
    refill(
      catalog.terminals,
      settings.terminals.map((r) => omit(r, "active")),
    );
    refill(
      catalog.carriers,
      active(settings.carriers).map((r) => omit(r, "phone", "active")),
    );
    refill(
      catalog.tanks,
      active(settings.tanks).map((r) => omit(r, "active")),
    );
    refill(
      catalog.nozzles,
      active(settings.nozzles).map((r) => omit(r, "serialNo", "active")),
    );
    refill(
      catalog.paymentMethods,
      active(settings.paymentMethods)
        .sort((a, b) => a.sort - b.sort)
        .map((r) => omit(r, "sort", "active")),
    );
    refill(
      prices,
      settings.prices.map((p) => ({ ...p, validFrom: new Date(p.validFrom) })),
    );
    refill(
      profiles,
      active(settings.users).map((r) => omit(r, "phone", "active")),
    );
    refill(
      driverFacts,
      settings.users
        .filter((u) => u.role === "driver" && u.carrierId)
        .map((u) => ({
          id: u.id,
          carrierId: u.carrierId as string,
          fullName: u.fullName,
          mobile: u.phone ?? "",
          active: u.active,
        })),
    );
    refill(
      regionOwners,
      settings.regionOwners.map((r) => omit(r, "id")),
    );
    refill(
      stationFacts,
      catalog.stations.map((s) => ({
        id: s.id,
        regionId: s.regionId,
        qrCode: s.qrCode,
        terminalId: s.terminalId,
        tanks: catalog.tanks
          .filter((t) => t.stationId === s.id)
          .map((t) => ({ id: t.id, productId: t.productId, capacityLitres: t.capacityLitres })),
      })),
    );
  };
  rebuild();

  const store = new MemoryStore({
    stations: stationFacts,
    regionOwners,
    calendar: CALENDAR,
    drivers: driverFacts,
  });
  const times = { morningStart: "06:00", nightStart: "18:00" };
  const current = shiftClose.shiftAt(clock.now(), times);
  const first = shiftClose.previousShift(current.businessDate, current.shift);
  const goLiveAt = shiftClose.shiftHours(first.businessDate, first.shift, times).start;

  const closedShifts: ClosedShift[] = [];
  const correctionRequests: CorrectionRequestRow[] = [];
  const dayLocks: DayLockRow[] = [];
  const countedReceipts = new Set<string>();
  const drafts = new Map<string, shiftClose.ShiftDraft>();
  const shiftMovements: ShiftWrite["movements"] = [];
  const links = new Map<string, { requestId: string; revoked: boolean }>();
  let signedIn: Profile | null = null;
  const key = (stationId: string, date: string, shift: string) => `${stationId}|${date}|${shift}`;

  const lastClosed = (stationId: string, before: Date) =>
    closedShifts
      .filter((s) => s.stationId === stationId && s.context.end <= before)
      .sort((a, b) => b.context.end.getTime() - a.context.end.getTime())[0];

  const shifts: ShiftStore = {
    async loadShiftSetup(
      _org,
      stationId,
      businessDate,
      shift,
      shiftId,
    ): Promise<ShiftSetup | null> {
      if (!catalog.stations.some((s) => s.id === stationId)) return null;
      const { start, end } = shiftClose.shiftHours(businessDate, shift, times);
      const before = lastClosed(stationId, new Date(start.getTime() + 1));
      const tanks = catalog.tanks.filter((t) => t.stationId === stationId);
      // Receipts no closed shift counted, up to this shift's end (late ones move into it).
      const receipts = [...store.requests.values()].flatMap(({ request }) =>
        request.deliveryStationId === stationId &&
        request.receipt &&
        !countedReceipts.has(request.id) &&
        request.receipt.dipAfterAt >= goLiveAt &&
        request.receipt.dipAfterAt < end
          ? request.receipt.tanks.map((t) => ({
              tankId: t.tankId,
              litres: t.receivedLitres,
              at: new Date(
                Math.max(start.getTime(), (request.receipt?.dipAfterAt as Date).getTime()),
              ),
            }))
          : [],
      );
      const prev = shiftClose.previousShift(businessDate, shift);
      const prevStart = shiftClose.shiftHours(prev.businessDate, prev.shift, times).start;
      const isClosed = (date: string, kind: string) =>
        closedShifts.some(
          (s) => s.stationId === stationId && s.businessDate === date && s.shift === kind,
        );
      return {
        context: {
          shiftId,
          start,
          end,
          alreadyClosed: isClosed(businessDate, shift),
          nozzles: catalog.nozzles
            .filter((n) => n.stationId === stationId)
            .map((n) => ({
              id: n.id,
              tankId: n.tankId,
              previous:
                before?.closed.nozzles.find((x) => x.nozzleId === n.id)?.current ??
                openingReading(n),
            })),
          tanks: tanks.map((t) => ({
            id: t.id,
            productId: t.productId,
            capacityLitres: t.capacityLitres,
            opening: before?.closed.tanks.find((x) => x.tankId === t.id)?.dip ?? openingDip(t),
          })),
          receipts,
          prices,
          limits: shiftClose.DEFAULT_SHIFT_LIMITS,
        },
        goLiveAt,
        nozzlesWithoutOpening: [],
        previousShiftOpen: prevStart >= goLiveAt && !isClosed(prev.businessDate, prev.shift),
        regionId: catalog.stations.find((s) => s.id === stationId)?.regionId ?? "",
        calendar: CALENDAR,
      };
    },
    async commitShift(write) {
      closedShifts.push({ ...structuredClone(write), closedAt: clock.now() });
      for (const { request } of store.requests.values()) {
        const at = request.receipt?.dipAfterAt;
        if (request.deliveryStationId === write.stationId && at && at < write.context.end)
          countedReceipts.add(request.id);
      }
      shiftMovements.push(...write.movements);
      drafts.delete(key(write.stationId, write.businessDate, write.shift));
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
    async findClosedShiftId(_org, stationId, businessDate, shift) {
      return (
        closedShifts.find(
          (s) => s.stationId === stationId && s.businessDate === businessDate && s.shift === shift,
        )?.context.shiftId ?? null
      );
    },
    async saveDraft(write) {
      drafts.set(key(write.stationId, write.businessDate, write.shift), write.draft);
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
    // Every demo station is live already, so go-live is not part of the demo.
    async loadGoLiveSetup() {
      return null;
    },
    async commitGoLive() {
      return "conflict";
    },
    async loadClosedShift(_org, shiftId) {
      const s = closedShifts.find((x) => x.context.shiftId === shiftId);
      return s
        ? {
            inputs: structuredClone({
              draft: s.draft,
              context: { ...s.context, alreadyClosed: true },
            }),
            stationId: s.stationId,
            businessDate: s.businessDate,
            shift: s.shift,
            calendar: CALENDAR,
          }
        : null;
    },
    async commitCorrection(write) {
      const s = closedShifts.find((x) => x.context.shiftId === write.values[0]?.shiftId);
      if (!s) return "conflict";
      for (const v of write.values) {
        if (v.kind === "current") {
          const r = s.draft.readings.find((x) => x.nozzleId === v.refId);
          if (r) r.current = v.value;
        } else if (v.kind === "previous") {
          const n = s.context.nozzles.find((x) => x.id === v.refId);
          if (n) n.previous = v.value;
        } else if (v.kind === "dip") {
          const d = s.draft.dips.find((x) => x.tankId === v.refId);
          if (d) d.dip = v.value;
        } else if (v.kind === "opening") {
          const k = s.context.tanks.find((x) => x.id === v.refId);
          if (k) k.opening = v.value;
        } else {
          const t = s.draft.takings.find((x) => x.methodId === v.refId);
          if (t) t.amountHalalas = v.value;
          else s.draft.takings.push({ methodId: v.refId, amountHalalas: v.value });
        }
      }
      shiftMovements.push(...write.movements);
      if (write.correctionRequestId) {
        const request = correctionRequests.find((r) => r.id === write.correctionRequestId);
        if (request) request.done = true;
      }
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
    async commitCorrectionRequest(write) {
      const s = closedShifts.find((x) => x.context.shiftId === write.shiftId);
      if (s)
        correctionRequests.push({
          id: write.correctionRequestId,
          shiftId: write.shiftId,
          stationId: s.stationId,
          businessDate: s.businessDate,
          shift: s.shift,
          note: write.note,
          requestedAt: clock.now(),
          done: false,
        });
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
  };

  const jobLinks: JobLinkStore = {
    async openJobOf(_org, requestId) {
      const request = store.requests.get(requestId)?.request;
      if (!request?.job || !OPEN_JOB.has(request.status)) return null;
      return { carrierJobId: requestId, carrierId: request.job.carrierId, status: request.status };
    },
    async commitJobLink(write) {
      for (const link of links.values())
        if (link.requestId === write.carrierJobId) link.revoked = true;
      links.set(write.tokenHash, { requestId: write.carrierJobId, revoked: false });
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
  };

  const linkedRequest = async (token: string) => {
    const link = links.get(await hashToken(token));
    const request = link && !link.revoked ? store.requests.get(link.requestId)?.request : null;
    return request && OPEN_JOB.has(request.status) ? request : null;
  };

  const actors: ActorResolver = {
    async resolve(credentials: Credentials): Promise<ResolvedActor | null> {
      if (credentials.kind === "job_link") {
        const request = await linkedRequest(credentials.token);
        return request
          ? {
              orgId: ORG,
              profileId: null,
              actor: { kind: "driver", via: "link", requestId: request.id },
            }
          : null;
      }
      const p = profiles.find((x) => x.id === credentials.userId);
      if (!p) return null;
      const base = { orgId: ORG, profileId: p.id };
      switch (p.role) {
        case "management":
          return { ...base, actor: { kind: "management", profileId: p.id } };
        case "movement_supervisor":
          return {
            ...base,
            actor: {
              kind: "movement_supervisor",
              profileId: p.id,
              canChangeDeliveryStation: p.canChangeDeliveryStation,
            },
          };
        case "station_supervisor":
          return {
            ...base,
            actor: { kind: "station_supervisor", profileId: p.id, stationId: p.stationId ?? "" },
          };
        case "dispatcher":
          return {
            ...base,
            actor: { kind: "dispatcher", profileId: p.id, carrierId: p.carrierId ?? "" },
          };
        case "driver":
          return {
            ...base,
            actor: {
              kind: "driver",
              via: "account",
              profileId: p.id,
              carrierId: p.carrierId ?? "",
            },
          };
      }
    },
  };

  // Accounts: the same CreateUser and ResetPassword commands, over the demo's user list.
  const users: UserStore = {
    async codeTaken(_org, code) {
      return settings.users.some((u) => u.code.toUpperCase() === code.toUpperCase());
    },
    async stationExists(_org, id) {
      return settings.stations.some((s) => s.id === id);
    },
    async carrierExists(_org, id) {
      return settings.carriers.some((c) => c.id === id);
    },
    async profileExists(_org, id) {
      return settings.users.some((u) => u.id === id);
    },
    async createAccount(email, password) {
      if (settings.users.some((u) => emailOf(u.code) === email)) return null;
      const id = crypto.randomUUID();
      passwords.set(id, password);
      return id;
    },
    async deleteAccount(id) {
      passwords.delete(id);
    },
    async setPassword(id, password) {
      passwords.set(id, password);
    },
    async commitProfile(write) {
      const p: NewProfile = write.profile;
      settings.users.push({ ...p, active: true, canChangeDeliveryStation: false });
      rebuild();
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
    async logCommand(write) {
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
    async driverOf(_org, id) {
      const u = settings.users.find((x) => x.id === id && x.role === "driver");
      return u?.carrierId ? { carrierId: u.carrierId, active: u.active } : null;
    },
    async hasOpenJob(_org, id) {
      return [...store.requests.values()].some(
        ({ request }) => request.job?.driverId === id && OPEN_JOB.has(request.status),
      );
    },
    async retire(write) {
      const u = settings.users.find((x) => x.id === write.profileId);
      if (u) u.active = false;
      rebuild();
      store.outcomes.set(write.commandId, write.outcome);
      return "committed";
    },
  };

  const handle = createGateway({ store, shifts, jobLinks, users, actors, clock });

  const notices: ({ id: string; createdAt: Date; readBy: Set<string> } | undefined)[] = [];
  /** Who a notification reaches, as the Postgres store resolves an audience. */
  const reaches = (audience: Audience, me: Profile): boolean => {
    switch (audience.kind) {
      case "station":
        return me.role === "station_supervisor" && me.stationId === audience.stationId;
      case "carrier":
        return me.role === "dispatcher" && me.carrierId === audience.carrierId;
      case "profile":
        return me.id === audience.profileId;
      case "management":
        return me.role === "management";
      case "region_owner": {
        const regionId = catalog.stations.find((s) => s.id === audience.stationId)?.regionId;
        const today = clock.now().toISOString().slice(0, 10);
        return regionOwners.some(
          (o) =>
            o.regionId === regionId &&
            o.profileId === me.id &&
            o.fromDate <= today &&
            (o.toDate === null || o.toDate >= today),
        );
      }
    }
  };

  /** The demo's pretend signal, switched off to try the offline mode. */
  const demoNetwork = { online: true };
  async function submit(envelope: Envelope, jobLink?: string): Promise<Outcome> {
    if (!demoNetwork.online) throw new OfflineError();
    const credentials: Credentials | null = jobLink
      ? { kind: "job_link", token: jobLink }
      : signedIn
        ? { kind: "session", userId: signedIn.id }
        : null;
    if (!credentials)
      return {
        status: "refused",
        commandId: envelope.commandId,
        code: "unauthenticated",
        message: "Sign in",
      };
    return handle({ ...envelope, deviceId: "demo" }, credentials);
  }

  const rows = (): RequestRow[] =>
    [...store.requests.values()].map(({ request }, i) => ({ ...request, no: 1001 + i })).reverse();

  /** What row-level security would show the signed-in user. */
  const visible = (r: RequestRow, me: Profile) => {
    switch (me.role) {
      case "management":
        return true;
      case "station_supervisor":
        return r.deliveryStationId === me.stationId || r.stationId === me.stationId;
      case "dispatcher":
        return r.job?.carrierId === me.carrierId;
      case "driver":
        return r.job?.driverId === me.id;
      case "movement_supervisor":
        // Build note default 11: movement supervisors read every request; Take checks the region.
        return true;
    }
  };

  return {
    mode: "demo",
    async signIn(code, password) {
      const p = profiles.find((x) => x.code.toLowerCase() === code.trim().toLowerCase());
      signedIn = p && password === (passwords.get(p.id) ?? DEMO_PASSWORD) ? p : null;
      return signedIn;
    },
    async signOut() {
      signedIn = null;
    },
    async me() {
      return signedIn;
    },
    async catalog() {
      return catalog;
    },
    async requests() {
      const me = signedIn;
      return me ? rows().filter((r) => visible(r, me)) : [];
    },
    async stock(stationId) {
      const moved = [...store.movements, ...shiftMovements];
      return catalog.tanks
        .filter((t) => t.stationId === stationId)
        .map((t) => ({
          tankId: t.id,
          litres:
            openingDip(t) +
            moved.filter((m) => m.tankId === t.id).reduce((sum, m) => sum + m.litres, 0),
        }));
    },
    async openShift(stationId): Promise<OpenShift> {
      const last = lastClosed(stationId, new Date(8.64e15));
      const next = last
        ? shiftClose.nextShift(last.businessDate, last.shift)
        : shiftClose.shiftAt(goLiveAt, times);
      const setup = await shifts.loadShiftSetup(
        ORG,
        stationId,
        next.businessDate,
        next.shift,
        crypto.randomUUID(),
      );
      if (!setup) throw new Error("Unknown station");
      return {
        ...next,
        context: setup.context,
        draft: drafts.get(key(stationId, next.businessDate, next.shift)) ?? null,
      };
    },
    async jobForLink(token): Promise<JobView | null> {
      const r = await linkedRequest(token);
      if (!r) return null;
      const station = catalog.stations.find((s) => s.id === r.deliveryStationId);
      return {
        requestId: r.id,
        no: rows().find((x) => x.id === r.id)?.no ?? 0,
        status: r.status,
        productCode: catalog.products.find((p) => p.id === r.productId)?.code ?? "",
        requestedLitres: r.requestedLitres,
        station: station
          ? { code: station.code, nameAr: station.nameAr, nameEn: station.nameEn }
          : null,
        customerName: r.customerName,
        bookingNo: r.booking?.bookingNo ?? null,
        bookedLitres: r.booking?.bookedLitres ?? null,
        driverName: r.job?.driverName ?? null,
        plate: r.job?.plate ?? null,
        loadedLitres: r.job?.loadedLitres ?? null,
        deliveredLitres: r.job?.deliveredLitres ?? null,
        qr: r.job?.qr ?? null,
      };
    },
    async uploadPhoto(folder, file) {
      return `demo/${folder}/${crypto.randomUUID()}-${file.name}`;
    },
    async settings() {
      return structuredClone(settings);
    },
    async saveSetting(kind, row) {
      const list = (
        kind === "user" ? settings.users : settings[`${kind}s` as keyof SettingsData]
      ) as {
        id: string;
      }[];
      if (row.id) {
        const at = list.findIndex((r) => r.id === row.id);
        if (at < 0) throw new Error("Not found");
        list[at] = { ...list[at], ...structuredClone(row) } as { id: string };
      } else {
        list.push({ ...structuredClone(row), id: crypto.randomUUID() });
      }
      rebuild();
    },
    async closedShifts(stationId, from, to): Promise<ClosedShiftRecord[]> {
      const office = signedIn?.role !== "station_supervisor";
      return closedShifts
        .filter((s) => s.stationId === stationId && s.businessDate >= from && s.businessDate <= to)
        .sort((a, b) => a.context.start.getTime() - b.context.start.getTime())
        .map((s) => {
          const copy = structuredClone(s);
          return {
            id: copy.context.shiftId,
            stationId: copy.stationId,
            businessDate: copy.businessDate,
            shift: copy.shift,
            closedAt: copy.closedAt,
            hasMoney: office,
            draft: office ? copy.draft : { ...copy.draft, takings: [] },
            context: {
              ...copy.context,
              alreadyClosed: false,
              prices: office ? copy.context.prices : [],
            },
          };
        });
    },
    async correctionRequests() {
      const me = signedIn;
      return correctionRequests
        .filter((r) => me?.role !== "station_supervisor" || r.stationId === me.stationId)
        .map((r) => ({ ...r }))
        .reverse();
    },
    async dayLocks() {
      return dayLocks.map((l) => ({ ...l }));
    },
    async lockDay(lock) {
      if (signedIn?.role !== "management") throw new Error("Only Management locks days");
      dayLocks.push({ ...lock });
      if (lock.stationId === null) lockedDays.add(lock.businessDate);
    },
    async notifications(): Promise<Notice[]> {
      const me = signedIn;
      if (!me) return [];
      // The demo keeps the gateway's notification intents; each is stamped when first seen.
      store.notifications.forEach((n, i) => {
        if (!notices[i])
          notices[i] = { id: crypto.randomUUID(), createdAt: clock.now(), readBy: new Set() };
      });
      return store.notifications
        .map((n, i) => ({ n, meta: notices[i] as NonNullable<(typeof notices)[number]> }))
        .filter(({ n }) => reaches(n.audience, me))
        .map(({ n, meta }) => ({
          id: meta.id,
          kind: n.kind,
          ref: n.ref,
          createdAt: meta.createdAt,
          readAt: meta.readBy.has(me.id) ? meta.createdAt : null,
        }))
        .reverse();
    },
    async markRead(ids) {
      const me = signedIn;
      if (!me) return;
      for (const meta of notices) if (meta && ids.includes(meta.id)) meta.readBy.add(me.id);
    },
    async goLiveAt(stationId) {
      // Every demo station is live; go-live itself is shown on a real project only.
      return catalog.stations.some((s) => s.id === stationId) ? goLiveAt : null;
    },
    async drivers() {
      const me = signedIn;
      return settings.users
        .filter(
          (u) => u.role === "driver" && me?.role === "dispatcher" && u.carrierId === me.carrierId,
        )
        .map((u) => ({
          id: u.id,
          code: u.code,
          fullName: u.fullName,
          phone: u.phone,
          active: u.active,
        }));
    },
    demoNetwork,
    currentProfileId: () => signedIn?.id ?? null,
    async putPhoto() {
      if (!demoNetwork.online) throw new OfflineError();
    },
    submit,
    send(type, payload, jobLink): Promise<Outcome> {
      return submit(
        { commandId: crypto.randomUUID(), type, payload, issuedAt: clock.now().toISOString() },
        jobLink,
      );
    },
  };
}
