import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@/i18n";
import { MarketNotLiveBanner } from "@/components/MarketSelector";

const markets = vi.hoisted(() => ({ value: {} as { data?: { code: string; live: boolean }[]; isError?: boolean } }));
vi.mock("@/api/services", () => ({ useMarkets: () => markets.value }));

describe("market not live strip", () => {
  beforeEach(() => localStorage.clear());

  it("holds its space while the list loads, then shows in place", () => {
    markets.value = {};
    const view = render(<MarketNotLiveBanner />);
    expect(screen.getByTestId("market-pending")).toHaveClass("invisible");
    expect(screen.queryByRole("status")).toBeNull();
    markets.value = { data: [{ code: "EG", live: false }] };
    view.rerender(<MarketNotLiveBanner />);
    expect(screen.getByTestId("market-not-live")).not.toHaveClass("invisible");
  });

  it("holds no space once the market was seen live, or when the list cannot be read", () => {
    markets.value = { data: [{ code: "EG", live: true }] };
    render(<MarketNotLiveBanner />).unmount();
    markets.value = {};
    expect(render(<MarketNotLiveBanner />).container).toBeEmptyDOMElement();
    localStorage.clear();
    markets.value = { isError: true };
    expect(render(<MarketNotLiveBanner />).container).toBeEmptyDOMElement();
  });
});
