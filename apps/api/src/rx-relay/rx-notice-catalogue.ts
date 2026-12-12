/**
 * WP6 MSG-01 (spec section 35): the 16 patient and doctor notice types for the digital prescription, as hub templates in Arabic and English.
 * Rules, all enforced by `noticeViolations` and the unit test:
 *  - NO clinical content in the message: no drug name, dose, doctor name, patient name, diagnosis, not even the word "prescription" (same PHI guard as RX_CANCELLED in engagement/templates.ts).
 *    Allowed placeholders: {pharmacy} (business name, only where the patient chose it), {date}, {link}.
 *  - Every notice that points at details carries an AUTHENTICATED deep link (the patient signs in to Kiorly first). No token, no record id in clear in the text.
 *  - Template ids are placeholders (TODO_NEEDS_HUMAN_*): Meta approval, final copy and country wording are NEEDS_HUMAN. Nothing here reads as approved.
 *  - OFF: the catalogue is data only. `rxNoticeCatalogueEnabled()` (env RX_NOTICE_CATALOGUE_V2, default OFF) is the switch a sender must check; nothing is sent from this file.
 * Evidence: BUILT, FIXTURE_TESTED (unit). Not wired into engagement.notify yet: NEEDS_HUMAN to approve copy first, then add the kinds to BaseNotifyKind.
 */
export const RX_NOTICE_TYPES = [
  'RX_ISSUED', 'RX_AVAILABLE', 'RX_PHARMACY_REVIEW_REQUESTED', 'RX_MEDICATION_AVAILABLE', 'RX_MEDICATION_UNAVAILABLE', 'RX_CLARIFICATION_REQUESTED', 'RX_READY_FOR_PICKUP', 'RX_DELIVERY_STATUS',
  'RX_MEDICATION_REMINDER', 'RX_EXPIRING', 'RX_REFILL_AVAILABLE', 'RX_FOLLOW_UP', 'RX_REVOKED_NOTICE', 'RX_REPLACED_NOTICE', 'RX_RECALL_NOTICE', 'DOCTOR_CERTIFICATE_EXPIRING',
] as const;
export type RxNoticeType = (typeof RX_NOTICE_TYPES)[number];
export type RxNoticeAudience = 'PATIENT' | 'DOCTOR';
export type RxNoticeClass = 'TRANSACTIONAL' | 'REMINDER' | 'SECURITY';

export interface RxNoticeTemplate {
  type: RxNoticeType;
  /** Placeholder id. Replaced by the approved id once Meta/the country approves the copy. */
  templateId: string;
  audience: RxNoticeAudience;
  messageClass: RxNoticeClass;
  /** Consent purpose the recipient must have granted (hub applies preferences, rate limits, quiet hours). */
  consentPurpose: 'CARE_UPDATES' | 'MEDICATION_REMINDERS' | 'PROFESSIONAL_ALERTS';
  /** Safety-relevant: bypasses quiet hours (same as RX_CANCELLED). */
  bypassQuiet: boolean;
  en: string;
  ar: string;
  /** Authenticated Kiorly path; the app opens it only after sign-in. */
  deepLink: string;
  status: 'DRAFT_NEEDS_HUMAN';
}

const L = '{link}';
const t = (type: RxNoticeType, audience: RxNoticeAudience, messageClass: RxNoticeClass, consentPurpose: RxNoticeTemplate['consentPurpose'], bypassQuiet: boolean, deepLink: string, en: string, ar: string): RxNoticeTemplate =>
  ({ type, templateId: `TODO_NEEDS_HUMAN_${type.toLowerCase()}`, audience, messageClass, consentPurpose, bypassQuiet, deepLink, en, ar, status: 'DRAFT_NEEDS_HUMAN' });

