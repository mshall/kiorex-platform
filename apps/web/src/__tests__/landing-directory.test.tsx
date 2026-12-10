import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import "@/i18n";
import { CareDirectory } from "@/components/landing/CareDirectory";
import { CARE_DIRECTORY } from "@/components/landing/careConfig";
import { ToothIcon } from "@/components/icons/care";

const wrap = (el: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>);

describe("landing service directory", () => {
  it("fails closed: a flagged service is not offered before the control plane says it is on", () => {
    wrap(<CareDirectory />);
    expect(screen.getByTestId("care-doctors")).toHaveAttribute("data-open", "true");
    for (const e of CARE_DIRECTORY.filter((x) => x.flag)) {
      expect(screen.getByTestId(`care-${e.id}`)).toHaveAttribute("data-open", "false");
      expect(screen.getByTestId(`care-${e.id}`)).toHaveAttribute("href", "/services");
    }
  });
  it("takes a future category from configuration alone", () => {
    wrap(<CareDirectory entries={[...CARE_DIRECTORY, { id: "doctors", icon: ToothIcon, to: "/search" }].slice(-1)} />);
    expect(screen.getByTestId("care-doctors")).toHaveAttribute("href", "/search");
  });
});
