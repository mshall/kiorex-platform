import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import "./rtl.css";
import ar from "./locales/ar.json";
import en from "./locales/en.json";
import referralAr from "./referral.ar.json";
import corporateAr from "./corporate.ar.json";
import corporateEn from "./corporate.en.json";
import loyaltyAr from "./loyalty.ar.json";
import dxAr from "./diagnostics.ar.json";
import dxEn from "./diagnostics.en.json";
import rxcAr from "./rxChoice.ar.json";
import rxcEn from "./rxChoice.en.json";
import rxwAr from "./rxWallet.ar.json";
import rxwEn from "./rxWallet.en.json";
import passportAr from "./passport.ar.json";
import passportEn from "./passport.en.json";
import loyaltyEn from "./loyalty.en.json";
import referralEn from "./referral.en.json";
import continuityAr from "./continuity.ar.json";
import continuityEn from "./continuity.en.json";
import careAr from "./care.ar.json";
import careEn from "./care.en.json";
import sponsoredAr from "./sponsored.ar.json";
import sponsoredEn from "./sponsored.en.json";
import lpAr from "./lp.ar.json";
import lpEn from "./lp.en.json";
import obAr from "./ob.ar.json";
import obEn from "./ob.en.json";
import fbAr from "./feedback.ar.json";
import fbEn from "./feedback.en.json";
import applyAr from "./apply.ar.json";
import applyEn from "./apply.en.json";
import relAr from "./reliability.ar.json";
import relEn from "./reliability.en.json";
import careHubAr from "./careHub.ar.json";
import careHubEn from "./careHub.en.json";
import raAr from "./revenueAssurance.ar.json";
import raEn from "./revenueAssurance.en.json";
import mtAr from "./medicalTravel.ar.json";
import mtEn from "./medicalTravel.en.json";
import proAr from "./pro.ar.json";
import proEn from "./pro.en.json";
import idnAr from "./identity.ar.json";
import idnEn from "./identity.en.json";
import srAr from "./searchDepth.ar.json";
import srEn from "./searchDepth.en.json";
import { initialLang, storeLang, toRouteLang } from "./langRoute";

export const SUPPORTED = ["ar", "en"] as const;
export type Lang = (typeof SUPPORTED)[number];

export const isRTL = (language: string) => language.startsWith("ar");

export const setDocumentDirection = (language: string) => {
  if (typeof document === "undefined") return;
  document.documentElement.dir = isRTL(language) ? "rtl" : "ltr";
  document.documentElement.lang = language.startsWith("ar") ? "ar" : "en";
};

// Arabic is the default (KX-19, founder 29 Nov 2026): the language comes from the URL prefix (/ar, /en), else the stored choice, else Arabic. Accept-Language is never consulted.
void i18n
  .use(initReactI18next)
  .init({
    resources: { ar: { translation: { ...ar, sr: srAr, referral: referralAr, sponsored: sponsoredAr, continuity: continuityAr, care: careAr, corporate: corporateAr, loyalty: loyaltyAr, dx: dxAr, rxc: rxcAr, rxw: rxwAr, passport: passportAr, lp: lpAr, fb: fbAr, apply: applyAr, rel: relAr, careHub: careHubAr, pro: proAr, idn: idnAr, mt: { ...mtAr, error: { ...mtAr.error, ...idnAr.errors } }, ra: raAr, entry: obAr.entry, welcome: obAr.welcome, home: { ...ar.home, ...obAr.home } } }, en: { translation: { ...en, sr: srEn, referral: referralEn, sponsored: sponsoredEn, continuity: continuityEn, care: careEn, corporate: corporateEn, loyalty: loyaltyEn, dx: dxEn, rxc: rxcEn, rxw: rxwEn, passport: passportEn, lp: lpEn, fb: fbEn, apply: applyEn, rel: relEn, careHub: careHubEn, pro: proEn, idn: idnEn, mt: { ...mtEn, error: { ...mtEn.error, ...idnEn.errors } }, ra: raEn, entry: obEn.entry, welcome: obEn.welcome, home: { ...en.home, ...obEn.home } } } }, // GRW-P2-B3: namespace referral.* in its own files
    lng: initialLang(),
    fallbackLng: "ar",
    supportedLngs: SUPPORTED as unknown as string[],
    interpolation: { escapeValue: false },
    returnNull: false,
  });

i18n.on("languageChanged", (l) => { setDocumentDirection(l); storeLang(toRouteLang(l)); }); // the choice persists (localStorage + cookie, both guarded)
setDocumentDirection(i18n.language ?? "ar");

export default i18n;
