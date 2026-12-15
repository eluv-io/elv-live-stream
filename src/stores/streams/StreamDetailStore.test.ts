import {describe, it, expect, vi} from "vitest";

vi.mock("mobx", async () => ({
  ...(await vi.importActual("mobx")),
  configure: vi.fn(),
  toJS: (val) => val
}));

vi.mock("@/stores", () => ({}));

import StreamDetailStore from "@/stores/streams/StreamDetailStore";

const makeStore = ({metadata = {}, metadataError}: {metadata?: Record<string, unknown>; metadataError?: Error} = {}) => {
  const mockClient = {
    ContentObjectLibraryId: vi.fn().mockResolvedValue("ilib-src"),
    ContentObjectMetadata: vi.fn(({metadataSubtree}: {metadataSubtree: string}) =>
      metadataError ? Promise.reject(metadataError) : Promise.resolve(metadata[metadataSubtree])
    )
  };
  const setStream = vi.fn();
  const store = new StreamDetailStore({
    client: mockClient,
    streamStatusStore: {SetStream: setStream}
  } as any) as any;

  return {store, mockClient, setStream};
};

describe("FetchPlayoutConfigData", () => {
  it("returns the playout formats without writing to the stream store", async () => {
    const {store, setStream} = makeStore({
      metadata: {"live_recording_config/playout_config": {playout_formats: ["hls-fairplay"]}}
    });

    const result = await store.FetchPlayoutConfigData({objectId: "iq__src"});

    expect(result.drm).toEqual(["hls-fairplay"]);
    expect(setStream).not.toHaveBeenCalled();
  });

  it("throws when the metadata read fails", async () => {
    const {store} = makeStore({metadataError: new Error("fabric down")});

    await expect(store.FetchPlayoutConfigData({objectId: "iq__src"})).rejects.toThrow("fabric down");
  });
});

describe("LoadPlayoutConfigData", () => {
  it("writes the fetched data onto the stream", async () => {
    const {store, setStream} = makeStore({
      metadata: {"live_recording_config/playout_config": {playout_formats: ["hls-clear"]}}
    });

    const result = await store.LoadPlayoutConfigData({objectId: "iq__src", slug: "my-stream"});

    expect(result.drm).toEqual(["hls-clear"]);
    expect(setStream).toHaveBeenCalledWith({key: "my-stream", value: result});
  });

  it("returns {} and does not write when the read fails", async () => {
    const {store, setStream} = makeStore({metadataError: new Error("fabric down")});
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await store.LoadPlayoutConfigData({objectId: "iq__src", slug: "my-stream"});

    expect(result).toEqual({});
    expect(setStream).not.toHaveBeenCalled();
  });
});
