import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Card, Stat, Switch } from "./cards/Cards";

const motion = (reduce: boolean) => vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: reduce, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.documentElement.removeAttribute("dir"); document.documentElement.classList.remove("dark"); });

describe("card kit", () => {
  it("shows the final number at once under reduced motion", () => {
    motion(true);
    const frames = vi.fn();
    vi.stubGlobal("requestAnimationFrame", frames);
    const { container } = render(<Stat value={1234} unknownLabel="Not known" />);
    expect(container.textContent).toBe("1,234");
    expect(frames).not.toHaveBeenCalled();
  });

  it("keeps the final value as the DOM text while the visible digits count", () => {
    motion(false);
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const { container } = render(<Stat value={40} unknownLabel="Not known" />);
    expect(container.textContent).toBe("40");
    expect(container.querySelector(".kc-count")).toHaveAttribute("data-v", "0");
    act(() => frames.shift()!(0));
    act(() => frames.shift()!(5000));
    expect(container.querySelector(".kc-count")).toBeNull();
  });

  it("never turns an unknown value into zero", () => {
    motion(true);
    const { container } = render(<Stat value={null} unit="EGP" unknownLabel="Not known" />);
    expect(container.textContent).toBe("—Not known");
  });

  it("gives safety content no entrance", () => {
    const { container } = render(<><Card critical>a</Card><Card>b</Card></>);
    const [critical, normal] = Array.from(container.querySelectorAll("section"));
    expect(critical).toHaveClass("kc-static");
    expect(critical).not.toHaveClass("kc-enter");
    expect(normal).toHaveClass("kc-enter");
  });

  it("renders the same markup in RTL and dark: direction and theme come from the root, never from a card", () => {
    motion(true);
    const ltr = render(<Card><Switch checked label="x" onChange={() => {}} /></Card>).container.innerHTML;
    document.documentElement.dir = "rtl";
    document.documentElement.classList.add("dark");
    const rtl = render(<Card><Switch checked label="x" onChange={() => {}} /></Card>).container.innerHTML;
    expect(rtl).toBe(ltr);
    expect(screen.getAllByRole("switch")[0]).toHaveAttribute("aria-checked", "true");
  });
});
