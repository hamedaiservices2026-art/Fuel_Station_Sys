import { describe, expect, it } from "vitest";
import type { Outcome } from "@okten/gateway";
import {
  createOutbox,
  MemoryOutboxStore,
  OfflineError,
  type Envelope,
  type Transport,
} from "./outbox";

let n = 0;
const envelope = (type: string, payload: object = {}): Envelope => ({
  commandId: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  type,
  payload,
  issuedAt: "2026-12-10T08:00:00.000Z",
});

/** A gateway stand-in: answers by command type, or fails as a lost signal while `online` is false. */
function fakeTransport(answers: Record<string, Outcome["status"] | { code: string }> = {}) {
  const sent: string[] = [];
  const uploaded: string[] = [];
  const net = { online: true };
  const transport: Transport = {
    async send(env) {
      if (!net.online) throw new OfflineError();
      sent.push(env.type);
      const answer = answers[env.type] ?? "accepted";
      return answer === "accepted"
        ? { status: "accepted", commandId: env.commandId }
        : {
            status: "refused",
            commandId: env.commandId,
            code: typeof answer === "object" ? answer.code : "refused",
            message: "no",
          };
    },
    async upload(path) {
      if (!net.online) throw new OfflineError();
      uploaded.push(path);
    },
  };
  return { transport, sent, uploaded, net };
}

const owner = "p-st001";

describe("outbox", () => {
  it("sends at once when there is a signal and keeps nothing", async () => {
    const { transport, sent } = fakeTransport();
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    const outcome = await outbox.submit({ envelope: envelope("CloseShift"), scope: "shift-1" });
    expect(outcome.status).toBe("accepted");
    expect(sent).toEqual(["CloseShift"]);
    expect(await outbox.items()).toEqual([]);
  });

  it("keeps a command made offline and sends it when the signal comes back", async () => {
    const { transport, sent, net } = fakeTransport();
    const store = new MemoryOutboxStore();
    const outbox = createOutbox(store, transport, () => owner);
    net.online = false;
    expect(await outbox.submit({ envelope: envelope("SaveShiftDraft"), scope: "shift-1" })).toEqual(
      {
        status: "queued",
      },
    );
    expect(await outbox.items()).toHaveLength(1);
    net.online = true;
    await outbox.flush();
    expect(sent).toEqual(["SaveShiftDraft"]);
    expect(await outbox.items()).toEqual([]);
  });

  it("sends in the order the person worked, across a restart of the app", async () => {
    const { transport, sent, net } = fakeTransport();
    const store = new MemoryOutboxStore();
    net.online = false;
    const first = createOutbox(store, transport, () => owner);
    await first.submit({ envelope: envelope("RecordLoaded"), scope: "r1" });
    await first.submit({ envelope: envelope("CheckQr"), scope: "r1" });
    await first.submit({ envelope: envelope("SaveShiftDraft"), scope: "shift-1" });
    net.online = true;
    const restarted = createOutbox(store, transport, () => owner);
    await restarted.flush();
    expect(sent).toEqual(["RecordLoaded", "CheckQr", "SaveShiftDraft"]);
  });

  it("queues behind waiting items even when online, so order holds", async () => {
    const { transport, sent, net } = fakeTransport();
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    net.online = false;
    await outbox.submit({ envelope: envelope("RecordLoaded"), scope: "r1" });
    net.online = true;
    const outcome = await outbox.submit({ envelope: envelope("CheckQr"), scope: "r1" });
    expect(outcome.status).toBe("accepted");
    expect(sent).toEqual(["RecordLoaded", "CheckQr"]);
  });

  it("keeps a refusal to show, holds back later steps of the same scope, and lets others go", async () => {
    const { transport, sent, net } = fakeTransport({ CloseShift: { code: "already_closed" } });
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    net.online = false;
    await outbox.submit({ envelope: envelope("CloseShift"), scope: "shift-1" });
    await outbox.submit({ envelope: envelope("RequestCorrection"), scope: "shift-1" });
    await outbox.submit({ envelope: envelope("ConfirmReceipt"), scope: "r9" });
    net.online = true;
    await outbox.flush();
    expect(sent).toEqual(["CloseShift", "ConfirmReceipt"]);
    const items = await outbox.items();
    expect(items.map((i) => [i.envelope.type, i.refusal?.code ?? null])).toEqual([
      ["CloseShift", "already_closed"],
      ["RequestCorrection", null],
    ]);
    await outbox.dismiss(items[0]?.envelope.commandId ?? "");
    await outbox.flush();
    expect(sent).toEqual(["CloseShift", "ConfirmReceipt", "RequestCorrection"]);
  });

  it("uploads a command's photos before the command, and retries both after a lost signal", async () => {
    const { transport, sent, uploaded, net } = fakeTransport();
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    net.online = false;
    await outbox.submit({
      envelope: envelope("RecordDelivered", { deliveryNotePath: "delivery-notes/a.jpg" }),
      scope: "r1",
      photos: [{ path: "delivery-notes/a.jpg", file: new Blob(["jpg"]) }],
    });
    net.online = true;
    await outbox.flush();
    expect(uploaded).toEqual(["delivery-notes/a.jpg"]);
    expect(sent).toEqual(["RecordDelivered"]);
  });

  it("does not keep a refusal the person saw on the form, and does not hold later steps by it", async () => {
    const { transport, sent } = fakeTransport({ RaiseRequests: { code: "over_capacity" } });
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    expect(
      await outbox.submit({ envelope: envelope("RaiseRequests"), scope: "station:s1" }),
    ).toMatchObject({ status: "refused", code: "over_capacity" });
    expect(await outbox.items()).toEqual([]);
    expect(
      await outbox.submit({ envelope: envelope("ConfirmReceipt"), scope: "station:s1" }),
    ).toMatchObject({ status: "accepted" });
    expect(sent).toEqual(["RaiseRequests", "ConfirmReceipt"]);
  });

  it("sends only the signed-in person's items, and a Job link's items with their link", async () => {
    const { transport, sent, net } = fakeTransport();
    const store = new MemoryOutboxStore();
    let who = "p-st001";
    const outbox = createOutbox(store, transport, () => who);
    net.online = false;
    await outbox.submit({ envelope: envelope("CloseShift"), scope: "shift-1" });
    await outbox.submit({ envelope: envelope("RecordLoaded"), scope: "r1", jobLink: "tok" });
    who = "p-st002";
    net.online = true;
    await outbox.flush();
    expect(sent).toEqual(["RecordLoaded"]);
    expect((await outbox.items()).map((i) => i.owner)).toEqual(["p-st001"]);
  });

  it("stops without marking anything refused when the session has expired", async () => {
    const { transport, sent } = fakeTransport({ SaveShiftDraft: { code: "unauthenticated" } });
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    expect(
      await outbox.submit({ envelope: envelope("SaveShiftDraft"), scope: "shift-1" }),
    ).toMatchObject({ status: "queued" });
    expect(sent).toEqual(["SaveShiftDraft"]);
    expect((await outbox.items())[0]?.refusal).toBeUndefined();
  });

  it("tells listeners when the waiting list changes", async () => {
    const { transport, net } = fakeTransport();
    const outbox = createOutbox(new MemoryOutboxStore(), transport, () => owner);
    let calls = 0;
    outbox.subscribe(() => calls++);
    net.online = false;
    await outbox.submit({ envelope: envelope("SaveShiftDraft"), scope: "s" });
    net.online = true;
    await outbox.flush();
    expect(calls).toBeGreaterThanOrEqual(2);
  });
});
