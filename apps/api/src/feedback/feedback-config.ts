/**
 * Patient feedback engine: rating dimensions and tag chips per provider type (contracts 1.64.0). These are DEFAULTS: ops or marketing edit them per type in
 * ReviewTypeConfig (AR and EN), the engine never hard-codes which questions are asked. `overall` is always asked and always required.
 *
 * NEEDS_HUMAN: Arabic wording is a draft for a native-speaker copy review (Egyptian-neutral MSA).
 */

export const PROVIDER_TYPES = ['CLINIC_DOCTOR', 'NURSE', 'PHYSIO', 'PHARMACY', 'LAB', 'RADIOLOGY', 'DENTAL', 'HOSPITAL', 'TRAVEL_AGENCY'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];
export const isProviderType = (v: unknown): v is ProviderType => typeof v === 'string' && (PROVIDER_TYPES as readonly string[]).includes(v);

export interface DimensionDef { key: string; en: string; ar: string; active: boolean; order: number }
export interface TagDef { key: string; en: string; ar: string; tone: 'POSITIVE' | 'NEGATIVE'; active: boolean }
export interface TypeConfig { providerType: ProviderType; version: number; dimensions: DimensionDef[]; tags: TagDef[] }

export const OVERALL: DimensionDef = { key: 'overall', en: 'Overall satisfaction', ar: 'الرضا العام', active: true, order: 0 };

type D = [key: string, en: string, ar: string];
type T = [key: string, en: string, ar: string, tone?: 'NEGATIVE'];
const dims = (...rows: D[]): DimensionDef[] => [OVERALL, ...rows.map(([key, en, ar], i) => ({ key, en, ar, active: true, order: i + 1 }))];
const tags = (...rows: T[]): TagDef[] => rows.map(([key, en, ar, tone]) => ({ key, en, ar, tone: tone ?? 'POSITIVE', active: true }));

const DOCTOR_DIMS: D[] = [
  ['friendliness', 'Friendliness of the doctor', 'لطف الطبيب'],
  ['professionalism', 'Professionalism of the doctor', 'احترافية الطبيب'],
  ['explanation', 'Explained things clearly', 'وضوح الشرح'],
  ['waiting_time', 'Waiting time', 'وقت الانتظار'],
  ['cleanliness', 'Cleanliness', 'النظافة'],
  ['value', 'Value for money', 'القيمة مقابل السعر'],
  ['recommend', 'Would recommend', 'أنصح به'],
];
const COMMON_NEG: T[] = [['long_wait', 'Long wait', 'انتظار طويل', 'NEGATIVE'], ['hard_to_reach', 'Hard to reach', 'صعوبة التواصل', 'NEGATIVE']];

