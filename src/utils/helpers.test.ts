import { describe, it, expect } from "vitest";
import {CheckExpiration, GetDateRangePreset, GetOutputLocation, SanitizeUrl, ShiftDateRangePreset, SortStreams, SortTable, WithOutputLocation, slugify} from "@/utils/helpers";

describe("SortTable", () => {
  const asc = {columnAccessor: "name", direction: "asc"};
  const desc = {columnAccessor: "name", direction: "desc"};

  it("sorts strings ascending", () => {
    const sorter = SortTable({sortStatus: asc});
    expect(sorter({name: "banana"}, {name: "apple"})).toBeGreaterThan(0);
    expect(sorter({name: "apple"}, {name: "banana"})).toBeLessThan(0);
  });

  it("sorts strings descending", () => {
    const sorter = SortTable({sortStatus: desc});
    expect(sorter({name: "apple"}, {name: "banana"})).toBeGreaterThan(0);
  });

  it("returns 0 for equal values", () => {
    const sorter = SortTable({sortStatus: asc});
    expect(sorter({name: "apple"}, {name: "apple"})).toBe(0);
  });

  it("trims and lowercases strings before comparing", () => {
    const sorter = SortTable({sortStatus: asc});
    expect(sorter({name: "  Apple  "}, {name: "apple"})).toBe(0);
  });

  it("sorts numbers", () => {
    const sorter = SortTable({sortStatus: {columnAccessor: "count", direction: "asc"}});
    expect(sorter({count: 1}, {count: 2})).toBeLessThan(0);
    expect(sorter({count: 2}, {count: 1})).toBeGreaterThan(0);
    expect(sorter({count: 5}, {count: 5})).toBe(0);
  });

  it("treats NaN as 0 when sorting numbers", () => {
    const sorter = SortTable({sortStatus: {columnAccessor: "count", direction: "asc"}});
    expect(sorter({count: NaN}, {count: 0})).toBe(0);
  });

  it("falls back to empty string for null/undefined values", () => {
    const sorter = SortTable({sortStatus: asc});
    expect(sorter({name: null}, {name: "apple"})).toBeLessThan(0);
    expect(sorter({name: undefined}, {name: "apple"})).toBeLessThan(0);
  });

  it("uses AdditionalCondition when it returns a defined value", () => {
    const sorter = SortTable({
      sortStatus: asc,
      AdditionalCondition: (a, b) => b.priority - a.priority
    });
    expect(sorter({name: "apple", priority: 2}, {name: "banana", priority: 1})).toBeLessThan(0);
  });

  it("falls through AdditionalCondition when it returns undefined", () => {
    const sorter = SortTable({
      sortStatus: asc,
      AdditionalCondition: () => undefined
    });
    expect(sorter({name: "banana"}, {name: "apple"})).toBeGreaterThan(0);
  });
});

describe("SortStreams", () => {
  const ids = (rows: Record<string, any>[]) => rows.map(r => r.objectId);

  it("breaks date ties by event time, then title, independent of input order", () => {
    const rows = [
      {objectId: "iq__c", date: "2026-12-02", eventTime: "2026-12-02T20:00:00Z", title: "Late"},
      {objectId: "iq__b", date: "2026-12-02", eventTime: "2026-12-02T18:00:00Z", title: "Zed"},
      {objectId: "iq__a", date: "2026-12-02", eventTime: "2026-12-02T18:00:00Z", title: "Alpha"},
      {objectId: "iq__d", date: "2026-12-02", title: "No time"}
    ];
    const sorter = SortStreams({sortStatus: {columnAccessor: "date", direction: "desc"}});

    expect(ids(rows.slice().sort(sorter))).toEqual(["iq__a", "iq__b", "iq__c", "iq__d"]);
    expect(ids(rows.slice().reverse().sort(sorter))).toEqual(["iq__a", "iq__b", "iq__c", "iq__d"]);
  });

  it("lets the active column win before any tie-breaker", () => {
    const rows = [
      {objectId: "iq__1", date: "2026-12-03", title: "b"},
      {objectId: "iq__2", date: "2026-12-02", title: "a"}
    ];
    const sorter = SortStreams({sortStatus: {columnAccessor: "title", direction: "asc"}});

    expect(ids(rows.slice().sort(sorter))).toEqual(["iq__2", "iq__1"]);
  });

  it("orders newer dates first when the active column ties", () => {
    const rows = [
      {objectId: "iq__old", date: "2026-12-01", status: "running"},
      {objectId: "iq__new", date: "2026-12-02", status: "running"}
    ];
    const sorter = SortStreams({sortStatus: {columnAccessor: "status", direction: "asc"}});

    expect(ids(rows.slice().sort(sorter))).toEqual(["iq__new", "iq__old"]);
  });
});

