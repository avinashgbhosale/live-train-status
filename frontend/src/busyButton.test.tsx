import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";

import { BusyButton } from "./components/BusyButton";

afterEach(cleanup);

test("a busy button keeps focus and ignores presses", async () => {
  const press = vi.fn();
  const button = (busy: boolean) => (
    <BusyButton busy={busy} onClick={press}>
      Refresh
    </BusyButton>
  );
  const { rerender } = render(button(false));
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  expect(press).toHaveBeenCalledTimes(1);

  rerender(button(true));
  const busy = screen.getByRole("button", { name: "Refresh" });
  expect(busy).toHaveFocus();
  expect(busy).toBeEnabled();
  await userEvent.keyboard("{Enter}");
  expect(press).toHaveBeenCalledTimes(1);
});
