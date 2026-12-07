import type { RouteLang } from "./langRoute";

/** Open Graph / Twitter / document share copy for the SPA shell. Arabic is the product default (EG). Kept in one place so index.html, share-shells and applyLangHead stay aligned. */
export const SHARE_META: Record<
  RouteLang,
  { title: string; description: string; ogTitle: string; ogDescription: string; imageAlt: string; keywords: string }
> = {
  ar: {
    title: "كيوريكس | احجز طبيبًا موثّقًا ومواعيد حقيقية",
    description:
      "كيوريكس: احجز موعدًا مع طبيب موثّق، شاهد المواعيد الحقيقية من جدول العيادة والسعر قبل الحجز. أطباء وعيادات ومعامل وصيدليات وزيارات فيديو في مكان واحد — مصر والشرق الأوسط.",
    ogTitle: "كيوريكس | طبيب موثّق · موعد حقيقي · السعر قبل الحجز",
    ogDescription:
      "اعثر على أطباء وعيادات موثّقة، شاهد المواعيد المتاحة من جدول العيادة نفسها، واعرف الرسوم قبل أن تحجز. رعاية أوضح للمرضى في مصر.",
    imageAlt: "كيوريكس: أطباء موثّقون، مواعيد حقيقية، والسعر ظاهر مسبقًا",
    keywords:
      "كيوريكس, حجز طبيب, موعد عيادة, طبيب موثّق, مواعيد حقيقية, حجز أونلاين, عيادات مصر, معامل, صيدليات, زيارة فيديو, كيركس",
  },
  en: {
    title: "Kiorex | Book verified doctors with real slots",
    description:
      "Kiorex: find verified doctors and clinics, see real availability from the clinic schedule, and know the fee before you book. Doctors, labs, pharmacies and video visits in one place — Egypt and the Middle East.",
    ogTitle: "Kiorex | Verified doctors · Real slots · Fee upfront",
    ogDescription:
      "Find verified doctors and clinics, see open slots from the clinic’s own schedule, and know the fee before you book. Clearer care booking for patients in Egypt.",
    imageAlt: "Kiorex: verified doctors, real slots, the fee shown upfront",
    keywords:
      "Kiorex, book a doctor, clinic appointment, verified doctor, real availability, online booking, Egypt clinics, labs, pharmacies, video visit, healthcare MENA",
  },
};

export function shareMetaFor(lang: RouteLang) {
  return SHARE_META[lang] ?? SHARE_META.ar;
}