describe("CheckExpiration", () => {
  it("returns false for future dates", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(CheckExpiration(tomorrow.getTime())).toBe(false);
  });

  it("returns true for past dates", () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(CheckExpiration(yesterday.getTime())).toBe(true);
  });

  it("returns false for today", () => {
    const today = new Date();
    expect(CheckExpiration(today.getTime())).toBe(false);
  });

});

describe("SanitizeUrl", () => {
  it("removes passphrase from URL", () => {
    const url = "https://example.com?passphrase=secret&other=value";
    const result = SanitizeUrl({ url });
    expect(result).toBe("https://example.com/?other=value");
  });

  it("removes additional query params", () => {
    const url = "https://example.com?token=abc&passphrase=secret&keep=this";
    const result = SanitizeUrl({ url, removeQueryParams: ["token"] });
    expect(result).toBe("https://example.com/?keep=this");
  });

  it("handles URLs without query params", () => {
    const url = "https://example.com/path";
    const result = SanitizeUrl({ url });
    expect(result).toBe("https://example.com/path");
  });

  it("returns empty string for empty input", () => {
    expect(SanitizeUrl({ url: "" })).toBe("");
    expect(SanitizeUrl({ url: null })).toBe("");
  });

  it("returns empty string for invalid URLs", () => {
    const result = SanitizeUrl({ url: "not a valid url" });
    expect(result).toBe("");
  });

  it("strips passphrase from URLs with out-of-range ports via regex fallback", () => {
    const url = "rtp://host:99999?passphrase=secret&other=value";
    const result = SanitizeUrl({ url });
    expect(result).not.toContain("passphrase");
    expect(result).toContain("other=value");
  });

  it("strips extra params from URLs with out-of-range ports via regex fallback", () => {
    const url = "rtp://host:99999?token=abc&passphrase=secret";
    const result = SanitizeUrl({ url, removeQueryParams: ["token"] });
    expect(result).not.toContain("passphrase");
    expect(result).not.toContain("token");
  });
});

// slugify is a local copy of elv-client-js's implementation, kept here so that
// importing it does not drag ramda + moment + crocks into the bundle. Profile
// slugs are persisted in the site object under `stream_profiles`, so any drift
// from upstream would orphan existing stream/profile associations. These cases
// were verified against the upstream function and must keep matching it —
// including the surprising ones (accented characters are stripped rather than
// transliterated, underscores are dropped, and interior runs of spaces become
// runs of dashes rather than collapsing).
describe("slugify", () => {
  it("lowercases and replaces spaces with dashes", () => {
    expect(slugify("Hello World")).toBe("hello-world");
    expect(slugify("MiXeD CaSe")).toBe("mixed-case");
  });

  it("trims surrounding whitespace", () => {
    expect(slugify("  padded  ")).toBe("padded");
    expect(slugify("trailing space ")).toBe("trailing-space");
  });

  it("strips characters outside [a-z0-9-]", () => {
    expect(slugify("dots.and,commas!")).toBe("dotsandcommas");
    expect(slugify("(parens)")).toBe("parens");
    expect(slugify("slash/es")).toBe("slashes");
    expect(slugify("under_score")).toBe("underscore");
  });

  it("keeps digits and existing dashes", () => {
    expect(slugify("123 numbers 456")).toBe("123-numbers-456");
    expect(slugify("already-slugified-123")).toBe("already-slugified-123");
    expect(slugify("--leading-dashes--")).toBe("--leading-dashes--");
  });

  it("does not collapse interior runs of spaces", () => {
    expect(slugify("multiple   spaces")).toBe("multiple---spaces");
  });

  it("strips accents and non-latin characters rather than transliterating", () => {
    expect(slugify("accénted çhars")).toBe("accnted-hars");
    expect(slugify("Ünïcödé")).toBe("ncd");
    expect(slugify("emoji 🎥 here")).toBe("emoji--here");
  });

  it("drops tabs and newlines without leaving a dash", () => {
    expect(slugify("tabs\there")).toBe("tabshere");
    expect(slugify("new\nline")).toBe("newline");
  });

  it("returns an empty string for empty and nullish input", () => {
    expect(slugify("")).toBe("");
    expect(slugify("   ")).toBe("");
    expect(slugify(undefined)).toBe("");
  });

  it("handles a realistic profile name", () => {
    expect(slugify("Profile: 1080p @ 60fps")).toBe("profile-1080p--60fps");
  });
});

