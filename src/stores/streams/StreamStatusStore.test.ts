import {describe, it, expect, vi, beforeEach} from "vitest";

vi.mock("mobx", async () => ({
  ...(await vi.importActual("mobx")),
  configure: vi.fn(),
  toJS: (val: unknown) => val
}));

vi.mock("@/stores", () => ({}));

import StreamStatusStore, {STATUS_STALE_MS} from "@/stores/streams/StreamStatusStore";
import {STATUS_MAP} from "@/utils/constants";
import {LocalStateFromMeta} from "@/stores/lib/tenantContent";

// Sequential stand-in for client.utils.LimitedMap.
const LimitedMap = async (_n: number, items: unknown[], fn: (item: unknown) => Promise<unknown>) => {
  for(const item of items) { await fn(item); }
};

interface MetaByObject {
  [objectId: string]: unknown;
}

const makeStore = ({streams = {}, meta = {} as MetaByObject, statusState = "running", tenantContent, useContentGroup = true} = {} as any) => {
  const mockClient = {
    ContentObjectLibraryId: vi.fn().mockResolvedValue("ilib-x"),
    ContentObjectMetadata: vi.fn().mockImplementation(({objectId}) => Promise.resolve(meta[objectId] ?? null)),
    StreamStatus: vi.fn().mockImplementation(({name, mainMeta}) => Promise.resolve({
      state: LocalStateFromMeta(mainMeta).state ?? statusState,
      name,
      edgeWriteToken: mainMeta?.live_recording?.fabric_config?.edge_write_token
    })),
    StreamStartRecording: vi.fn().mockResolvedValue(undefined),
    StreamStartOrStopOrReset: vi.fn().mockResolvedValue({state: "starting"}),
    StreamStopRecording: vi.fn().mockResolvedValue({state: "inactive"}),
    TenantContent: vi.fn().mockImplementation(tenantContent ?? (() => Promise.resolve({versions: [], paging: {more: false}}))),
    SetNodes: vi.fn(),
    ResetRegion: vi.fn().mockResolvedValue(undefined),
    utils: {LimitedMap}
  };

  const rootStore = {
    client: mockClient,
    streamGroupStore: {BuildGroups: vi.fn()},
    tenantStore: {},
    settingsStore: {useContentGroup}
  };

  const store = new StreamStatusStore(rootStore as any) as any;
  // Seed the tenant-query cache the store reads local state from.
  Object.values(streams as Record<string, any>).forEach(stream => {
    if(meta[stream.objectId]) { stream.queryMainMeta = meta[stream.objectId]; }
  });
  store.streams = streams;
  return {store, mockClient};
};

const streamMeta = ({url = "srt://in", token = "", ingress = "https://node", initialized = true} = {}) => ({
  live_recording_config: url ? {url} : undefined,
  live_recording: {
    fabric_config: {ingress_node_api: ingress, edge_write_token: token},
    playout_config: initialized ? {} : undefined,
    recording_config: initialized ? {} : undefined
  }
});

beforeEach(() => vi.clearAllMocks());

