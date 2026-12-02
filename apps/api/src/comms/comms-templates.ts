/**
 * ADR-101 template registry (brief A, part 1). Key `<product prefix>.<name>` (clinic, pharmacy, lab, radiology, dental, kiorex), versioned, EN and AR text, declared typed variables. Products send the key and
 * typed variables, never text. Bodies here are neutral operational wording (no clinical content, no prices); a maker-checker table for templates edited by
 * ops is a follow-up (see Docs/CHANNEL_CONFIGURATION.md). WhatsApp uses its approved template mapping through the hub; the text below is the body.
 */
export type CommsVarType = 'date' | 'time' | 'datetime' | 'money' | 'orgName' | 'professionalName' | 'code' | 'linkToken' | 'count';
export interface CommsTemplate {
  key: string; version: number; purposes: readonly string[]; variables: Readonly<Record<string, CommsVarType>>; required: readonly string[];
  text: { en: string; ar: string }; subject: { en: string; ar: string };
}

const t = (key: string, purposes: string[], variables: Record<string, CommsVarType>, required: string[], en: string, ar: string, subjectEn: string, subjectAr: string): CommsTemplate =>
  ({ key, version: 1, purposes, variables, required, text: { en, ar }, subject: { en: subjectEn, ar: subjectAr } });

/** Template key prefix per product (the contract key pattern has no hyphen): `clinic.appointment_reminder`. */
export const TEMPLATE_PREFIX: Readonly<Record<string, string>> = { kiorex: 'kiorex', 'kiorly-clinic': 'clinic', 'kiorly-pharmacy': 'pharmacy', 'kiorly-lab': 'lab', 'kiorly-radiology': 'radiology', 'kiorly-dental': 'dental' };
const PRODUCTS = Object.values(TEMPLATE_PREFIX);
const perProduct = (name: string, purposes: string[], variables: Record<string, CommsVarType>, required: string[], en: string, ar: string, sEn: string, sAr: string) =>
  PRODUCTS.map((p) => t(`${p}.${name}`, purposes, variables, required, en, ar, sEn, sAr));

export const COMMS_TEMPLATES: readonly CommsTemplate[] = [
  ...perProduct('otp', ['OTP'], { code: 'code' }, ['code'], 'Your verification code is {code}. Do not share it with anyone.', 'رمز التحقق الخاص بك هو {code}. لا تشاركه مع أحد.', 'Your verification code', 'رمز التحقق'),
  ...perProduct('account_security', ['ACCOUNT_SECURITY'], { at: 'datetime' }, [], 'A security change was made to your account{at? on {at}}. If this was not you, contact support.', 'تم إجراء تغيير أمني على حسابك{at? في {at}}. إذا لم تكن أنت، تواصل مع الدعم.', 'Account security notice', 'تنبيه أمني للحساب'),
  ...perProduct('appointment_confirmation', ['APPOINTMENT_CONFIRMATION'], { orgName: 'orgName', professionalName: 'professionalName', date: 'date', time: 'time' }, ['orgName', 'date', 'time'], 'Your appointment at {orgName}{professionalName? with {professionalName}} is confirmed for {date} at {time}.', 'تم تأكيد موعدك في {orgName}{professionalName? مع {professionalName}} يوم {date} الساعة {time}.', 'Appointment confirmed', 'تأكيد الموعد'),
  ...perProduct('appointment_reminder', ['APPOINTMENT_REMINDER'], { orgName: 'orgName', professionalName: 'professionalName', date: 'date', time: 'time' }, ['orgName', 'date', 'time'], 'Reminder: your appointment at {orgName}{professionalName? with {professionalName}} is on {date} at {time}.', 'تذكير: موعدك في {orgName}{professionalName? مع {professionalName}} يوم {date} الساعة {time}.', 'Appointment reminder', 'تذكير بالموعد'),
  ...perProduct('appointment_change', ['APPOINTMENT_CHANGE'], { orgName: 'orgName', date: 'date', time: 'time' }, ['orgName'], 'Your appointment at {orgName} has changed{date? to {date}}{time? at {time}}. Open the app for details.', 'تم تغيير موعدك في {orgName}{date? إلى {date}}{time? الساعة {time}}. افتح التطبيق للتفاصيل.', 'Appointment changed', 'تغيير الموعد'),
  ...perProduct('waitlist_offer', ['WAITLIST_OFFER'], { orgName: 'orgName', date: 'date', time: 'time' }, ['orgName', 'date', 'time'], 'A time opened at {orgName} on {date} at {time}. Open the app to take it.', 'توفر موعد في {orgName} يوم {date} الساعة {time}. افتح التطبيق لحجزه.', 'A time opened up', 'توفر موعد'),
  ...perProduct('result_ready', ['RESULT_READY'], { orgName: 'orgName' }, ['orgName'], 'A result from {orgName} is ready. Open the app to view it securely.', 'نتيجة من {orgName} جاهزة. افتح التطبيق لعرضها بأمان.', 'Your result is ready', 'نتيجتك جاهزة'),
  ...perProduct('order_update', ['ORDER_UPDATE'], { orgName: 'orgName' }, ['orgName'], 'Your order with {orgName} has an update. Open the app for details.', 'يوجد تحديث على طلبك لدى {orgName}. افتح التطبيق للتفاصيل.', 'Order update', 'تحديث الطلب'),
  ...perProduct('prescription_update', ['PRESCRIPTION_UPDATE'], { orgName: 'orgName' }, ['orgName'], 'There is an update about your prescription with {orgName}. Open the app for details.', 'يوجد تحديث بخصوص الوصفة لدى {orgName}. افتح التطبيق للتفاصيل.', 'Prescription update', 'تحديث الوصفة'),
  ...perProduct('safety_alert', ['SAFETY_ALERT'], { orgName: 'orgName', count: 'count' }, ['orgName'], 'Urgent: {orgName} needs your attention now. Open the dashboard.', 'عاجل: {orgName} يحتاج انتباهك الآن. افتح لوحة التحكم.', 'Urgent alert', 'تنبيه عاجل'),
  ...perProduct('staff_alert', ['STAFF_ALERT'], { orgName: 'orgName', count: 'count' }, ['orgName'], '{orgName}: you have {count} item(s) waiting.', '{orgName}: لديك {count} عنصر بانتظارك.', 'Items waiting', 'عناصر بانتظارك'),
  ...perProduct('receipt', ['RECEIPT'], { orgName: 'orgName', money: 'money', date: 'date' }, ['orgName', 'money'], 'Receipt from {orgName}: {money}{date? on {date}}. Thank you.', 'إيصال من {orgName}: {money}{date? بتاريخ {date}}. شكرًا لك.', 'Your receipt', 'الإيصال'),
  ...perProduct('payment_reminder', ['PAYMENT_REMINDER'], { orgName: 'orgName', money: 'money', date: 'date' }, ['orgName'], 'Reminder from {orgName}: a payment{money? of {money}} is due{date? on {date}}.', 'تذكير من {orgName}: يستحق دفع{money? مبلغ {money}}{date? بتاريخ {date}}.', 'Payment reminder', 'تذكير بالدفع'),
  ...perProduct('recall_reminder', ['RECALL_REMINDER'], { orgName: 'orgName' }, ['orgName'], 'It is time for your check-up at {orgName}. Book in the app.', 'حان وقت المتابعة في {orgName}. احجز من التطبيق.', 'Time for a check-up', 'موعد المتابعة'),
  ...perProduct('report_delivery', ['REPORT_DELIVERY'], { orgName: 'orgName', date: 'date' }, ['orgName'], 'Your report for {orgName} is ready{date? ({date})}.', 'تقريرك الخاص بـ {orgName} جاهز{date? ({date})}.', 'Your report is ready', 'تقريرك جاهز'),
];

