import {describe, it, expect, vi} from "vitest";
import {render, screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MantineProvider} from "@mantine/core";
import StatusSummaryBar from "@/components/table/status-summary-bar/StatusSummaryBar.jsx";

const TILES = [
  {key: "running", label: "Running"},
  {key: "inactive", label: "Inactive"}
];

const renderBar = (props) => {
  const onChange = vi.fn();
  render(
    <MantineProvider>
      <StatusSummaryBar tiles={TILES} counts={{total: 1248, running: 721, inactive: 0}} onChange={onChange} {...props} />
    </MantineProvider>
  );
  return {onChange};
};

const TileButton = label => screen.getByRole("button", {name: new RegExp(label)});

describe("StatusSummaryBar", () => {
  it("renders the total and each tile with formatted counts", () => {
    renderBar();

    expect(TileButton("Total Streams")).toHaveTextContent("1,248");
    expect(TileButton("Running")).toHaveTextContent("721");
    expect(TileButton("Inactive")).toHaveTextContent("0");
  });

  it("marks Total active when nothing is selected", () => {
    renderBar();

    expect(TileButton("Total Streams")).toHaveAttribute("aria-pressed", "true");
    expect(TileButton("Running")).toHaveAttribute("aria-pressed", "false");
  });

  it("marks selected tiles active and Total inactive", () => {
    renderBar({selected: ["running"]});

    expect(TileButton("Total Streams")).toHaveAttribute("aria-pressed", "false");
    expect(TileButton("Running")).toHaveAttribute("aria-pressed", "true");
  });

  it("adds a tile to the selection", async () => {
    const {onChange} = renderBar({selected: ["running"]});

    await userEvent.click(TileButton("Inactive"));

    expect(onChange).toHaveBeenCalledWith(["running", "inactive"]);
  });

  it("removes a selected tile, including the last one", async () => {
    const {onChange} = renderBar({selected: ["running"]});

    await userEvent.click(TileButton("Running"));

    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("clears the selection when Total is clicked", async () => {
    const {onChange} = renderBar({selected: ["running", "inactive"]});

    await userEvent.click(TileButton("Total Streams"));

    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("keeps zero-count tiles clickable", async () => {
    const {onChange} = renderBar();

    await userEvent.click(TileButton("Inactive"));

    expect(onChange).toHaveBeenCalledWith(["inactive"]);
  });

  it("shows skeletons instead of tile counts while loading, but keeps the total", () => {
    renderBar({loading: true});

    expect(screen.getAllByTestId("tile-count-skeleton")).toHaveLength(2);
    expect(TileButton("Total Streams")).toHaveTextContent("1,248");
  });

  it("uses a custom total label", () => {
    renderBar({totalLabel: "Total Outputs"});

    expect(TileButton("Total Outputs")).toBeInTheDocument();
  });
});
