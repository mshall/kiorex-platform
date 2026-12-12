import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { answer, helpAssistantEnabled, TOPICS } from "./helpAnswers";
import { HelpAssistant } from "./HelpAssistant";

describe("help assistant answers (mock provider)", () => {
  it("answers booking and onboarding questions in English and Arabic from a cited topic with a real link", () => {
    for (const [q, lang, id] of [["How do I book an appointment?", "en", "book"], ["ازاي احجز موعد؟", "ar", "book"], ["I want to join with my clinic", "en", "provider-join"], ["عاوز أنضم وأبدأ الإعداد", "ar", "provider-join"], ["how do I cancel", "en", "my-appointments"]] as const) {
      const a = answer(q, lang); expect(a.kind).toBe("ANSWER"); if (a.kind === "ANSWER") { expect(a.topicId).toBe(id); expect(TOPICS.some((t) => t.to === a.link.to)).toBe(true); }
    }
  });
  it("escalates what it cannot match, refuses medical advice and flags an emergency", () => {
    expect(answer("what is the weather", "en")).toMatchObject({ kind: "ESCALATE", reason: "NO_MATCH" });
    expect(answer("should I stop taking my medicine", "en")).toMatchObject({ kind: "ESCALATE", reason: "MEDICAL_QUESTION" });
    expect(answer("أوقف الدوا ولا لأ", "ar")).toMatchObject({ kind: "ESCALATE", reason: "MEDICAL_QUESTION" });
    expect(answer("chest pain, book me", "en").kind).toBe("URGENT");
  });
  it("is off by default, renders nothing when off, and shows the manual links when on", () => {
    expect(helpAssistantEnabled(undefined)).toBe(false); expect(helpAssistantEnabled("1")).toBe(true);
    expect(renderToStaticMarkup(createElement(HelpAssistant, { enabled: false }))).toBe("");
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(HelpAssistant, { enabled: true })));
    expect(html).toContain('data-testid="help-assistant"'); expect(html).toContain('href="/search"'); expect(html).toContain('href="/contact"');
  });
});
