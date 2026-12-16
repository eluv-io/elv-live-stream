import {describe, it, expect, vi} from "vitest";
import {render, screen} from "@testing-library/react";
import {MantineProvider} from "@mantine/core";

const mockStatusStore = vi.hoisted(() => ({
  lastStatusRefreshAt: null,
  statusAgeMs: 0,
  isStatusStale: false,
  offline: false,
  loadingStatus: false,
  RefreshStatus: vi.fn()
}));

vi.mock("@/stores/index.ts", () => ({streamStatusStore: mockStatusStore}));

import StatusFreshness from "@/components/status-freshness/StatusFreshness.jsx";

const REFRESHED_AT = new Date(2026, 11, 15, 10, 42, 15).getTime();
const TIME = new Date(REFRESHED_AT).toLocaleTimeString([], {hour: "numeric", minute: "2-digit", second: "2-digit"});

const renderWith = (state) => {
  Object.assign(mockStatusStore, {lastStatusRefreshAt: null, statusAgeMs: 0, isStatusStale: false, offline: false}, state);
  return render(<MantineProvider><StatusFreshness /></MantineProvider>);
};

describe("StatusFreshness", () => {
  it("shows the refresh time without an age while fresh", () => {
    renderWith({lastStatusRefreshAt: REFRESHED_AT, statusAgeMs: 30000});

    expect(screen.getByText(`Status updated ${TIME}`)).toBeInTheDocument();
  });

  it("adds the age once stale", () => {
    renderWith({lastStatusRefreshAt: REFRESHED_AT, statusAgeMs: 5 * 60000, isStatusStale: true});

    expect(screen.getByText(`Status updated ${TIME} (5 min ago)`)).toBeInTheDocument();
  });

  it("shows the last refresh time when offline", () => {
    renderWith({lastStatusRefreshAt: REFRESHED_AT, statusAgeMs: 60000, isStatusStale: true, offline: true});

    expect(screen.getByText(`Offline - status last updated ${TIME} (1 min ago)`)).toBeInTheDocument();
  });

  it("shows a loading label before the first refresh", () => {
    renderWith({});

    expect(screen.getByText("Loading status...")).toBeInTheDocument();
  });
});
