import {describe, expect, it} from "vitest";
import SdkPlayoutFormats from "@eluvio/elv-client-js/src/abr_profiles/playout_formats.js";
import {PLAYOUT_FORMAT_OPTIONS} from "@/utils/constants";

describe("PLAYOUT_FORMAT_OPTIONS", () => {
  it("matches the playout formats elv-client-js accepts", () => {
    const appFormats = PLAYOUT_FORMAT_OPTIONS.map(option => option.value).sort();
    expect(appFormats).toEqual(Object.keys(SdkPlayoutFormats).sort());
  });
});
