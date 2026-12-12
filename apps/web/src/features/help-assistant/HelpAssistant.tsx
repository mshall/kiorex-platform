import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { answer, helpAssistantEnabled, OPT_OUT_KEY, TOPICS, type Answer, type Lang } from "./helpAnswers";

const T = {
  en: { title: "Help assistant", note: "Automated help from a fixed set of topics. It cannot see your records and gives no medical advice.", ask: "Ask a question", send: "Ask", optOut: "Turn off the assistant", optIn: "Turn the assistant back on", off: "The assistant is off. Use these links instead.", manual: "Go straight to", source: "Source topic" },
  ar: { title: "مساعد المساعدة", note: "مساعدة آلية من مجموعة مواضيع ثابتة. لا يطّلع على سجلاتك ولا يقدم نصيحة طبية.", ask: "اكتب سؤالك", send: "اسأل", optOut: "إيقاف المساعد", optIn: "إعادة تشغيل المساعد", off: "المساعد متوقف. استخدم هذه الروابط بدلا منه.", manual: "اذهب مباشرة إلى", source: "الموضوع المصدر" },
} as const;
const read = () => { try { return window.localStorage.getItem(OPT_OUT_KEY) === "1"; } catch { return false; } };

/** Behind VITE_HELP_ASSISTANT=1 (off by default). Mock provider, no network, no personal data. Opt-out is kept on this device; the manual links always show. */
export function HelpAssistant({ enabled = helpAssistantEnabled() }: { enabled?: boolean }) {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language?.startsWith("ar") ? "ar" : "en";
  const t = T[lang];
  const [out, setOut] = useState(read);
  const [q, setQ] = useState("");
  const [a, setA] = useState<Answer | null>(null);
  if (!enabled) return null;
  const toggle = () => { const next = !out; setOut(next); setA(null); try { window.localStorage.setItem(OPT_OUT_KEY, next ? "1" : "0"); } catch { /* the choice still applies to this visit */ } };
  return (
    <section aria-labelledby="help-assistant" className="space-y-4 rounded-2xl border p-5" data-testid="help-assistant" dir="auto">
      <h2 id="help-assistant" className="text-lg font-semibold">{t.title}</h2>
      <p className="text-sm text-muted-foreground">{t.note}</p>
      {out ? (
        <p role="status">{t.off}</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) setA(answer(q, lang)); }} className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="help-q">{t.ask}</label>
          <input id="help-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder={t.ask} className="min-h-11 flex-1 rounded-xl border px-3" />
          <button type="submit" className="min-h-11 rounded-xl border px-4 font-medium">{t.send}</button>
        </form>
      )}
      <div aria-live="polite" data-testid="help-answer">
        {a && <p role={a.kind === "URGENT" ? "alert" : undefined}>{a.text}{" "}{"link" in a && <Link className="underline" to={a.link.to}>{a.link.label}</Link>}{a.kind === "ANSWER" && <span className="block text-xs text-muted-foreground">{t.source}: {a.topicId}</span>}</p>}
      </div>
      <nav aria-label={t.manual} className="flex flex-wrap gap-3 text-sm">
        <span>{t.manual}:</span>
        {TOPICS.map((x) => <Link key={x.id} className="underline" to={x.to}>{x[lang].link}</Link>)}
      </nav>
      <button type="button" onClick={toggle} className="text-sm underline">{out ? t.optIn : t.optOut}</button>
    </section>
  );
}
