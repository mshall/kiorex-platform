import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import HealthWorkspacePage, { recordsOf } from "@/features/health-workspace/HealthWorkspacePage";
import type { VaultItem } from "@/api/services";
import { server } from "@/test/mocks/server";
import { renderApp } from "@/test/utils";

const item = (id: string, dependantId: string | null, title: string) =>
  ({ id, dependantId, title, kind: "LAB_RESULT", source: "LAB", signedAt: null, createdAt: "2026-02-01T00:00:00Z", rxState: null }) as unknown as VaultItem;

describe("health workspace", () => {
  it("keeps each person's records apart", () => {
    const items = [item("a", null, "mine"), item("b", "dep-1", "theirs")];
    expect(recordsOf(items, undefined).map((i) => i.id)).toEqual(["a"]);
    expect(recordsOf(items, "dep-1").map((i) => i.id)).toEqual(["b"]);
    expect(recordsOf(items, "dep-2")).toEqual([]);
  });

  it("shows the account holder's records only and says the body is not marked or available", async () => {
    server.use(http.get("*/api/v1/me/vault", () => HttpResponse.json({ items: [item("a", null, "Synthetic mine"), item("b", "dep-1", "Synthetic theirs")], readOnly: false })));
    renderApp(<HealthWorkspacePage />, { lang: "en" });
    await waitFor(() => expect(screen.getByTestId("health-record-count").textContent).toBe("1"));
    await userEvent.click(screen.getByRole("tab", { name: "Timeline" }));
    expect(screen.getByText("Synthetic mine")).toBeTruthy();
    expect(screen.queryByText("Synthetic theirs")).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: "Body" }));
    expect(screen.getByTestId("health-twin-mode").textContent).toMatch(/3D view is not available/);
  });

  it("a failed load is an error, never an empty record", async () => {
    server.use(http.get("*/api/v1/me/vault", () => HttpResponse.json({ message: "no" }, { status: 500 })));
    renderApp(<HealthWorkspacePage />, { lang: "en" });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/does not mean/), { timeout: 5000 });
    expect(screen.queryByTestId("health-record-count")).toBeNull();
  });
});
