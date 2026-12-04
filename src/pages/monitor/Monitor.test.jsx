import {render, screen, fireEvent} from "@testing-library/react";
import {describe, it, expect, vi, beforeEach} from "vitest";
import {BrowserRouter} from "react-router-dom";
import {MantineProvider} from "@mantine/core";
import Monitor from "./Monitor";

const {mockStreamStatusStore, mockStreamListStore, mockStreamModalStore} = vi.hoisted(() => ({
  mockStreamStatusStore: {
    streams: {},
    showMonitorPreviews: false,
    ToggleMonitorPreviews: vi.fn(),
    CheckStatus: vi.fn().mockResolvedValue({})
  },
  mockStreamListStore: {
    streamsLoaded: true,
    streamsScope: "all",
    statusTilesLoading: false,
    allTags: [],
    LoadStreamList: vi.fn(),
    StreamMatchesTag: (stream, tag) => !!stream.tags?.includes(tag)
  },
  mockStreamModalStore: {SetModal: vi.fn(), SetBatchModal: vi.fn()}
}));

vi.mock("@/stores/index.ts", () => ({
  rootStore: {client: {}},
  streamDetailStore: {},
  streamStatusStore: mockStreamStatusStore,
  streamListStore: mockStreamListStore,
  streamModalStore: mockStreamModalStore
}));

vi.mock("@tanstack/react-virtual", () => ({
  useWindowVirtualizer: ({count}) => ({
    getVirtualItems: () => Array.from({length: count}, (_, index) => ({index, key: index, start: index * 375})),
    getTotalSize: () => count * 375,
    measureElement: () => {}
  })
}));

vi.mock("@/components/video-container/VideoContainer.jsx", () => ({default: () => <div />}));
vi.mock("@/pages/streams/modals/DuplicateStreamModal.jsx", () => ({default: () => null}));
vi.mock("@/pages/streams/modals/EditTagsModal.jsx", () => ({default: () => null}));

const renderMonitor = () => render(
  <MantineProvider>
    <BrowserRouter>
      <Monitor />
    </BrowserRouter>
  </MantineProvider>
);

const Tile = label => screen.getByRole("button", {name: new RegExp(label)});

describe("Monitor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStreamStatusStore.streams = {
      a: {slug: "a", objectId: "iq__a", title: "Alpha", status: "running"},
      b: {slug: "b", objectId: "iq__b", title: "Beta", status: "running", errors: ["t1 boom"]},
      c: {slug: "c", objectId: "iq__c", title: "Gamma", status: "stopped"}
    };
  });

  it("renders tile counts and the showing count", () => {
    renderMonitor();

    expect(Tile("Total Streams")).toHaveTextContent("3");
    expect(Tile("Running")).toHaveTextContent("2");
    expect(Tile("Error")).toHaveTextContent("1");
    expect(screen.getByText("Showing 3 of 3 streams")).toBeInTheDocument();
  });

  it("filters cards by the selected tiles", () => {
    renderMonitor();

    fireEvent.click(Tile("Inactive"));

    expect(screen.getByText("Gamma")).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 3 streams")).toBeInTheDocument();
  });

  it("shows the error icon from the stream's errors", () => {
    renderMonitor();

    expect(screen.getAllByLabelText("Errors")).toHaveLength(1);
  });

  it("enables batch actions once a card is selected", () => {
    renderMonitor();

    const start = screen.getByRole("button", {name: /^start$/i});
    expect(start).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", {name: "Select Alpha"}));

    expect(start).not.toBeDisabled();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  it("opens the batch modal with the selected streams", () => {
    renderMonitor();

    fireEvent.click(screen.getByRole("checkbox", {name: "Select Alpha"}));
    fireEvent.click(screen.getByRole("button", {name: /^stop$/i}));

    expect(mockStreamModalStore.SetBatchModal).toHaveBeenCalledWith(expect.objectContaining({
      op: "STOP",
      records: [expect.objectContaining({slug: "a"})]
    }));
  });

  it("deselects cards the status filter hides", () => {
    renderMonitor();

    fireEvent.click(screen.getByRole("checkbox", {name: "Select Alpha"}));
    fireEvent.click(screen.getByRole("checkbox", {name: "Select Gamma"}));
    fireEvent.click(Tile("Inactive"));

    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", {name: "Select Gamma"})).toBeChecked();
  });

  it("selects every visible card with Select All", () => {
    renderMonitor();

    fireEvent.click(screen.getByText("Select All"));

    expect(screen.getByText("3 selected")).toBeInTheDocument();
  });
});