describe("StreamStatusStore._ClassifyStreams", () => {
  it("classifies streams from local metadata without a StreamStatus call", async () => {
    const streams = {
      unconf: {slug: "unconf", objectId: "iq__1", libraryId: "ilib1"},
      uninit: {slug: "uninit", objectId: "iq__2", libraryId: "ilib2"},
      idle: {slug: "idle", objectId: "iq__3", libraryId: "ilib3"},
      live: {slug: "live", objectId: "iq__4", libraryId: "ilib4"}
    };
    const meta = {
      iq__1: streamMeta({url: ""}),
      iq__2: streamMeta({initialized: false}),
      iq__3: streamMeta({token: ""}),
      iq__4: streamMeta({token: "tqw__live"})
    };
    const {store, mockClient} = makeStore({streams, meta});

    const active = await store._ClassifyStreams({slugs: Object.keys(streams)});

    expect(active).toEqual(["live"]);
    expect([...store.activeStreamSlugs]).toEqual(["live"]);
    expect(store.streams.unconf.status).toBe(STATUS_MAP.UNCONFIGURED);
    expect(store.streams.uninit.status).toBe(STATUS_MAP.UNINITIALIZED);
    expect(store.streams.idle.status).toBe(STATUS_MAP.INACTIVE);
    expect(store.streams.live.status).toBeUndefined();
    expect(mockClient.StreamStatus).not.toHaveBeenCalled();
  });

  it("reads metadata for streams without tenant-query state (legacy flow)", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "ilib-cached"}};
    const {store, mockClient} = makeStore({streams});
    mockClient.ContentObjectMetadata.mockResolvedValue(streamMeta({token: "t"}));

    const active = await store._ClassifyStreams({slugs: ["a"]});

    expect(mockClient.ContentObjectMetadata).toHaveBeenCalledWith(
      expect.objectContaining({libraryId: "ilib-cached", objectId: "iq__a"})
    );
    expect(active).toEqual(["a"]);
  });

  it("_ReadLocalState uses tenant-query state on the first read only, then reads metadata", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "l"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__a: streamMeta({token: ""})}});
    mockClient.ContentObjectMetadata.mockResolvedValue(streamMeta({token: "t"}));

    expect((await store._ReadLocalState({objectId: "iq__a"})).state).toBe(STATUS_MAP.INACTIVE);
    expect(mockClient.ContentObjectMetadata).not.toHaveBeenCalled();

    expect((await store._ReadLocalState({objectId: "iq__a"})).edgeWriteToken).toBe("t");
    expect(mockClient.ContentObjectMetadata).toHaveBeenCalledTimes(1);
  });

  it("does not re-read already-classified content-group streams on later passes", async () => {
    const streams = {
      idle: {slug: "idle", objectId: "iq__i", libraryId: "l"},
      live: {slug: "live", objectId: "iq__l", libraryId: "l"}
    };
    const meta = {iq__i: streamMeta({token: ""}), iq__l: streamMeta({token: "t"})};
    const {store, mockClient} = makeStore({streams, meta});

    await store._ClassifyStreams({slugs: ["idle", "live"]});
    const active = await store._ClassifyStreams({slugs: ["idle", "live"]});

    expect(mockClient.ContentObjectMetadata).not.toHaveBeenCalled();
    expect(active).toEqual(["live"]);
  });

  it("reuses the cached libraryId and makes no metadata read", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "ilib-cached"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__a: streamMeta({token: "t"})}});

    await store._ClassifyStreams({slugs: ["a"]});

    expect(mockClient.ContentObjectLibraryId).not.toHaveBeenCalled();
    expect(mockClient.ContentObjectMetadata).not.toHaveBeenCalled();
  });
});

describe("StreamStatusStore.LoadAllStreamsStatus", () => {
  it("polls full status only for active streams", async () => {
    const streams = {
      idle: {slug: "idle", objectId: "iq__i", libraryId: "l"},
      live: {slug: "live", objectId: "iq__l", libraryId: "l"}
    };
    const meta = {
      iq__i: streamMeta({token: ""}),
      iq__l: streamMeta({token: "t"})
    };
    const {store, mockClient} = makeStore({streams, meta, statusState: "running"});

    await store.LoadAllStreamsStatus();

    expect(mockClient.ContentObjectMetadata).not.toHaveBeenCalled();
    expect(mockClient.StreamStatus).toHaveBeenCalledTimes(1);
    expect(mockClient.StreamStatus).toHaveBeenCalledWith(expect.objectContaining({name: "iq__l", libraryId: "l", includeRecordingInfo: false, includeParams: false}));
    expect(store.streams.live.status).toBe("running");
    expect(store.streams.idle.status).toBe(STATUS_MAP.INACTIVE);
  });
});

