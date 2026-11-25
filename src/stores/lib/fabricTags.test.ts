import {describe, it, expect} from "vitest";
import {FabricTagsWithUserTags, MergedStreamTags, UserTagsFromFabricTags} from "@/stores/lib/fabricTags";

describe("UserTagsFromFabricTags", () => {
  it("extracts user tag names and ignores other tags", () => {
    expect(UserTagsFromFabricTags(["elv:media:live_stream", "elv:media:live_stream:tag:vip", "other"])).toEqual(["vip"]);
  });

  it("returns [] for non-arrays", () => {
    expect(UserTagsFromFabricTags(undefined)).toEqual([]);
  });
});

describe("FabricTagsWithUserTags", () => {
  it("adds the base tag, keeps non-app tags and replaces user tags", () => {
    expect(FabricTagsWithUserTags({current: ["other", "elv:media:live_stream:tag:old"], userTags: ["new"]}))
      .toEqual(["elv:media:live_stream", "other", "elv:media:live_stream:tag:new"]);
  });
});

describe("MergedStreamTags", () => {
  it("unions metadata and fabric tags without duplicates", () => {
    expect(MergedStreamTags({metaTags: ["a", "b"], fabricTags: ["elv:media:live_stream:tag:b", "elv:media:live_stream:tag:c"]}))
      .toEqual(["a", "b", "c"]);
  });
});
