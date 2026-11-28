/**
 * Pure rules of the SECURE delivery of an enrolment code (founder decision 28 Nov 2026). No I/O here: unit tested.
 * The approving super admin sends a single-use link; the lead opens it, proves the phone with a one-time code and sees the enrolment code ONCE.
 * Wording of the two messages and of the page is a draft (template ids carry TODO_NEEDS_HUMAN until copy is approved; EN and AR in code).
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';

export const REVEAL_TTL_MS = 24 * 3_600_000;
export const OTP_TTL_MS = 10 * 60_000;
export const OTP_RESEND_MS = 60_000;
export const MAX_OTP_SENDS = 3;
export const MAX_OTP_FAILS = 5;
export const MAX_FAILS_TOTAL = 8;
export const MAX_LINKS_PER_DAY = 5;

export const LINK_TEMPLATE_ID = 'TODO_NEEDS_HUMAN_lead_enrolment_link';
export const OTP_TEMPLATE_ID = 'TODO_NEEDS_HUMAN_lead_enrolment_otp';

/** 32 random bytes, base64url (43 characters). Only its hash is ever stored. */
export const newToken = (): string => randomBytes(32).toString('base64url');
export const tokenShapeOk = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);
export const hashToken = (t: string): string => createHash('sha256').update(t).digest('hex');

/** Six digits from a CSPRNG (leading zeros kept). */
export const newOtp = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const otpShapeOk = (o: unknown): o is string => typeof o === 'string' && /^[0-9]{6}$/.test(o);
/** The phone code is stored as sha256(tokenHash:otp): useless without the link token, never the code itself. */
export const hashOtp = (tokenHash: string, otp: string): string => createHash('sha256').update(`${tokenHash}:${otp}`).digest('hex');

export type RevealState = 'NOT_SENT' | 'SENT' | 'REVEALED' | 'EXPIRED' | 'REVOKED' | 'LOCKED';

/** What the console shows for the latest link of a draft (never a token, a code or a phone number). */
export function stateOf(r: { status: string; expiresAt: Date } | null, now = new Date()): RevealState {
  if (!r) return 'NOT_SENT';
  if (r.status === 'ACTIVE') return r.expiresAt.getTime() <= now.getTime() ? 'EXPIRED' : 'SENT';
  return r.status as RevealState;
}

type Loc = 'ar' | 'en';
export const linkMessage = (locale: Loc, url: string) => locale === 'ar'
  ? { subject: 'رمز الانضمام إلى كيورلي جاهز', body: `رمز انضمامك إلى كيورلي جاهز. افتح هذا الرابط الآمن خلال 24 ساعة ثم أكد رقم هاتفك برمز نرسله إليك: ${url} . الرابط يعمل مرة واحدة. (نص مبدئي قيد المراجعة)` }
  : { subject: 'Your Kiorly onboarding code is ready', body: `Your Kiorly onboarding code is ready. Open this secure link within 24 hours, then confirm your phone with a code we send you: ${url} . The link works once. (Draft wording under review)` };
export const otpMessage = (locale: Loc, otp: string) => locale === 'ar'
  ? { subject: 'رمز التحقق من كيورلي', body: `رمز التحقق من كيورلي: ${otp}. صالح 10 دقائق. لا تشاركه مع أحد. (نص مبدئي قيد المراجعة)` }
  : { subject: 'Your Kiorly verification code', body: `Your Kiorly verification code is ${otp}. It is valid for 10 minutes. Never share it. (Draft wording under review)` };

/** The sentence a tick on the shared field shows in the console (EN/AR live in the ops console strings). */
export const SECURE_LINK_AUDIT = { sent: 'secure_link_sent', failed: 'secure_link_failed', otpSent: 'otp_sent', revealed: 'revealed', locked: 'locked', expired: 'expired', revoked: 'revoked' } as const;

