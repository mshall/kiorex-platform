import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import "@/i18n";
import en from "@/info/content.en.json";
import ar from "@/info/content.ar.json";
import InfoPage from "@/info/InfoPage";
import { INFO_PAGES } from "@/info/pages";

vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedOut" }) }));

const wrap = (slug: string) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><InfoPage slug={slug} /></MemoryRouter></QueryClientProvider>);

describe("patient information pages", () => {
  it("has words in both languages for every page, and no related link to a missing page", () => {
    const slugs = INFO_PAGES.map((p) => p.slug).sort();
    expect(Object.keys(en.pages).sort()).toEqual(slugs);
    expect(Object.keys(ar.pages).sort()).toEqual(slugs);
    for (const p of INFO_PAGES) for (const r of p.related) expect(slugs).toContain(r);
  });
  it("fails closed: a flagged service reads coming soon and offers no way into it", () => {
    wrap("pharmacy");
    expect(screen.getByTestId("info-state")).toHaveTextContent(/soon|قريب/i);
    expect(screen.queryByTestId("info-continue")).toBeNull();
    expect(screen.getByTestId("info-join")).toHaveAttribute("href", "/join");
  });
  it("sends a visitor to the public doctor search", () => {
    wrap("doctors");
    expect(screen.getByTestId("info-continue")).toHaveAttribute("href", "/search");
  });
  it("walks the surgical journey and names who is responsible", () => {
    wrap("surgery");
    const j = screen.getByTestId("journey-surgery");
    const second = j.querySelectorAll("button")[1]!;
    fireEvent.click(second);
    expect(second).toHaveAttribute("aria-pressed", "true");
    expect(j).toHaveTextContent(ar.extras.surgery.steps[1]!.b);
  });
  it("labels the travel comparison as made up and shows no price", () => {
    wrap("medical-tourism");
    expect(screen.getByTestId("compare-demo")).toHaveTextContent(ar.extras.labels.demo);
    expect(screen.getByTestId("compare-demo").textContent).not.toMatch(/\d{2,}/);
  });
  it("offers every body area from a list, with the figure only as a shortcut", () => {
    wrap("anatomy");
    fireEvent.click(screen.getByTestId("area-mouth"));
    expect(screen.getByTestId("area-detail").querySelector('a[href="/dental"]')).not.toBeNull();
    expect(screen.getByTestId("anatomy").querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(screen.getByTestId("area-back"));
    expect(screen.getByTestId("anatomy").querySelector("svg")).toHaveAttribute("data-side", "back");
  });
});