export const DEFAULT_CONFIG: Record<ProviderType, Omit<TypeConfig, 'providerType'>> = {
  CLINIC_DOCTOR: {
    version: 1, dimensions: dims(...DOCTOR_DIMS),
    tags: tags(['on_time', 'On time', 'في الموعد'], ['explained_clearly', 'Explained clearly', 'شرح بوضوح'], ['listened', 'Listened carefully', 'استمع باهتمام'], ['thorough', 'Thorough', 'دقيق'], ['clean_clinic', 'Clean clinic', 'عيادة نظيفة'], ['friendly_staff', 'Friendly staff', 'طاقم ودود'], ['fair_price', 'Fair price', 'سعر مناسب'], ...COMMON_NEG, ['rushed', 'Felt rushed', 'كانت الزيارة مستعجلة', 'NEGATIVE']),
  },
  DENTAL: {
    version: 1, dimensions: dims(...DOCTOR_DIMS.slice(0, 2), ['gentle', 'Gentle, pain managed well', 'لطيف ويراعي الألم'], ...DOCTOR_DIMS.slice(2)),
    tags: tags(['painless', 'Painless', 'بدون ألم'], ['explained_clearly', 'Explained the treatment', 'شرح العلاج'], ['clear_costs', 'Clear costs upfront', 'تكلفة واضحة مسبقًا'], ['on_time', 'On time', 'في الموعد'], ['sterile', 'Spotless and sterile', 'نظيف ومعقم'], ['kids_friendly', 'Great with kids', 'ممتاز مع الأطفال'], ...COMMON_NEG, ['unexpected_cost', 'Unexpected costs', 'تكاليف غير متوقعة', 'NEGATIVE']),
  },
  NURSE: {
    version: 1,
    dimensions: dims(['punctuality', 'Punctuality', 'الالتزام بالموعد'], ['hygiene', 'Hygiene and safety', 'النظافة والسلامة'], ['gentleness', 'Gentle care', 'رفق في الرعاية'], ['professionalism', 'Professionalism', 'الاحترافية'], ['communication', 'Communication', 'التواصل'], ['value', 'Value for money', 'القيمة مقابل السعر'], ['recommend', 'Would recommend', 'أنصح به']),
    tags: tags(['on_time', 'Arrived on time', 'وصل في الموعد'], ['gentle', 'Gentle', 'لطيف'], ['clean_hands', 'Clean and careful', 'نظيف وحريص'], ['explained_clearly', 'Explained clearly', 'شرح بوضوح'], ['respectful', 'Respectful at home', 'محترم في المنزل'], ['late', 'Arrived late', 'تأخر في الوصول', 'NEGATIVE'], ...COMMON_NEG.slice(1)),
  },
  PHYSIO: {
    version: 1,
    dimensions: dims(['friendliness', 'Friendliness', 'اللطف'], ['professionalism', 'Professionalism', 'الاحترافية'], ['explanation', 'Explained exercises clearly', 'وضوح شرح التمارين'], ['progress', 'Progress you felt', 'التحسن الذي شعرت به'], ['punctuality', 'Punctuality', 'الالتزام بالموعد'], ['cleanliness', 'Cleanliness', 'النظافة'], ['value', 'Value for money', 'القيمة مقابل السعر'], ['recommend', 'Would recommend', 'أنصح به']),
    tags: tags(['felt_better', 'Felt better', 'شعرت بتحسن'], ['clear_plan', 'Clear plan', 'خطة واضحة'], ['motivating', 'Motivating', 'محفز'], ['on_time', 'On time', 'في الموعد'], ['good_equipment', 'Good equipment', 'أجهزة جيدة'], ...COMMON_NEG),
  },
  PHARMACY: {
    version: 1,
    dimensions: dims(['availability', 'Medicines available', 'توفر الأدوية'], ['advice', 'Pharmacist advice', 'نصيحة الصيدلي'], ['speed', 'Speed of service or delivery', 'سرعة الخدمة أو التوصيل'], ['accuracy', 'Order accuracy', 'دقة الطلب'], ['packaging', 'Packaging and condition', 'التغليف والحالة'], ['value', 'Value for money', 'القيمة مقابل السعر'], ['recommend', 'Would recommend', 'أنصح به']),
    tags: tags(['fast_delivery', 'Fast delivery', 'توصيل سريع'], ['helpful_pharmacist', 'Helpful pharmacist', 'صيدلي متعاون'], ['all_items', 'Everything in stock', 'كل الأصناف متوفرة'], ['well_packed', 'Well packed', 'تغليف جيد'], ['good_price', 'Good price', 'سعر جيد'], ['missing_items', 'Missing items', 'أصناف ناقصة', 'NEGATIVE'], ['late_delivery', 'Late delivery', 'تأخر التوصيل', 'NEGATIVE']),
  },
  LAB: {
    version: 1,
    dimensions: dims(['collection_comfort', 'Sample collection comfort', 'الراحة أثناء سحب العينة'], ['punctuality', 'On time', 'الالتزام بالموعد'], ['turnaround', 'Result turnaround', 'سرعة ظهور النتائج'], ['hygiene', 'Hygiene and safety', 'النظافة والسلامة'], ['staff_courtesy', 'Staff courtesy', 'لباقة الطاقم'], ['value', 'Value for money', 'القيمة مقابل السعر'], ['recommend', 'Would recommend', 'أنصح به']),
    tags: tags(['painless_draw', 'Painless draw', 'سحب بدون ألم'], ['fast_results', 'Fast results', 'نتائج سريعة'], ['clear_report', 'Clear report', 'تقرير واضح'], ['home_visit_on_time', 'Home visit on time', 'زيارة منزلية في الموعد'], ['clean', 'Very clean', 'نظيف جدًا'], ['delayed_results', 'Delayed results', 'تأخر النتائج', 'NEGATIVE'], ...COMMON_NEG.slice(0, 1)),
  },
  HOSPITAL: {
    version: 1,
    dimensions: dims(['admission', 'Admission and paperwork', 'إجراءات الدخول'], ['communication', 'Communication', 'التواصل'], ['care', 'Care of the staff', 'رعاية الطاقم'], ['cleanliness', 'Cleanliness', 'النظافة'], ['waiting_time', 'Waiting time', 'وقت الانتظار'], ['discharge', 'Discharge instructions', 'وضوح تعليمات الخروج']),
    tags: tags(['clean', 'Very clean', 'نظيف جدًا'], ['caring_staff', 'Caring staff', 'طاقم متعاون'], ['well_organised', 'Well organised', 'تنظيم جيد'], ...COMMON_NEG),
  },
  TRAVEL_AGENCY: {
    version: 1,
    dimensions: dims(['coordination', 'Coordination', 'التنسيق'], ['communication', 'Communication', 'التواصل'], ['travel', 'Travel arrangements', 'ترتيبات السفر'], ['accommodation', 'Accommodation', 'الإقامة'], ['transparency', 'Clear costs', 'وضوح التكلفة'], ['support', 'Support when needed', 'الدعم عند الحاجة']),
    tags: tags(['responsive', 'Responsive', 'سريع الاستجابة'], ['as_promised', 'As agreed', 'كما تم الاتفاق'], ['good_driver', 'Good transfers', 'انتقالات جيدة'], ...COMMON_NEG),
  },
  RADIOLOGY: {
    version: 1,
    dimensions: dims(['comfort', 'Comfort during the scan', 'الراحة أثناء الأشعة'], ['explanation', 'Preparation explained clearly', 'وضوح شرح التحضير'], ['waiting_time', 'Waiting time', 'وقت الانتظار'], ['report_turnaround', 'Report turnaround', 'سرعة التقرير'], ['staff_courtesy', 'Staff courtesy', 'لباقة الطاقم'], ['cleanliness', 'Cleanliness', 'النظافة'], ['value', 'Value for money', 'القيمة مقابل السعر'], ['recommend', 'Would recommend', 'أنصح به']),
    tags: tags(['calm_staff', 'Calm, reassuring staff', 'طاقم هادئ ومطمئن'], ['clear_prep', 'Clear preparation', 'تحضير واضح'], ['fast_report', 'Fast report', 'تقرير سريع'], ['modern_equipment', 'Modern equipment', 'أجهزة حديثة'], ['privacy', 'Respected my privacy', 'احترام الخصوصية'], ...COMMON_NEG, ['late_report', 'Late report', 'تأخر التقرير', 'NEGATIVE']),
  },
};

