import {describe, it, expect, vi, beforeEach} from "vitest";

vi.mock("mobx", async () => ({
  ...(await vi.importActual("mobx")),
  configure: vi.fn(),
}));

vi.mock("@/stores", () => ({}));

import StreamModalStore from "./StreamModalStore";

const makeStore = ({
  dependentIds = ["iq__dep1", "iq__dep2"],
  statuses = {} as Record<string, string>,
  isStatusStale = false,
  checkStatusResponse = {state: "running"} as unknown
} = {}) => {
  const streamStatusStore = {
    client: {
      ContentObjectLibraryId: vi.fn().mockResolvedValue("ilib1"),
      ContentObjectMetadata: vi.fn().mockResolvedValue(dependentIds)
    },
    StartStream: vi.fn().mockResolvedValue(undefined),
    CheckStatus: vi.fn().mockResolvedValue(checkStatusResponse),
    isStatusStale,
    FetchStreamStatuses: vi.fn().mockImplementation((ids: string[]) =>
      Promise.resolve(Object.fromEntries(ids.map(id => [id, {status: statuses[id] ?? "inactive"}])))
    )
  };
  const store = new StreamModalStore({streamStatusStore} as any) as any;
  return {store, streamStatusStore};
};

const openStartModal = async(store: any) => {
  const notifications = {show: vi.fn()};
  store.SetModal({data: {objectId: "iq__parent", name: "Parent"}, op: "START", slug: "parent", notifications});
  await vi.waitFor(() => expect(store.modalData.dependentsLoading).toBe(false));
  return notifications;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("StreamModalStore dependent streams", () => {
  it("starts the parent and its ready dependents", async () => {
    const {store, streamStatusStore} = makeStore();
    await openStartModal(store);

    await store.modalData.ConfirmCallback();

    const started = streamStatusStore.StartStream.mock.calls.map(c => c[0].objectId).sort();
    expect(started).toEqual(["iq__dep1", "iq__dep2", "iq__parent"]);
  });

  it("re-checks dependent statuses at confirm time and skips ones no longer ready", async () => {
    const {store, streamStatusStore} = makeStore();
    await openStartModal(store);
    // dep2 started elsewhere while the modal was open
    streamStatusStore.FetchStreamStatuses.mockImplementation((ids: string[]) =>
      Promise.resolve(Object.fromEntries(ids.map(id => [id, {status: id === "iq__dep2" ? "running" : "inactive"}])))
    );

    await store.modalData.ConfirmCallback();

    const started = streamStatusStore.StartStream.mock.calls.map(c => c[0].objectId);
    expect(started).not.toContain("iq__dep2");
    expect(started).toContain("iq__dep1");
  });

  it("skips dependents when the checkbox is off", async () => {
    const {store, streamStatusStore} = makeStore();
    await openStartModal(store);
    store.SetIncludeDependents(false);

    await store.modalData.ConfirmCallback();

    expect(streamStatusStore.StartStream.mock.calls.map(c => c[0].objectId)).toEqual(["iq__parent"]);
  });

  it("reports a dependent failure separately without failing the parent", async () => {
    const {store, streamStatusStore} = makeStore();
    const notifications = await openStartModal(store);
    streamStatusStore.StartStream.mockImplementation(({objectId}: {objectId: string}) =>
      objectId === "iq__dep1" ? Promise.reject(new Error("boom")) : Promise.resolve()
    );

    await expect(store.modalData.ConfirmCallback()).resolves.toBeUndefined();

    expect(streamStatusStore.StartStream).toHaveBeenCalledTimes(3);
    expect(notifications.show).toHaveBeenCalledWith(expect.objectContaining({
      title: "Started Stream"
    }));
    expect(notifications.show).toHaveBeenCalledWith(expect.objectContaining({
      color: "red",
      message: "Unable to start 1 of 2 dependent streams"
    }));
  });

  it("still attempts dependents and rethrows when the parent fails", async () => {
    const {store, streamStatusStore} = makeStore();
    await openStartModal(store);
    streamStatusStore.StartStream.mockImplementation(({objectId}: {objectId: string}) =>
      objectId === "iq__parent" ? Promise.reject(new Error("parent failed")) : Promise.resolve()
    );

    await expect(store.modalData.ConfirmCallback()).rejects.toThrow("parent failed");
    expect(streamStatusStore.StartStream).toHaveBeenCalledTimes(3);
  });
});

describe("StreamModalStore stale status gate", () => {
  it("blocks live ops when status is stale, before any dependent starts", async () => {
    const {store, streamStatusStore} = makeStore({isStatusStale: true});
    await openStartModal(store);

    expect(store.staleStatusBlocked).toBe(true);
    await expect(store.modalData.ConfirmCallback()).rejects.toThrow(/out of date/);
    expect(streamStatusStore.StartStream).not.toHaveBeenCalled();
  });

  it("blocks batch live ops when status is stale", async () => {
    const {store, streamStatusStore} = makeStore({isStatusStale: true});
    store.SetBatchModal({records: [{objectId: "iq__a", slug: "a", status: "inactive"}], op: "START"});

    await expect(store.modalData.ConfirmCallback()).rejects.toThrow(/out of date/);
    expect(streamStatusStore.StartStream).not.toHaveBeenCalled();
  });

  it("doesn't block non-live ops like delete", () => {
    const {store} = makeStore({isStatusStale: true});
    store.SetBatchModal({records: [{objectId: "iq__a", slug: "a", status: "inactive"}], op: "DELETE"});

    expect(store.staleStatusBlocked).toBe(false);
  });
});

describe("StreamModalStore.VerifyStillReady", () => {
  const withStatus = (response: unknown) => makeStore({checkStatusResponse: response});

  it("checks fresh status and passes when the stream is still ready", async () => {
    const {store, streamStatusStore} = withStatus({state: "running"});

    await store.VerifyStillReady({objectId: "iq__a", slug: "a", op: "STOP"});

    expect(streamStatusStore.CheckStatus).toHaveBeenCalledWith(expect.objectContaining({objectId: "iq__a", update: true, fresh: true}));
  });

  it("throws when the status changed since the user saw it", async () => {
    const {store} = withStatus({state: "stopped"});

    await expect(store.VerifyStillReady({objectId: "iq__a", slug: "a", op: "STOP"})).rejects.toThrow(/changed to "stopped"/);
  });

  it("throws when the status can't be verified", async () => {
    const {store} = withStatus({});

    await expect(store.VerifyStillReady({objectId: "iq__a", slug: "a", op: "DEACTIVATE"})).rejects.toThrow(/Unable to verify/);
  });
});