export const RX_NOTICE_CATALOGUE: Record<RxNoticeType, RxNoticeTemplate> = {
  RX_ISSUED: t('RX_ISSUED', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `You have a new record from your clinic in Kiorly. Sign in to view it: ${L}`, `لديك سجل جديد من عيادتك في كيورلي. سجّل الدخول لعرضه: ${L}`),
  RX_AVAILABLE: t('RX_AVAILABLE', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `A record from your clinic is ready in Kiorly. Sign in to see it: ${L}`, `سجل من عيادتك جاهز في كيورلي. سجّل الدخول لرؤيته: ${L}`),
  RX_PHARMACY_REVIEW_REQUESTED: t('RX_PHARMACY_REVIEW_REQUESTED', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `{pharmacy} is reviewing your record. We will tell you when there is an update: ${L}`, `{pharmacy} تراجع سجلك. سنخبرك عند وجود تحديث: ${L}`),
  RX_MEDICATION_AVAILABLE: t('RX_MEDICATION_AVAILABLE', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `{pharmacy} has an update on availability. Sign in to see it: ${L}`, `لدى {pharmacy} تحديث بشأن التوفر. سجّل الدخول لرؤيته: ${L}`),
  RX_MEDICATION_UNAVAILABLE: t('RX_MEDICATION_UNAVAILABLE', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `{pharmacy} has an update that needs your attention. Sign in to see your options: ${L}`, `لدى {pharmacy} تحديث يحتاج انتباهك. سجّل الدخول لرؤية خياراتك: ${L}`),
  RX_CLARIFICATION_REQUESTED: t('RX_CLARIFICATION_REQUESTED', 'DOCTOR', 'TRANSACTIONAL', 'PROFESSIONAL_ALERTS', false, '/business/clarifications', `A pharmacy asked for a clarification. Sign in to Kiorly for Business to answer: ${L}`, `طلبت صيدلية توضيحاً. سجّل الدخول إلى كيورلي للأعمال للإجابة: ${L}`),
  RX_READY_FOR_PICKUP: t('RX_READY_FOR_PICKUP', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `{pharmacy} says your order is ready. Bring your ID. Details: ${L}`, `تفيد {pharmacy} بأن طلبك جاهز. أحضر هويتك. التفاصيل: ${L}`),
  RX_DELIVERY_STATUS: t('RX_DELIVERY_STATUS', 'PATIENT', 'TRANSACTIONAL', 'CARE_UPDATES', false, '/wallet', `Your delivery has an update. Sign in to follow it: ${L}`, `طلب التوصيل لديك فيه تحديث. سجّل الدخول لمتابعته: ${L}`),
  RX_MEDICATION_REMINDER: t('RX_MEDICATION_REMINDER', 'PATIENT', 'REMINDER', 'MEDICATION_REMINDERS', false, '/wallet/schedule', `Time for your scheduled reminder. Open Kiorly to see it. A reminder never changes your instructions: ${L}`, `حان وقت التذكير المجدول. افتح كيورلي لرؤيته. التذكير لا يغيّر تعليماتك أبداً: ${L}`),
  RX_EXPIRING: t('RX_EXPIRING', 'PATIENT', 'REMINDER', 'CARE_UPDATES', false, '/wallet', `A record in your Kiorly wallet expires on {date}. Sign in to see what you can do: ${L}`, `ينتهي سجل في محفظتك في كيورلي بتاريخ {date}. سجّل الدخول لمعرفة ما يمكنك فعله: ${L}`),
  RX_REFILL_AVAILABLE: t('RX_REFILL_AVAILABLE', 'PATIENT', 'REMINDER', 'CARE_UPDATES', false, '/wallet', `You may be able to ask for a refill. Sign in to check: ${L}`, `قد تتمكن من طلب إعادة صرف. سجّل الدخول للتحقق: ${L}`),
  RX_FOLLOW_UP: t('RX_FOLLOW_UP', 'PATIENT', 'REMINDER', 'CARE_UPDATES', false, '/wallet', `Your clinic suggests a follow-up visit. Sign in to book: ${L}`, `تقترح عيادتك زيارة متابعة. سجّل الدخول للحجز: ${L}`),
  RX_REVOKED_NOTICE: t('RX_REVOKED_NOTICE', 'PATIENT', 'SECURITY', 'CARE_UPDATES', true, '/wallet', `Your clinic withdrew a record in your Kiorly wallet. Do not use it. Sign in for details: ${L}`, `سحبت عيادتك سجلاً في محفظتك في كيورلي. لا تستخدمه. سجّل الدخول للتفاصيل: ${L}`),
  RX_REPLACED_NOTICE: t('RX_REPLACED_NOTICE', 'PATIENT', 'SECURITY', 'CARE_UPDATES', true, '/wallet', `Your clinic replaced a record in your Kiorly wallet with a newer one. Do not use the old one. Sign in for details: ${L}`, `استبدلت عيادتك سجلاً في محفظتك في كيورلي بسجل أحدث. لا تستخدم القديم. سجّل الدخول للتفاصيل: ${L}`),
  RX_RECALL_NOTICE: t('RX_RECALL_NOTICE', 'PATIENT', 'SECURITY', 'CARE_UPDATES', true, '/wallet', `There is a safety notice about something in your Kiorly records. Sign in to read it. Do not stop any treatment before speaking to your clinician or pharmacist: ${L}`, `يوجد إشعار سلامة بخصوص شيء في سجلاتك في كيورلي. سجّل الدخول لقراءته. لا توقف أي علاج قبل استشارة مقدم رعايتك الصحية أو الصيدلي: ${L}`),
  DOCTOR_CERTIFICATE_EXPIRING: t('DOCTOR_CERTIFICATE_EXPIRING', 'DOCTOR', 'SECURITY', 'PROFESSIONAL_ALERTS', true, '/business/signing', `The digital certificate you use to sign expires on {date}. Renew it in Kiorly for Business so you can keep signing: ${L}`, `تنتهي شهادة التوقيع الخاصة بك بتاريخ {date}. جدّدها في كيورلي للأعمال لتواصل التوقيع: ${L}`),
};

