import {describe, it, expect} from "vitest";
import {CountByTile, MatchesTiles, STATUS_TILES} from "@/stores/lib/streamStatusTiles";

const Tile = key => STATUS_TILES.find(tile => tile.key === key)!;

describe("STATUS_TILES", () => {
  it("running matches only the running status", () => {
    expect(Tile("running").Matches({status: "running"})).toBe(true);
    expect(Tile("running").Matches({status: "starting"})).toBe(false);
  });

  it.each(["inactive", "stopped", "uninitialized", "unconfigured"])("inactive matches %s", status => {
    expect(Tile("inactive").Matches({status})).toBe(true);
  });

  it.each(["running", "starting", "stalled", "unreachable", undefined])("inactive does not match %s", status => {
    expect(Tile("inactive").Matches({status})).toBe(false);
  });

  it("warning and error match non-empty log entries in any shape", () => {
    expect(Tile("warning").Matches({warnings: ["2026-01-01T00:00:00Z low bitrate"]})).toBe(true);
    expect(Tile("warning").Matches({warnings: []})).toBe(false);
    expect(Tile("error").Matches({errors: {Errors: ["boom"]}})).toBe(true);
    expect(Tile("error").Matches({errors: {Errors: null}})).toBe(false);
    expect(Tile("error").Matches({})).toBe(false);
  });

  it("degraded matches degraded and severe quality", () => {
    expect(Tile("degraded").Matches({quality: "degraded"})).toBe(true);
    expect(Tile("degraded").Matches({quality: "severe"})).toBe(true);
    expect(Tile("degraded").Matches({quality: "good"})).toBe(false);
    expect(Tile("degraded").Matches({status: "degraded"})).toBe(false);
  });
});

describe("CountByTile", () => {
  it("counts overlapping tiles independently, plus total", () => {
    const streams = [
      {status: "running", quality: "degraded", errors: ["e"]},
      {status: "running", warnings: ["w"]},
      {status: "stopped"},
      {status: "stalled"}
    ];

    expect(CountByTile(streams)).toEqual({total: 4, running: 2, inactive: 1, warning: 1, error: 1, degraded: 1});
  });

  it("returns zeros for no streams", () => {
    expect(CountByTile([])).toEqual({total: 0, running: 0, inactive: 0, warning: 0, error: 0, degraded: 0});
  });
});

describe("MatchesTiles", () => {
  it("matches everything when nothing is selected", () => {
    expect(MatchesTiles({status: "stalled"}, [])).toBe(true);
  });

  it("ORs the selected tiles", () => {
    expect(MatchesTiles({status: "stopped"}, ["running", "inactive"])).toBe(true);
    expect(MatchesTiles({status: "stalled"}, ["running", "inactive"])).toBe(false);
    expect(MatchesTiles({status: "running", errors: ["e"]}, ["error"])).toBe(true);
  });
});