describe("StreamStatusStore.LoadAllStreamsStatus - overlapping passes", () => {
  const Setup = () => {
    const streams = {live: {slug: "live", objectId: "iq__l", libraryId: "l"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__l: streamMeta({token: "t"})}, statusState: "running"});
    const releases: Array<() => void> = [];
    mockClient.StreamStatus.mockImplementation(() => new Promise(res => { releases.push(() => res({state: "running"})); }));
    const Flush = () => new Promise(res => setTimeout(res, 0));
    return {store, mockClient, releases, Flush};
  };

  it("a forced pass waits for the in-flight one, and loading stays on until both finish", async () => {
    const {store, mockClient, releases, Flush} = Setup();

    const first = store.LoadAllStreamsStatus();
    await Flush();
    const forced = store.LoadAllStreamsStatus(true);
    await Flush();
    expect(mockClient.StreamStatus).toHaveBeenCalledTimes(1);

    releases[0]();
    await first;
    expect(store.loadingStatus).toBe(true);
    expect(store.lastStatusRefreshAt).not.toBeNull();

    await Flush();
    expect(mockClient.StreamStatus).toHaveBeenCalledTimes(2);
    releases[1]();
    await forced;
    expect(store.loadingStatus).toBe(false);
  });

  it("an unforced call joins the in-flight pass; forced calls share one follow-up", async () => {
    const {store, mockClient, releases, Flush} = Setup();

    const first = store.LoadAllStreamsStatus();
    expect(store.LoadAllStreamsStatus()).toBe(first);
    const forcedA = store.LoadAllStreamsStatus(true);
    const forcedB = store.LoadAllStreamsStatus(true);
    expect(forcedB).toBe(forcedA);

    await Flush();
    releases[0]();
    await first;
    await Flush();
    releases[1]();
    await forcedA;

    expect(mockClient.StreamStatus).toHaveBeenCalledTimes(2);
  });

  it("a page-scoped pass doesn't clear loading while a full pass runs", async () => {
    const {store, releases, Flush} = Setup();

    const full = store.LoadAllStreamsStatus();
    const scoped = store.LoadAllStreamsStatus(true, ["live"]);
    await Flush();
    releases[1]();
    await scoped;
    expect(store.loadingStatus).toBe(true);

    releases[0]();
    await full;
    expect(store.loadingStatus).toBe(false);
  });
});

describe("StreamStatusStore.CheckStatus", () => {
  it("doesn't recreate a stream dropped by a list replace while its status was in flight", async () => {
    const streams = {
      kept: {slug: "kept", objectId: "iq__k", libraryId: "l"},
      gone: {slug: "gone", objectId: "iq__g", libraryId: "l"}
    };
    const {store, mockClient} = makeStore({streams});
    let resolveStatus: (value: unknown) => void = () => {};
    mockClient.StreamStatus.mockImplementation(() => new Promise(res => { resolveStatus = res; }));

    const goneCheck = store.CheckStatus({objectId: "iq__g", slug: "gone", update: true, localState: {libraryId: "l"}});
    store._ReplaceStreams({streams: {kept: streams.kept}});
    resolveStatus({state: "running"});
    await goneCheck;

    expect(store.streams.gone).toBeUndefined();

    const keptCheck = store.CheckStatus({objectId: "iq__k", slug: "kept", update: true, localState: {libraryId: "l"}});
    resolveStatus({state: "running"});
    await keptCheck;

    expect(store.streams.kept.status).toBe("running");
  });
});

describe("StreamStatusStore.CheckStatus - errors and warnings", () => {
  it("stores errors, warnings and quality on the stream when updating", async () => {
    const {store, mockClient} = makeStore({streams: {s: {slug: "s", objectId: "iq__s", libraryId: "l"}}});
    mockClient.StreamStatus.mockResolvedValue({state: "running", errors: ["t1 bad"], warnings: ["t1 slow"], quality: "severe"});

    await store.CheckStatus({objectId: "iq__s", slug: "s", update: true, localState: {libraryId: "l"}});

    expect(store.streams.s).toMatchObject({status: "running", errors: ["t1 bad"], warnings: ["t1 slow"], quality: "severe"});
  });

  it("returns errors from FetchStreamStatuses", async () => {
    const {store, mockClient} = makeStore({streams: {s: {slug: "s", objectId: "iq__s", libraryId: "l", queryMainMeta: {}}}});
    mockClient.StreamStatus.mockResolvedValue({state: "running", errors: ["t1 bad"]});

    const result = await store.FetchStreamStatuses(["iq__s"]);

    expect(result.iq__s.errors).toEqual(["t1 bad"]);
  });
});

