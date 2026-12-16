import {describe, it, expect, vi} from "vitest";
import {render, screen} from "@testing-library/react";
import {MantineProvider} from "@mantine/core";
import ConfirmModal from "@/components/confirm-modal/ConfirmModal.jsx";

const renderModal = (props = {}) => render(
  <MantineProvider>
    <ConfirmModal
      show
      title="Start Stream Confirmation"
      message="Are you sure?"
      confirmText="Start Stream"
      ConfirmCallback={vi.fn()}
      CloseCallback={vi.fn()}
      {...props}
    />
  </MantineProvider>
);

describe("ConfirmModal blocked state", () => {
  it("disables confirm and shows the reason and action when blocked", () => {
    renderModal({
      blockedMessage: "Stream status is out of date.",
      blockedAction: <button type="button">Refresh status</button>
    });

    expect(screen.getByText("Stream status is out of date.")).toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Refresh status"})).toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Start Stream"})).toBeDisabled();
  });

  it("enables confirm when not blocked", () => {
    renderModal();

    expect(screen.queryByTestId("confirm-modal-blocked")).not.toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Start Stream"})).toBeEnabled();
  });
});
