import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppLayout } from "./AppLayout";

function renderApp(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppLayout>
        <Routes>
          <Route path="/" element={<h1>Clinical Gait & Hand Analysis</h1>} />
          <Route path="/index" element={<h1>Clinical Gait & Hand Analysis</h1>} />
          <Route path="/gait" element={<h1>Gait & Balance Analysis</h1>} />
          <Route path="/hand" element={<h1>Hand Movement Analysis</h1>} />
          <Route path="/analysis" element={<h1>Gait & Balance Analysis</h1>} />
          <Route path="/freemocap" element={<h1>FreeMoCap 3D Tracking</h1>} />
        </Routes>
      </AppLayout>
    </MemoryRouter>,
  );
}

describe("AppLayout Back to Home", () => {
  it("hides the Back to Home button on the Home view", () => {
    renderApp("/");
    expect(screen.queryByRole("link", { name: "Back to Home" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Clinical Gait & Hand Analysis" })).toBeInTheDocument();
  });

  it("hides the Back to Home button on /index", () => {
    renderApp("/index");
    expect(screen.queryByRole("link", { name: "Back to Home" })).not.toBeInTheDocument();
  });

  it.each(["/gait", "/hand", "/analysis", "/freemocap"])(
    "shows the Back to Home button on %s",
    (path) => {
      renderApp(path);
      expect(screen.getByRole("link", { name: "Back to Home" })).toBeVisible();
    },
  );

  it("navigates from a subpage back to Home and then hides the button", async () => {
    const user = userEvent.setup();
    renderApp("/gait");

    expect(screen.getByRole("heading", { name: "Gait & Balance Analysis" })).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back to Home" }));

    expect(screen.getByRole("heading", { name: "Clinical Gait & Hand Analysis" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Back to Home" })).not.toBeInTheDocument();
  });
});
