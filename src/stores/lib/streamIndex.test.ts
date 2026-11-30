import {describe, it, expect, vi} from "vitest";
import {
  FetchFabricTags,
  FetchIndexData,
  MergeQueryFields,
  QueryFieldsFromStream,
  QueryFieldValue,
  StreamFieldsFromQueryFields
} from "@/stores/lib/streamIndex";

describe("QueryFieldValue", () => {
  it("returns the first entry of an array field", () => {
    expect(QueryFieldValue({name: ["a", "b"]}, "name")).toBe("a");
  });

  it("returns undefined for missing or empty values", () => {
    expect(QueryFieldValue(undefined, "name")).toBeUndefined();
    expect(QueryFieldValue({name: ""}, "name")).toBeUndefined();
  });
});

describe("StreamFieldsFromQueryFields", () => {
  it("maps query field keys to stream fields, omitting missing ones", () => {
    expect(StreamFieldsFromQueryFields({asset_id: ["A1"], title_id: "T1", name: "n"})).toEqual({assetId: "A1", titleId: "T1"});
  });

  it("returns {} for undefined", () => {
    expect(StreamFieldsFromQueryFields(undefined)).toEqual({});
  });
});

describe("QueryFieldsFromStream", () => {
  it("keeps only non-empty fields, keyed by query field", () => {
    expect(QueryFieldsFromStream({assetId: "A1", date: "", titleId: undefined})).toEqual({asset_id: "A1"});
  });
});

describe("MergeQueryFields", () => {
  it("sets defined fields, removes \"\" and keeps the rest", () => {
    expect(MergeQueryFields(
      {asset_id: "A0", date: "2026-01-01", name: "n"},
      {assetId: "A1", date: "", titleId: undefined}
    )).toEqual({asset_id: "A1", name: "n"});
  });

  it("does not mutate current", () => {
    const current = {asset_id: "A0"};
    MergeQueryFields(current, {assetId: ""});
    expect(current).toEqual({asset_id: "A0"});
  });
});

describe("FetchFabricTags", () => {
  it("returns [] when the call fails or returns a non-array", async() => {
    expect(await FetchFabricTags({ContentObjectTags: vi.fn().mockRejectedValue(new Error("x"))}, "iq__1")).toEqual([]);
    expect(await FetchFabricTags({ContentObjectTags: vi.fn().mockResolvedValue(null)}, "iq__1")).toEqual([]);
  });
});

describe("FetchIndexData", () => {
  it("returns tags and query fields", async() => {
    const client = {
      ContentObjectTags: vi.fn().mockResolvedValue(["t"]),
      ContentObjectQueryFields: vi.fn().mockResolvedValue({date: "2026-01-01"})
    };
    expect(await FetchIndexData(client, "iq__1")).toEqual({fabricTags: ["t"], queryFields: {date: "2026-01-01"}});
  });

  it("falls back to empty values on failure", async() => {
    const client = {
      ContentObjectTags: vi.fn().mockRejectedValue(new Error("x")),
      ContentObjectQueryFields: vi.fn().mockRejectedValue(new Error("x"))
    };
    expect(await FetchIndexData(client, "iq__1")).toEqual({fabricTags: [], queryFields: {}});
  });
});
