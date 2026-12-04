import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import { MantineProvider } from "@mantine/core"; // 1. Import MantineProvider
import Streams from "./Streams";

// --- Module mocks (hoisted) -------------------------------------------------
const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

const { mockTenantStore, mockSettingsStore, mockStreamStatusStore, mockStreamListStore, mockStreamModalStore, mockStreamGroupStore } = vi.hoisted(() => {
  const mockStreamStatusStore = {
    streams: {
      "stream-1": { objectId: "123", slug: "stream-1", title: "Live Sports News" },
      "stream-2": { objectId: "456", slug: "stream-2", title: "Music Festival Feed" },
    },
    CheckStatus: vi.fn().mockResolvedValue({}),
  };

  return {
    mockStreamGroupStore: { groups: {}, LoadGroupData: vi.fn() },
    mockTenantStore: {},
    mockSettingsStore: {
      LoadStreamUrls: vi.fn().mockResolvedValue([]),
      loadedDedicatedNodes: true,
      LoadDedicatedNodes: vi.fn().mockResolvedValue([]),
      dedicatedNodesList: [],
      loadedDeclaredTags: true,
      LoadDeclaredTags: vi.fn().mockResolvedValue([])
    },
    mockStreamStatusStore,
    mockStreamListStore: {
      streamsLoaded: true,
      LoadStreamList: vi.fn(),
      tableFilter: "",
      tableTagFilter: [],
      activeTagFilter: [],
      declaredTagsOnServer: [],
      get filteredStreams() { return Object.values(mockStreamStatusStore.streams); },
      statusTileCounts: {total: 1248, running: 721, inactive: 116, warning: 81, error: 41, degraded: 21},
      statusTilesLoading: false,
      streamsTotal: 1248,
      SetStatusFilter: vi.fn(),
      get allTags() { return []; },
      TagOptions: () => [],
      datePreset: "day",
      SetSelectedRecords: (records) => { mockStreamListStore.selectedRecords = records; },
      SetSortStatus: (status) => { mockStreamListStore.sortStatus = status; },
      referenceDate: new Date(),
      SetTableFilter: vi.fn(),
      SetTableTagFilter: vi.fn(),
      SetDateFilter: vi.fn(),
    },
    mockStreamModalStore: { SetBatchModal: vi.fn() }
  };
});

// jsdom doesn't lay out real elements, so the scroll container always measures as 0px and
// @tanstack/react-virtual would compute an empty visible range. This mock bypasses windowing
// entirely and just returns every row, so StreamsTable's actual column/selection/sort markup
// renders and is exercised for real.
vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({count}) => ({
    getVirtualItems: () => Array.from({length: count}, (_, index) => ({index, key: index, start: index * 51, size: 51})),
    getTotalSize: () => count * 51
  })
}));

// Selection/sort live in the store, so they must be observable for the component to re-render.
vi.mock("@/stores", async () => {
  const {extendObservable} = await import("mobx");
  extendObservable(mockStreamListStore, {
    selectedRecords: [],
    statusFilter: [],
    sortStatus: {columnAccessor: "date", direction: "desc"}
  });

  return {
    tenantStore: mockTenantStore,
    settingsStore: mockSettingsStore,
    streamStatusStore: mockStreamStatusStore,
    streamListStore: mockStreamListStore,
    streamModalStore: mockStreamModalStore,
    streamGroupStore: mockStreamGroupStore,
  };
});
// -------------------------------------------------------------------------------

const renderWithProviders = (ui) => {
  return render(
    <MantineProvider>
      <BrowserRouter>
        {ui}
      </BrowserRouter>
    </MantineProvider>
  );
};

describe("Streams Dashboard Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStreamListStore.streamsLoaded = true;
    mockStreamListStore.tableFilter = "";
    mockStreamListStore.selectedRecords = [];
    mockStreamListStore.statusFilter = [];
  });

  it("renders the status summary tiles and the showing count", () => {
    renderWithProviders(<Streams />);

    expect(screen.getByRole("button", {name: /Total Streams/})).toHaveTextContent("1,248");
    expect(screen.getByRole("button", {name: /Running/})).toHaveTextContent("721");
    expect(screen.getByText(`Showing ${Object.keys(mockStreamStatusStore.streams).length} of 1,248 streams`)).toBeInTheDocument();
  });

  it("updates the status filter when a tile is clicked", () => {
    mockStreamListStore.statusFilter = ["running"];
    renderWithProviders(<Streams />);

    fireEvent.click(screen.getByRole("button", {name: /Error/}));

    expect(mockStreamListStore.SetStatusFilter).toHaveBeenCalledWith(["running", "error"]);
  });

  it("should trigger LoadStreamList on mount if streams are not loaded", () => {
    mockStreamListStore.streamsLoaded = false;

    renderWithProviders(<Streams />);

    expect(mockStreamListStore.LoadStreamList).toHaveBeenCalledTimes(1);
  });

  it("should display the records passed from the stream store", async () => {
    renderWithProviders(<Streams />);

    const sportStreamRow = await screen.findByText(/Live Sports News/i);
    const musicStreamRow = await screen.findByText(/Music Festival Feed/i);

    expect(sportStreamRow).toBeInTheDocument();
    expect(musicStreamRow).toBeInTheDocument();
  });

  it("should handle updating the table filter text when typing into search", () => {
    renderWithProviders(<Streams />);

    const searchInput = screen.getByRole("textbox");
    fireEvent.change(searchInput, { target: { value: "Sports" } });

    expect(mockStreamListStore.SetTableFilter).toHaveBeenCalledWith("Sports");
  });

  it("should manage button disabled states conditionally based on record selection", async () => {
    mockStreamListStore.streamsLoaded = true;
    mockStreamStatusStore.streams = {
      "stream-1": { objectId: "123", slug: "stream-1", title: "Live Sports News" },
    };

    renderWithProviders(<Streams />);

    const startButton = screen.getByRole("button", { name: /^start$/i });
    const duplicateButton = screen.getByRole("button", { name: /duplicate/i });

    expect(startButton).toBeDisabled();
    expect(duplicateButton).toBeDisabled();

    const rowCheckbox = await screen.findByRole("checkbox", {name: /select-row-stream-1/i});

    fireEvent.click(rowCheckbox);

    await waitFor(() => {
      expect(startButton).not.toBeDisabled();
      expect(duplicateButton).not.toBeDisabled();
    });
  });

  it("should trigger navigation to creation layout when clicking Create", () => {
    renderWithProviders(<Streams />);

    const createButton = screen.getByRole("button", { name: /create/i });
    fireEvent.click(createButton);

    expect(mockNavigate).toHaveBeenCalledWith("/streams/create");
  });

  it("group row count reflects the members actually shown, not the full group", () => {
    // Group declares 3 streams, but only 2 are present in the current (filtered) list.
    mockStreamStatusStore.streams = {
      "stream-1": { objectId: "111", slug: "stream-1", title: "A", titleId: "grp" },
      "stream-2": { objectId: "222", slug: "stream-2", title: "B", titleId: "grp" },
    };
    mockStreamGroupStore.groups = {
      grp: { titleId: "grp", streamIds: ["111", "222", "333"] },
    };

    renderWithProviders(<Streams />);

    // Group header row renders the titleId + a count badge of the shown members.
    expect(screen.getByText("grp")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.queryByText("3")).not.toBeInTheDocument();

    mockStreamGroupStore.groups = {};
  });
});