const STR = {
  en: {
    title: 'Your Kiorly onboarding code', lead: 'Confirm your phone to see your one-time code. It is shown once.', invalid: 'This link cannot be used. Ask your Kiorly contact for a new one.',
    used: 'This link was already used.', expired: 'This link has expired. Ask your Kiorly contact for a new one.', send: 'Send me a verification code', sentTo: 'We sent a 6-digit code to', enter: 'Enter the 6-digit code', show: 'Show my onboarding code',
    code: 'Your onboarding code', once: 'Copy it now. It is shown only once and this link no longer works after you close this page.', copy: 'Copy', copied: 'Copied', wrong: 'That code is not right.', left: 'attempts left',
    tooSoon: 'Please wait a moment before asking for another code.', limit: 'Too many requests. Try again later.', locked: 'Too many wrong codes. This link is closed. Ask your Kiorly contact for a new one.', noMore: 'No more codes can be sent for this link.', failed: 'Something went wrong. Try again.', needCode: 'Ask for a verification code first.', draft: 'Draft wording under review',
  },
  ar: {
    title: 'رمز انضمامك إلى كيورلي', lead: 'أكد رقم هاتفك لترى رمزك لمرة واحدة. يظهر مرة واحدة فقط.', invalid: 'لا يمكن استخدام هذا الرابط. اطلب رابطا جديدا من جهة الاتصال في كيورلي.',
    used: 'تم استخدام هذا الرابط من قبل.', expired: 'انتهت صلاحية هذا الرابط. اطلب رابطا جديدا من جهة الاتصال في كيورلي.', send: 'أرسل لي رمز التحقق', sentTo: 'أرسلنا رمزا من 6 أرقام إلى', enter: 'أدخل الرمز المكون من 6 أرقام', show: 'اعرض رمز الانضمام',
    code: 'رمز الانضمام الخاص بك', once: 'انسخه الآن. يظهر مرة واحدة فقط ولن يعمل هذا الرابط بعد إغلاق الصفحة.', copy: 'نسخ', copied: 'تم النسخ', wrong: 'الرمز غير صحيح.', left: 'محاولات متبقية',
    tooSoon: 'انتظر قليلا قبل طلب رمز آخر.', limit: 'طلبات كثيرة. حاول لاحقا.', locked: 'محاولات خاطئة كثيرة. تم إغلاق هذا الرابط. اطلب رابطا جديدا من جهة الاتصال في كيورلي.', noMore: 'لا يمكن إرسال المزيد من الرموز لهذا الرابط.', failed: 'حدث خطأ. حاول مرة أخرى.', needCode: 'اطلب رمز التحقق أولا.', draft: 'نص مبدئي قيد المراجعة',
  },
} as const;

/**
 * The page behind the link: one self-contained document (no external resource, no framework). The token travels in the URL FRAGMENT, which a browser never sends to a server, so no access
 * log, proxy or referrer ever sees it; the script moves it into the body of its own POST requests and removes it from the address bar. A nonce-based CSP allows exactly this script and style.
 */
