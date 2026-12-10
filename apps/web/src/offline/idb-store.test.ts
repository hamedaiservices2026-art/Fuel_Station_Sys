import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { IdbOutboxStore } from "./idb-store";

describe("IdbOutboxStore", () => {
  it("keeps items with their photos across a new connection, and deletes them", async () => {
    const item = {
      envelope: { commandId: "c1", type: "RecordDelivered", payload: {}, issuedAt: "x" },
      owner: "p1",
      scope: "r1",
      photos: [{ path: "delivery-notes/a.jpg", file: new Blob(["jpg"]) }],
      seq: 1,
    };
    await new IdbOutboxStore("t1").put(item);
    const again = new IdbOutboxStore("t1");
    const [kept] = await again.list();
    expect(kept).toMatchObject({ owner: "p1", scope: "r1", seq: 1 });
    expect(kept?.photos[0]?.path).toBe("delivery-notes/a.jpg");
    await again.remove("c1");
    expect(await again.list()).toEqual([]);
  });
});