describe("StreamStatusStore._SetStreamActive", () => {
  it("adds and removes slugs, writing the resolved state on removal", () => {
    const {store} = makeStore({streams: {a: {slug: "a", objectId: "iq__a"}}});

    store._SetStreamActive({slug: "a", active: true});
    expect(store.activeStreamSlugs.has("a")).toBe(true);

    store._SetStreamActive({slug: "a", active: false, state: STATUS_MAP.INACTIVE});
    expect(store.activeStreamSlugs.has("a")).toBe(false);
    expect(store.streams.a.status).toBe(STATUS_MAP.INACTIVE);
  });
});

describe("StreamStatusStore active-set maintenance", () => {
  it("StartStream marks the stream active before the next poll", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "l"}};
    const {store} = makeStore({streams, meta: {iq__a: streamMeta()}});

    await store.StartStream({slug: "a"});

    expect(store.activeStreamSlugs.has("a")).toBe(true);
  });

  it("DeactivateStream drops the stream from the active set", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "l"}};
    const {store} = makeStore({streams});
    store.activeStreamSlugs.add("a");

    await store.DeactivateStream({objectId: "iq__a", slug: "a"});

    expect(store.activeStreamSlugs.has("a")).toBe(false);
    expect(store.streams.a.status).toBe("inactive");
  });

  it("_ReplaceStreams prunes active slugs no longer in the list", () => {
    const {store} = makeStore({streams: {a: {slug: "a", objectId: "iq__a"}}});
    store.activeStreamSlugs.add("a");
    store.activeStreamSlugs.add("gone");

    store._ReplaceStreams({streams: {a: {slug: "a", objectId: "iq__a"}}});

    expect(store.activeStreamSlugs.has("a")).toBe(true);
    expect(store.activeStreamSlugs.has("gone")).toBe(false);
  });

  it("appending a page doesn't stop the status pass already running over the first page", async () => {
    const streams = {
      a: {slug: "a", objectId: "iq__a", libraryId: "l"},
      b: {slug: "b", objectId: "iq__b", libraryId: "l"}
    };
    const {store, mockClient} = makeStore({streams, useContentGroup: false});
    let releaseFirstRead: () => void = () => {};
    mockClient.ContentObjectMetadata
      .mockImplementationOnce(() => new Promise(res => { releaseFirstRead = () => res(streamMeta({token: ""})); }))
      .mockImplementation(() => Promise.resolve(streamMeta({token: ""})));

    const pass = store.LoadAllStreamsStatus(true);
    await Promise.resolve();
    store._ReplaceStreams({streams: {...store.streams, c: {slug: "c", objectId: "iq__c", libraryId: "l"}}, append: true});
    releaseFirstRead();
    await pass;

    expect(store.streams.a.status).toBe(STATUS_MAP.INACTIVE);
    expect(store.streams.b.status).toBe(STATUS_MAP.INACTIVE);
  });
});

describe("StreamStatusStore status freshness", () => {
  it("stamps lastStatusRefreshAt after a successful full pass", async () => {
    const streams = {live: {slug: "live", objectId: "iq__l", libraryId: "l"}};
    const {store} = makeStore({streams, meta: {iq__l: streamMeta({token: "t"})}});

    await store.LoadAllStreamsStatus();

    expect(store.lastStatusRefreshAt).not.toBeNull();
    expect(store.isStatusStale).toBe(false);
  });

  it("doesn't stamp a page-scoped pass", async () => {
    const streams = {live: {slug: "live", objectId: "iq__l", libraryId: "l"}};
    const {store} = makeStore({streams, meta: {iq__l: streamMeta({token: "t"})}});

    await store.LoadAllStreamsStatus(true, ["live"]);

    expect(store.lastStatusRefreshAt).toBeNull();
  });

  it("doesn't stamp when most status checks fail", async () => {
    const streams = {
      a: {slug: "a", objectId: "iq__a", libraryId: "l"},
      b: {slug: "b", objectId: "iq__b", libraryId: "l"}
    };
    const {store, mockClient} = makeStore({streams, meta: {iq__a: streamMeta({token: "t"}), iq__b: streamMeta({token: "t"})}});
    mockClient.StreamStatus.mockRejectedValue(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await store.LoadAllStreamsStatus();

    expect(store.lastStatusRefreshAt).toBeNull();
  });

  it("goes stale past the threshold, and immediately when offline", () => {
    const {store} = makeStore();
    store._MarkStatusRefreshed();
    expect(store.isStatusStale).toBe(false);

    store.SetNow(store.lastStatusRefreshAt + STATUS_STALE_MS + 1);
    expect(store.isStatusStale).toBe(true);

    store._MarkStatusRefreshed();
    store.SetOffline(true);
    expect(store.isStatusStale).toBe(true);
  });

  it("goes stale if the first refresh never succeeds", () => {
    const {store} = makeStore();
    store.SetNow(store._statusTrackingStartedAt + STATUS_STALE_MS + 1);

    expect(store.isStatusStale).toBe(true);
  });

  it("re-reads already-classified content-group streams once the recheck interval passes", async () => {
    const streams = {idle: {slug: "idle", objectId: "iq__i", libraryId: "l"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__i: streamMeta({token: ""})}});
    await store.LoadAllStreamsStatus();
    expect(mockClient.ContentObjectMetadata).not.toHaveBeenCalled();

    // Started from another browser since the list loaded.
    mockClient.ContentObjectMetadata.mockResolvedValue(streamMeta({token: "t"}));
    store._lastFullClassifyAt = 0;
    await store.LoadAllStreamsStatus();

    expect(mockClient.ContentObjectMetadata).toHaveBeenCalledTimes(1);
    expect(store.activeStreamSlugs.has("idle")).toBe(true);
    expect(store.streams.idle.status).toBe("running");
  });
});