/** Engine settings and their defaults (ReviewSetting overrides by key). */
export const DEFAULT_SETTINGS = {
  /** Stars of a review whose comment waits for moderation count in the average (true) or only after approval (false). */
  starsCountWhilePending: true,
  /** Listing cards show "New" until a provider has this many counted reviews. */
  newBelowCount: 3,
  /** Bayesian sort: C (prior weight, in reviews) and m (prior mean). */
  bayesPriorCount: 5,
  bayesPriorMean: 4.0,
  /** Patients may edit a review for this many days. */
  editWindowDays: 7,
  /** A published review is held for re-moderation after this many distinct abuse reports. */
  reportHoldThreshold: 3,
  /** A review page shows at most this many reviews per request. */
  pageSize: 10,
} as const;
export type FeedbackSettings = { -readonly [K in keyof typeof DEFAULT_SETTINGS]: (typeof DEFAULT_SETTINGS)[K] extends boolean ? boolean : number };

/** Validate an ops edit of one type's configuration: keys unique and snake_case, overall present and active, labels in both languages. */
export function validateTypeConfig(c: { dimensions: unknown; tags: unknown }): string[] {
  const errs: string[] = [];
  const KEY = /^[a-z][a-z0-9_]{1,39}$/;
  const check = (rows: unknown, what: string) => {
    if (!Array.isArray(rows)) { errs.push(`${what} must be a list`); return []; }
    const keys = new Set<string>();
    rows.forEach((r: any, i) => {
      if (!r || typeof r !== 'object') return errs.push(`${what}[${i}] must be an object`);
      if (!KEY.test(r.key ?? '')) errs.push(`${what}[${i}].key must be snake_case`);
      if (keys.has(r.key)) errs.push(`${what}[${i}].key duplicates ${r.key}`); keys.add(r.key);
      for (const l of ['en', 'ar']) if (typeof r[l] !== 'string' || !r[l].trim() || r[l].length > 60) errs.push(`${what}[${i}].${l} label required (max 60)`);
      if (what === 'tags' && !['POSITIVE', 'NEGATIVE'].includes(r.tone)) errs.push(`tags[${i}].tone must be POSITIVE or NEGATIVE`);
    });
    return rows as any[];
  };
  const d = check(c.dimensions, 'dimensions'); check(c.tags, 'tags');
  if (Array.isArray(d) && !d.some((x) => x?.key === 'overall' && x.active !== false)) errs.push('dimensions must keep overall active');
  if (Array.isArray(d) && d.length > 12) errs.push('at most 12 dimensions');
  if (Array.isArray(c.tags) && (c.tags as unknown[]).length > 20) errs.push('at most 20 tags');
  return errs;
}
