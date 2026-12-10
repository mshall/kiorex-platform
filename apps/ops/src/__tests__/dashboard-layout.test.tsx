import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureApi } from "@/api/client";
import { server } from "@/test/mocks/server";
import i18n from "@/i18n";
import OpsAdminDashboard from "@/pages/dashboards/OpsAdminDashboard";

/** The operations dashboard is arranged by its owner (ADR-112): safety stays, the rest can be removed, and the choice is saved on the API. */
function mount(saved: unknown = null) {
  const puts: Array<{ layout: { instances: Array<{ typeId: string; hidden: boolean }> }; revision: string | null }> = [];
  server.use(
    http.get("*/api/v1/admin/dashboard-layouts/ops-admin", () => HttpResponse.json({ layout: saved, revision: saved ? "1" : null })),
    http.put("*/api/v1/admin/dashboard-layouts/ops-admin", async ({ request }) => { puts.push((await request.json()) as (typeof puts)[number]); return HttpResponse.json({ ok: true, revision: "2" }); }),
    http.get("*/api/v1/admin/*", () => HttpResponse.json([])),
  );
  void i18n.changeLanguage("en"); configureApi({ getToken: async () => "t" });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><OpsAdminDashboard /></MemoryRouter></QueryClientProvider>);
  return puts;
}
const cards = () => [...document.querySelectorAll("[data-testid^='card-']")].map((e) => e.getAttribute("data-testid")).filter((id) => !id!.endsWith("-link"));
const ALL = ["card-trust", "card-safety", "card-outbox", "card-partner-queue", "card-join-requests", "card-shortcuts"];

describe("operations dashboard layout", () => {
  it("shows the cards in their usual order until the person changes it", async () => {
    mount();
    await screen.findByRole("button", { name: "Edit dashboard" });
    expect(cards()).toEqual(ALL);
  });

  it("removes a card and saves; safety cannot be removed", async () => {
    const puts = mount(); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit dashboard" }));
    expect(screen.queryByRole("button", { name: "Remove Safety" })).toBeNull();
    expect(screen.getByText("Always shown")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: /^Remove / })[0]);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].revision).toBeNull();
    expect(puts[0].layout.instances.filter((x) => x.hidden).map((x) => x.typeId)).toEqual(["trust"]);
    expect(cards()).toEqual(ALL.slice(1));
  });

  it("keeps safety on screen even if a stored layout hides it", async () => {
    mount({ schemaVersion: 1, templateId: "ops-admin", templateVersion: 1, dashboardId: "ops-admin", instances: ALL.map((id, i) => ({ instanceId: `${id.slice(5)}-${i + 1}`, typeId: id.slice(5), schemaVersion: 1, size: "m", hidden: true })) });
    await screen.findByRole("button", { name: "Edit dashboard" });
    expect(cards()).toEqual(["card-safety"]);
  });

  it("says so when the saved layout cannot be loaded, and still shows every card", async () => {
    mount();
    server.use(http.get("*/api/v1/admin/dashboard-layouts/ops-admin", () => HttpResponse.json({ code: "X", message: "x" }, { status: 500 })));
    await screen.findByRole("alert", undefined, { timeout: 3000 });
    expect(cards()).toEqual(ALL);
  });
});