describe("StreamStatusStore.StartStream guards", () => {
  const liveStore = (statusResponse: Record<string, unknown>) => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "l"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__a: streamMeta({token: "tqw__old"})}});
    mockClient.StreamStatus.mockResolvedValue(statusResponse);
    return {store, mockClient};
  };

  it("reads fresh metadata instead of the cached tenant-query state", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "l"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__a: streamMeta({token: ""})}});
    // Cached query state says inactive; the fabric now has a running session.
    mockClient.ContentObjectMetadata.mockResolvedValue(streamMeta({token: "tqw__live"}));
    mockClient.StreamStatus.mockResolvedValue({state: "running", edgeWriteToken: "tqw__live"});

    await expect(store.StartStream({slug: "a"})).rejects.toThrow(/already running/);

    expect(mockClient.ContentObjectMetadata).toHaveBeenCalled();
    expect(mockClient.StreamStartRecording).not.toHaveBeenCalled();
    expect(store.streams.a.status).toBe("running");
  });

  it("reuses an existing edge write token rather than creating a new one", async () => {
    const {store, mockClient} = liveStore({state: "stopped", edgeWriteToken: "tqw__old"});

    await store.StartStream({slug: "a"});

    expect(mockClient.StreamStartRecording).not.toHaveBeenCalled();
    expect(mockClient.StreamStartOrStopOrReset).toHaveBeenCalledWith({name: "iq__a", op: "start"});
  });

  it("refuses to start when the status can't be verified", async () => {
    const {store, mockClient} = liveStore({});
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(store.StartStream({slug: "a"})).rejects.toThrow(/Unable to verify/);
    expect(mockClient.StreamStartRecording).not.toHaveBeenCalled();
    expect(mockClient.StreamStartOrStopOrReset).not.toHaveBeenCalled();
  });

  it("refuses to start when the ingest node is unreachable", async () => {
    const {store, mockClient} = liveStore({state: "unreachable", edgeWriteToken: "tqw__old"});

    await expect(store.StartStream({slug: "a"})).rejects.toThrow(/unreachable/);
    expect(mockClient.StreamStartOrStopOrReset).not.toHaveBeenCalled();
  });

  it("surfaces a StreamStartRecording error instead of continuing", async () => {
    const streams = {a: {slug: "a", objectId: "iq__a", libraryId: "l"}};
    const {store, mockClient} = makeStore({streams, meta: {iq__a: streamMeta({token: ""})}});
    mockClient.StreamStartRecording.mockResolvedValue({error: "stream still active - must terminate first"});

    await expect(store.StartStream({slug: "a"})).rejects.toThrow(/still active/);
    expect(mockClient.StreamStartOrStopOrReset).not.toHaveBeenCalled();
  });
});