export function revealPageHtml(nonce: string): string {
  const js = String.raw`(function(){
var S=${JSON.stringify(STR)};var q=function(i){return document.getElementById(i)};
var lang=(navigator.language||'en').slice(0,2)==='ar'?'ar':'en';var t=S[lang];var tok=(location.hash||'').replace(/^#/,'');
try{history.replaceState(null,'',location.pathname)}catch(e){}
function apply(){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.title=t.title;q('h').textContent=t.title;q('lead').textContent=t.lead;q('send').textContent=t.send;q('otp-l').textContent=t.enter;q('show').textContent=t.show;q('copy').textContent=t.copy;q('once').textContent=t.once;q('draft').textContent=t.draft;q('lang').textContent=lang==='ar'?'English':'العربية'}
function msg(k,x){var m=q('msg');m.textContent=(t[k]||k)+(x?' '+x:'')}
function post(p,b){return fetch(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}).then(function(r){return r.json().then(function(j){return{s:r.status,j:j}},function(){return{s:r.status,j:{}}})})}
function show(id){['s-bad','s-step1','s-step2','s-done'].forEach(function(x){q(x).hidden=x!==id})}
function bad(reason){q('bad-t').textContent=reason==='USED'?t.used:reason==='EXPIRED'?t.expired:t.invalid;show('s-bad')}
function err(r){var c=r.j&&r.j.code;if(c==='RATE_LIMITED')msg('limit');else if(c==='OTP_TOO_SOON')msg('tooSoon');else if(c==='OTP_LIMIT')msg('noMore');else if(c==='OTP_REQUIRED')msg('needCode');else if(c==='LINK_UNAVAILABLE'||c==='LINK_LOCKED')bad(c==='LINK_LOCKED'?'LOCKED':'UNAVAILABLE');else msg('failed')}
var base=location.pathname.replace(/\/$/,'');
function init(){apply();if(!tok){bad('UNAVAILABLE');return}
post(base+'/status',{token:tok}).then(function(r){if(r.s===200&&r.j.valid){q('phone').textContent=r.j.phoneMasked||'';show('s-step1')}else bad(r.j&&r.j.reason)}).catch(function(){msg('failed')})}
q('lang').onclick=function(){lang=lang==='ar'?'en':'ar';t=S[lang];apply()};
q('send').onclick=function(){q('send').disabled=true;post(base+'/code',{token:tok}).then(function(r){q('send').disabled=false;if(r.s===200){q('sent-to').textContent=t.sentTo+' '+(r.j.phoneMasked||'');show('s-step2');msg('','');q('otp').focus()}else err(r)}).catch(function(){q('send').disabled=false;msg('failed')})};
q('show').onclick=function(){var o=q('otp').value.replace(/\D/g,'');if(o.length!==6){msg('enter');return}q('show').disabled=true;post(base+'/reveal',{token:tok,otp:o}).then(function(r){q('show').disabled=false;if(r.s===200&&r.j.code){tok='';q('code').textContent=r.j.code;show('s-done');msg('','')}else if(r.j&&r.j.code==='OTP_INVALID'){msg('wrong',(r.j.attemptsLeft!=null?'('+r.j.attemptsLeft+' '+t.left+')':''))}else err(r)}).catch(function(){q('show').disabled=false;msg('failed')})};
q('copy').onclick=function(){var c=q('code').textContent;try{navigator.clipboard.writeText(c).then(function(){q('copy').textContent=t.copied})}catch(e){}};
q('otp').addEventListener('keydown',function(e){if(e.key==='Enter')q('show').click()});
init()})();`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Kiorly</title>
<style nonce="${nonce}">:root{color-scheme:light dark;--bg:#f4f6fc;--fg:#0f172a;--card:#fff;--line:#cbd5e1;--pri:#3730a3;--prifg:#fff;--mut:#475569}@media(prefers-color-scheme:dark){:root{--bg:#0f172a;--fg:#e2e8f0;--card:#1e293b;--line:#475569;--pri:#818cf8;--prifg:#0f172a;--mut:#cbd5e1}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main{width:100%;max-width:440px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px}
h1{font-size:1.35rem;margin:0 0 8px}p{margin:8px 0}.mut{color:var(--mut);font-size:.9rem}button{min-height:44px;padding:0 18px;border-radius:10px;border:1px solid var(--pri);background:var(--pri);color:var(--prifg);font:inherit;font-weight:600;cursor:pointer}button.alt{background:transparent;color:var(--pri)}button:disabled{opacity:.6;cursor:default}
input{width:100%;min-height:48px;margin:8px 0 12px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--fg);font:inherit;font-size:1.25rem;letter-spacing:.3em;text-align:center}:focus-visible{outline:3px solid var(--pri);outline-offset:2px}
code{display:block;margin:12px 0;padding:14px;border-radius:10px;border:1px dashed var(--pri);font:600 .95rem ui-monospace,Menlo,Consolas,monospace;word-break:break-all;direction:ltr;text-align:left;user-select:all}#msg{min-height:1.5em;color:#b91c1c}@media(prefers-color-scheme:dark){#msg{color:#fca5a5}}.row{display:flex;gap:8px;justify-content:space-between;align-items:center}</style></head>
<body><main aria-live="polite"><div class="row"><h1 id="h">Kiorly</h1><button class="alt" id="lang" type="button">العربية</button></div>
<section id="s-bad" hidden><p id="bad-t"></p></section>
<section id="s-step1" hidden><p id="lead"></p><p class="mut" dir="ltr" id="phone"></p><button id="send" type="button"></button></section>
<section id="s-step2" hidden><p class="mut" id="sent-to"></p><label id="otp-l" for="otp"></label><input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" dir="ltr"><button id="show" type="button"></button></section>
<section id="s-done" hidden><p id="once"></p><code id="code"></code><button class="alt" id="copy" type="button"></button></section>
<p id="msg" role="alert"></p><p class="mut" id="draft"></p></main>
<script nonce="${nonce}">${js}</script></body></html>`;
}
