import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import "@/i18n";
import { HeroSearch } from "@/components/landing/HeroSearch";

const Where = () => { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search}</p>; };
const mount = () => render(<MemoryRouter><Routes><Route path="/" element={<HeroSearch />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>);

describe("hero care search", () => {
  it("hands the words and the area to the results page", () => {
    mount();
    fireEvent.change(screen.getByTestId("hero-search-input"), { target: { value: " skin " } });
    const area = screen.getByTestId("hero-search-area") as HTMLSelectElement;
    const value = area.options[1]!.value;
    fireEvent.change(area, { target: { value } });
    fireEvent.click(screen.getByTestId("hero-find-care"));
    expect(screen.getByTestId("where").textContent).toBe(`/search?${new URLSearchParams({ q: "skin", area: value })}`);
  });
  it("opens the plain search when nothing is typed", () => {
    mount();
    fireEvent.click(screen.getByTestId("hero-find-care"));
    expect(screen.getByTestId("where").textContent).toBe("/search");
  });
});