/** What must never appear in a notice body. */
const FORBIDDEN_WORDS = /prescri|medicine|drug|dose|dosage|mg\b|tablet|diagnos|doctor|dr\.|patient|وصفة|دواء|أدوية|جرعة|تشخيص|طبيب|مريض/i;
const ALLOWED_PLACEHOLDERS = new Set(['pharmacy', 'date', 'link']);

/** Returns the reasons a copy must not ship; empty means it passes the content rules. */
export function noticeViolations(tpl: Pick<RxNoticeTemplate, 'en' | 'ar' | 'templateId' | 'deepLink' | 'status'>): string[] {
  const out: string[] = [];
  for (const [lang, text] of [['en', tpl.en], ['ar', tpl.ar]] as const) {
    if (FORBIDDEN_WORDS.test(text)) out.push(`${lang}: clinical wording`);
    for (const m of text.matchAll(/\{(\w+)\}/g)) if (!ALLOWED_PLACEHOLDERS.has(m[1]!)) out.push(`${lang}: placeholder {${m[1]}} not allowed`);
    if (/https?:\/\//i.test(text)) out.push(`${lang}: raw URL in text`);
    if (!text.includes('{link}')) out.push(`${lang}: no authenticated deep link`);
    if (/government|approved by|legally|حكومي|معتمد قانون/i.test(text)) out.push(`${lang}: approval claim`);
  }
  if (!tpl.templateId.startsWith('TODO_NEEDS_HUMAN_')) out.push('templateId must stay a NEEDS_HUMAN placeholder until Meta approves');
  if (!tpl.deepLink.startsWith('/')) out.push('deepLink must be an in-app path');
  if (tpl.status !== 'DRAFT_NEEDS_HUMAN') out.push('status');
  return out;
}

/** The deep link the app opens: signed-in only. The sender substitutes {link} with this absolute URL; the app redirects to sign-in first. */
export function authenticatedDeepLink(base: string, path: string, locale: 'ar' | 'en'): string {
  const b = base.replace(/\/+$/, '');
  return `${b}/${locale}/sign-in?next=${encodeURIComponent(path)}`;
}

export function rxNoticeCatalogueEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.RX_NOTICE_CATALOGUE_V2 === 'true';
}

/** Shape the existing WhatsApp registry takes (`NotifySource`), so approval can reuse `exportForSubmission` without code changes. */
export function asNotifySources(): Record<string, { templateId: string; en: string; ar: string; reminder: boolean }> {
  return Object.fromEntries(RX_NOTICE_TYPES.map((k) => { const c = RX_NOTICE_CATALOGUE[k]; return [k, { templateId: c.templateId, en: c.en, ar: c.ar, reminder: c.messageClass === 'REMINDER' }]; }));
}