describe("ShiftDateRangePreset", () => {
  it("advances one calendar month without skipping when the reference day is the 31st", () => {
    // Aug 31 + 1 month must land in September, not roll over to October.
    const shifted = ShiftDateRangePreset("month", new Date(2026, 7, 31), 1);
    expect(shifted.getFullYear()).toBe(2026);
    expect(shifted.getMonth()).toBe(8); // September
  });

  it("goes back one calendar month without skipping from the 31st", () => {
    const shifted = ShiftDateRangePreset("month", new Date(2026, 9, 31), -1);
    expect(shifted.getMonth()).toBe(8); // September
  });

  it("keeps the month range aligned after a shift from the 31st", () => {
    const shifted = ShiftDateRangePreset("month", new Date(2026, 7, 31), 1);
    const [start, end] = GetDateRangePreset("month", shifted);
    expect(start?.getMonth()).toBe(8);
    expect(end?.getMonth()).toBe(8);
  });

  it("advances one year without skipping from Feb 29", () => {
    const shifted = ShiftDateRangePreset("year", new Date(2028, 1, 29), 1);
    expect(shifted.getFullYear()).toBe(2029);
  });

  it("shifts days and weeks by the expected offset", () => {
    expect(ShiftDateRangePreset("day", new Date(2026, 7, 31), 1).getDate()).toBe(1);
    expect(ShiftDateRangePreset("week", new Date(2026, 7, 10), 1).getDate()).toBe(17);
  });
});

describe("GetOutputLocation", () => {
  const region = "na-west-north";

  it("reads custom.location including its type and host", () => {
    expect(GetOutputLocation({custom: {location: {type: "public", geo: region, node: "inode1", host: "host-1.example.com"}}}))
      .toEqual({type: "public", geo: region, node: "inode1", host: "host-1.example.com"});
  });

  it("reads a typed Automatic location as public with no geo or node", () => {
    expect(GetOutputLocation({custom: {location: {type: "public"}}})).toEqual({type: "public", geo: "", node: "", host: ""});
  });

  it("prefers custom.location over a legacy description", () => {
    expect(GetOutputLocation({custom: {location: {type: "public", geo: region}}, description: "inode-old"}))
      .toEqual({type: "public", geo: region, node: "", host: ""});
  });

  it("falls back to a legacy region-slug description", () => {
    expect(GetOutputLocation({description: region})).toEqual({type: "public", geo: region, node: "", host: ""});
  });

  it("falls back to a legacy node-id description, inferring public unless it's a dedicated node", () => {
    expect(GetOutputLocation({description: "inode1"})).toEqual({type: "public", geo: "", node: "inode1", host: ""});
    expect(GetOutputLocation({description: "inode1"}, ["inode1"])).toEqual({type: "dedicated", geo: "", node: "inode1", host: ""});
  });

  it("reads as public Automatic when nothing is saved", () => {
    expect(GetOutputLocation({})).toEqual({type: "public", geo: "", node: "", host: ""});
    expect(GetOutputLocation(undefined)).toEqual({type: "public", geo: "", node: "", host: ""});
  });
});

describe("WithOutputLocation", () => {
  it("replaces location and keeps other keys", () => {
    expect(WithOutputLocation({ui: 1, location: {geo: "eu-west"}}, {type: "public", geo: "us-east", node: "inode1"}))
      .toEqual({ui: 1, location: {type: "public", geo: "us-east", node: "inode1"}});
  });

  it("saves node and host together for a public pick", () => {
    expect(WithOutputLocation(undefined, {type: "public", geo: "us-east", node: "inode1", host: "host-1.example.com"}))
      .toEqual({location: {type: "public", geo: "us-east", node: "inode1", host: "host-1.example.com"}});
  });

  it("omits empty geo/node fields", () => {
    expect(WithOutputLocation(undefined, {type: "public", geo: "us-east", node: ""})).toEqual({location: {type: "public", geo: "us-east"}});
  });

  it("keeps a type-only location (Automatic)", () => {
    expect(WithOutputLocation(undefined, {type: "public"})).toEqual({location: {type: "public"}});
  });

  it("drops location when empty and returns undefined if nothing is left", () => {
    expect(WithOutputLocation({location: {geo: "us-east"}}, {})).toBeUndefined();
    expect(WithOutputLocation({ui: 1, location: {geo: "us-east"}}, {})).toEqual({ui: 1});
  });
});
