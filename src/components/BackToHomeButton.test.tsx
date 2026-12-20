import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { BackToHomeButton } from "./BackToHomeButton";

function renderButton() {
  return render(
    <MemoryRouter initialEntries={["/gait"]}>
      <Routes>
        <Route path="/" element={<div>Home landing</div>} />
        <Route path="/gait" element={<BackToHomeButton />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("BackToHomeButton", () => {
  it("is labeled Back to Home and is keyboard accessible", async () => {
    const user = userEvent.setup();
    renderButton();

    const link = screen.getByRole("link", { name: "Back to Home" });
    expect(link).toHaveAttribute("href", "/");

    link.focus();
    expect(link).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(screen.getByText("Home landing")).toBeInTheDocument();
  });

  it("navigates to Home when clicked", async () => {
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole("link", { name: "Back to Home" }));
    expect(screen.getByText("Home landing")).toBeInTheDocument();
  });
});
