/**
 * Help assistant, phase one (Depth Master section 12): appointment navigation and onboarding help. The provider is a MOCK: a fixed, reviewed set of topics matched by keywords.
 * Every answer cites its topic and links to a screen that exists. Anything it cannot match is escalated to a person, never guessed. No patient data is read or sent.
 * Mirrors the shared engine `ai-assist` rules (workspace platform/engines/ai-assist.ts): grounded answers, uncertainty to a human, opt-out, manual fallback.
 */
export type Lang = "ar" | "en";
export interface Topic { id: string; keywords: string[]; to: string; ar: { answer: string; link: string }; en: { answer: string; link: string } }
export const TOPICS: readonly Topic[] = [
  { id: "book", keywords: ["book", "appointment", "احجز", "حجز", "موعد"], to: "/search",
    en: { answer: "Search for a doctor or service, choose a free slot, then confirm your booking.", link: "Find a doctor" }, ar: { answer: "ابحث عن طبيب أو خدمة، اختر موعدا متاحا، ثم أكد الحجز.", link: "ابحث عن طبيب" } },
  { id: "my-appointments", keywords: ["cancel", "reschedule", "change", "my appointment", "الغاء", "إلغاء", "تغيير", "مواعيدي"], to: "/appointments",
    en: { answer: "Open your appointments to see, change or cancel a booking. Any fee follows the policy shown on the booking.", link: "My appointments" }, ar: { answer: "افتح مواعيدك لعرض الحجز أو تغييره أو إلغائه. أي رسوم تتبع السياسة المعروضة في الحجز.", link: "مواعيدي" } },
  { id: "provider-join", keywords: ["join", "register my clinic", "onboard", "setup", "انضم", "تسجيل", "عيادتي", "إعداد", "ابدأ"], to: "/join",
    en: { answer: "To join as a provider, start the application, add your facility and professionals, and submit the documents it asks for.", link: "Start an application" }, ar: { answer: "للانضمام كمقدم خدمة، ابدأ الطلب، وأضف منشأتك والأطباء، وارفع المستندات المطلوبة.", link: "ابدأ الطلب" } },
  { id: "contact", keywords: ["help", "support", "problem", "complaint", "مساعدة", "مشكلة", "شكوى", "دعم"], to: "/contact",
    en: { answer: "For a problem with a booking or an account, contact support and we will follow up.", link: "Contact support" }, ar: { answer: "لأي مشكلة في حجز أو حساب، تواصل مع الدعم وسنتابع معك.", link: "تواصل مع الدعم" } },
];
const URGENT = ["chest pain", "can't breathe", "bleeding", "overdose", "ألم في الصدر", "نزيف", "مش قادر اتنفس", "جرعة زائدة"];
const MEDICAL = ["medicine", "dose", "stop taking", "diagnos", "دوا", "جرعة", "تشخيص", "أوقف"];
export type Answer =
  | { kind: "ANSWER"; topicId: string; text: string; link: { to: string; label: string } }
  | { kind: "URGENT"; text: string }
  | { kind: "ESCALATE"; reason: "NO_MATCH" | "MEDICAL_QUESTION"; text: string; link: { to: string; label: string } };
const norm = (s: string) => s.normalize("NFKC").toLowerCase();
export function answer(question: string, lang: Lang): Answer {
  const q = norm(question);
  if (URGENT.some((u) => q.includes(norm(u)))) return { kind: "URGENT", text: lang === "ar" ? "هذه قد تكون حالة طارئة. اتصل بالإسعاف أو توجه لأقرب طوارئ الآن." : "This may be an emergency. Call emergency services or go to the nearest emergency department now." };
  const contact = TOPICS.find((t) => t.id === "contact")!;
  const esc = (reason: "NO_MATCH" | "MEDICAL_QUESTION") => ({ kind: "ESCALATE" as const, reason, text: lang === "ar" ? (reason === "MEDICAL_QUESTION" ? "لا أقدم نصائح طبية. اسأل طبيبك أو تواصل مع الدعم." : "لست متأكدا من الإجابة. تواصل مع الدعم وسيرد عليك أحد الموظفين.") : (reason === "MEDICAL_QUESTION" ? "I cannot give medical advice. Please ask your doctor or contact support." : "I am not sure. Please contact support and a person will reply."), link: { to: contact.to, label: contact[lang].link } });
  if (MEDICAL.some((m) => q.includes(norm(m)))) return esc("MEDICAL_QUESTION");
  const hit = TOPICS.find((t) => t.keywords.some((k) => q.includes(norm(k))));
  return hit ? { kind: "ANSWER", topicId: hit.id, text: hit[lang].answer, link: { to: hit.to, label: hit[lang].link } } : esc("NO_MATCH");
}
export const OPT_OUT_KEY = "kiorly.helpAssistant.optOut";
export const helpAssistantEnabled = (flag: unknown = import.meta.env.VITE_HELP_ASSISTANT): boolean => flag === "1" || flag === "true";
