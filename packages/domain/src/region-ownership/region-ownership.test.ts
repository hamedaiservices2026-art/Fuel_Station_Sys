import { describe, expect, it } from "vitest";
import { ownerOf, regionsOwnedBy, type RegionOwnerRow } from "./region-ownership";

const at = (iso: string) => new Date(iso);

const assignments: RegionOwnerRow[] = [
  { regionId: "eastern", profileId: "ahmed", fromDate: "2026-01-01", toDate: null, isCover: false },
  { regionId: "central", profileId: "ahmed", fromDate: "2026-01-01", toDate: null, isCover: false },
  { regionId: "western", profileId: "omar", fromDate: "2026-01-01", toDate: null, isCover: false },
  // Omar covers Ahmed's Eastern region for his vacation, 10 to 20 December
  {
    regionId: "eastern",
    profileId: "omar",
    fromDate: "2026-12-10",
    toDate: "2026-12-20",
    isCover: true,
  },
];

describe("ownerOf", () => {
  it("returns the movement supervisor assigned to the region", () => {
    expect(ownerOf("eastern", at("2026-12-01T10:00:00+03:00"), assignments)).toBe("ahmed");
  });
});

describe("ownerOf during Vacation cover", () => {
  it("gives the region to the covering supervisor for the cover dates, both ends included", () => {
    expect(ownerOf("eastern", at("2026-12-10T00:30:00+03:00"), assignments)).toBe("omar");
    expect(ownerOf("eastern", at("2026-12-20T23:30:00+03:00"), assignments)).toBe("omar");
  });

  it("returns the region to its assigned owner after the cover ends", () => {
    expect(ownerOf("eastern", at("2026-12-21T00:30:00+03:00"), assignments)).toBe("ahmed");
  });

  it("uses the Riyadh date, not the UTC date", () => {
    // 21:30 UTC on 9 Dec is 00:30 on 10 Dec in Riyadh: cover has started
    expect(ownerOf("eastern", at("2026-12-09T21:30:00Z"), assignments)).toBe("omar");
  });

  it("leaves regions the cover does not name with their owner", () => {
    expect(ownerOf("central", at("2026-12-15T10:00:00+03:00"), assignments)).toBe("ahmed");
  });
});

describe("ownerOf with no owner", () => {
  it("returns null for a region nobody owns", () => {
    expect(ownerOf("northern", at("2026-12-15T10:00:00+03:00"), assignments)).toBeNull();
  });

  it("returns null when the assignment has ended", () => {
    const ended: RegionOwnerRow[] = [
      {
        regionId: "southern",
        profileId: "sara",
        fromDate: "2026-01-01",
        toDate: "2026-06-30",
        isCover: false,
      },
    ];
    expect(ownerOf("southern", at("2026-07-01T10:00:00+03:00"), ended)).toBeNull();
  });

  it("hands over to a new assignment that starts after the old one", () => {
    const handover: RegionOwnerRow[] = [
      {
        regionId: "southern",
        profileId: "sara",
        fromDate: "2026-01-01",
        toDate: null,
        isCover: false,
      },
      {
        regionId: "southern",
        profileId: "omar",
        fromDate: "2026-09-01",
        toDate: null,
        isCover: false,
      },
    ];
    expect(ownerOf("southern", at("2026-08-31T10:00:00+03:00"), handover)).toBe("sara");
    expect(ownerOf("southern", at("2026-09-01T10:00:00+03:00"), handover)).toBe("omar");
  });
});

describe("regionsOwnedBy", () => {
  it("lists a supervisor's regions, adding those they cover and dropping those covered for them", () => {
    const during = at("2026-12-15T10:00:00+03:00");
    expect(regionsOwnedBy("ahmed", during, assignments)).toEqual(["central"]);
    expect(regionsOwnedBy("omar", during, assignments)).toEqual(["eastern", "western"]);
  });
});