export const templateOf = (key: string): CommsTemplate | undefined => COMMS_TEMPLATES.find((x) => x.key === key);

/** `{name}` substitutes; `{name? text}` is emitted only when the variable is present. */
export function render(tpl: CommsTemplate, locale: 'en' | 'ar', vars: Record<string, string | number>): { text: string; subject: string } {
  const sub = (s: string) => s.replace(/\{(\w+)\?\s?([^{}]*(?:\{\w+\}[^{}]*)*)\}/g, (_, n: string, inner: string) => (vars[n] !== undefined && vars[n] !== '' ? ` ${inner}`.replace(/^\s+/, ' ') : '')).replace(/\{(\w+)\}/g, (_, n: string) => String(vars[n] ?? ''));
  return { text: sub(tpl.text[locale]).replace(/\s+([.,])/g, '$1').replace(/\s{2,}/g, ' ').trim(), subject: tpl.subject[locale] };
}

/** Variables check: missing required, undeclared, or a value that does not fit its type. */
export function checkVariables(tpl: CommsTemplate, vars: Record<string, unknown>): { code?: 'TEMPLATE_VARIABLE_MISSING' | 'TEMPLATE_VARIABLE_NOT_ALLOWED'; paths: string[] } {
  const extra = Object.keys(vars).filter((k) => !(k in tpl.variables));
  if (extra.length) return { code: 'TEMPLATE_VARIABLE_NOT_ALLOWED', paths: extra.map((k) => `/variables/${k}`) };
  const missing = tpl.required.filter((k) => vars[k] === undefined || vars[k] === '');
  if (missing.length) return { code: 'TEMPLATE_VARIABLE_MISSING', paths: missing.map((k) => `/variables/${k}`) };
  const bad = Object.entries(vars).filter(([k, v]) => {
    const ty = tpl.variables[k];
    if (ty === 'count') return typeof v !== 'number' && !/^\d{1,6}$/.test(String(v));
    if (ty === 'code') return !/^[0-9A-Za-z]{4,10}$/.test(String(v));
    if (ty === 'linkToken') return !/^[A-Za-z0-9_-]{8,128}$/.test(String(v));
    return typeof v !== 'string' && typeof v !== 'number';
  });
  return bad.length ? { code: 'TEMPLATE_VARIABLE_NOT_ALLOWED', paths: bad.map(([k]) => `/variables/${k}`) } : { paths: [] };
}
