// Example figures for the "your health at a glance" chapter. Every number here is invented for illustration: none is a measurement, a result or advice.
type Lang = "en" | "ar";

const walk = (n: number, a: number, b: number, k: number) => Array.from({ length: n }, (_, i) => Math.round(a + (b - a) * (i / (n - 1)) + Math.sin(i * k) * Math.abs(b - a) * 0.09));

const COPY: Record<Lang, { note: string; label: string; ui: Record<string, string>; days: string[]; t: Record<string, string> }> = {
  en: {
    note: "Demo data: example figures, not your health information.", label: "Example health overview",
    ui: { life: "Health", side: "Dashboard side", edit: "Edit", done: "Done", widget: "Widget", remove: "Remove widget", range: "Range", live: "Live", new: "New", now: "now", score: "Score", hour: "h", minute: "m", chart: "chart", asleep: "asleep", stages: "Night" },
    days: Array.from({ length: 30 }, (_, i) => `Day ${i + 1}`),
    t: { g: "Your health at a glance", s: "Example figures", kpi: "Steps today", last: "Last month", vs: "of a 6,000 goal", bal: "Daily balance", bl: "Steady", run: "See why", act: "Activity", sl: "Sleep", wa: "Water", goals: "This week", days: "3 days left", walk: "Walking", water: "Water", rest: "Sleep", med: "Medicines", hr: "Resting heart rate", night: "Last night", aw: "Awake", li: "Light", de: "Deep", re: "REM", al: "Reminders", al1: "Due soon", al1l: "Example only", open: "Open", up: "Updates", p1: "Appointment booked", p1s: "Example · Tuesday", p2: "Result available", p2s: "Example · lab", p3: "Prescription ready", p3s: "Example · pharmacy", p4: "Visit summary", p4s: "Example · shared with you", ins: "A note", dis: "Dismiss", draft: "Ask a question", ask: "Ask about your week…", n1: "You walked on ", n2: " of the last seven days, and slept ", n3: " more than the week before. This is an example, not advice." },
  },
  ar: {
    note: "بيانات تجريبية: أرقام توضيحية وليست معلوماتك الصحية.", label: "نظرة صحية توضيحية",
    ui: { life: "الصحة", side: "جانب اللوحة", edit: "تعديل", done: "تم", widget: "عنصر", remove: "إزالة العنصر", range: "المدى", live: "مباشر", new: "جديد", now: "الآن", score: "الدرجة", hour: "س", minute: "د", chart: "رسم", asleep: "نوم", stages: "الليل" },
    days: Array.from({ length: 30 }, (_, i) => `يوم ${i + 1}`),
    t: { g: "صحتك في نظرة", s: "أرقام توضيحية", kpi: "خطواتك اليوم", last: "الشهر الماضي", vs: "من هدف ٦٬٠٠٠", bal: "توازن اليوم", bl: "مستقر", run: "اعرف السبب", act: "النشاط", sl: "النوم", wa: "الماء", goals: "هذا الأسبوع", days: "تبقى ٣ أيام", walk: "المشي", water: "الماء", rest: "النوم", med: "الأدوية", hr: "نبض الراحة", night: "الليلة الماضية", aw: "يقظة", li: "خفيف", de: "عميق", re: "حركة العين", al: "التذكيرات", al1: "قريبا", al1l: "مثال فقط", open: "فتح", up: "التحديثات", p1: "تم حجز موعد", p1s: "مثال · الثلاثاء", p2: "نتيجة متاحة", p2s: "مثال · مختبر", p3: "وصفة جاهزة", p3s: "مثال · صيدلية", p4: "ملخص الزيارة", p4s: "مثال · مشارك معك", ins: "ملاحظة", dis: "تجاهل", draft: "اطرح سؤالا", ask: "اسأل عن أسبوعك…", n1: "مشيت في ", n2: " من آخر سبعة أيام، ونمت ", n3: " أكثر من الأسبوع السابق. هذا مثال وليس نصيحة." },
  },
};

/** Options for the Twinlit module, one side (the patient's): no switch, no second dataset. */
export function glanceOptions(lang: string, dark = false): Record<string, unknown> {
  const l: Lang = lang === "ar" ? "ar" : "en", c = COPY[l], t = c.t, nf = l === "ar" ? "ar-EG" : "en-US";
  const life = {
    greeting: { title: t.g, sub: t.s },
    kpi: { title: t.kpi, value: 5240, prefix: "", suffix: "", decimals: 0, locale: nf, delta: "87 %", good: true, note: t.vs, series: walk(30, 3800, 5240, 1.3), compare: walk(30, 4200, 4600, 0.9), compareLabel: t.last, labels: c.days, breakdown: [[t.act, "·", "t1"], [t.sl, "·", "blue"], [t.wa, "·", "cyan"]] },
    gauge: { title: t.bal, value: 78, label: t.bl, action: t.run, stats: [[t.act, 70, "%"], [t.sl, 82, "%"], [t.wa, 60, "%"]], status: [[t.med, "✓"], [t.walk, "✓"]] },
    rings: { title: t.goals, badge: t.days, items: [{ label: t.walk, value: 0.87, text: "87%", color: "violet", icon: "Footprints" }, { label: t.water, value: 0.6, text: "6/10", color: "blue", icon: "Droplet" }, { label: t.rest, value: 1.05, text: "105%", color: "cyan", icon: "Moon" }, { label: t.med, value: 0.4, text: "2/5", color: "t3", icon: "Pill" }] },
    range: { title: t.hr, value: 68, unit: "bpm", min: 52, max: 96, decimals: 0, note: t.s },
    alert: { title: t.al, big: "1", unit: t.al1, line: t.al1l, action: t.open },
    feed: { title: t.up, items: [{ icon: "CalendarCheck", color: "t1", title: t.p1, sub: t.p1s }, { icon: "FileText", color: "blue", title: t.p2, sub: t.p2s }, { icon: "Pill", color: "cyan", title: t.p3, sub: t.p3s }, { icon: "ClipboardList", color: "t1", title: t.p4, sub: t.p4s }] },
    insight: { title: t.ins, parts: [t.n1, ["5", "cyan"], t.n2, ["20 " + (l === "ar" ? "دقيقة" : "min"), "blue"], t.n3], actions: [t.draft, t.dis], ask: t.ask },
  };
  const one = (v: unknown) => ({ life: v });
  return {
    single: true, note: c.note, label: c.label, ui: c.ui, scheme: dark ? "dark" : "light", accent: { life: dark ? "#6366F1" : "#3730A3" },
    data: {
      greeting: one(life.greeting), kpi: one(life.kpi), gauge: one(life.gauge), rings: one(life.rings), range: one(life.range), alert: one(life.alert), feed: one(life.feed), insight: one(life.insight),
      sleep: { title: t.night, bed: 450, score: 82, stages: [{ k: t.aw, tone: "t4" }, { k: t.li, tone: "t2" }, { k: t.de, tone: "t1" }, { k: t.re, tone: "t3" }], segs: [[0, 0, 15], [1, 15, 80], [2, 80, 160], [3, 160, 200], [1, 200, 270], [2, 270, 320], [3, 320, 380], [1, 380, 430], [0, 430, 450]] },
    },
  };
}
