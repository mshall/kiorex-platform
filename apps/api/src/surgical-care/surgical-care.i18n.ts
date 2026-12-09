/** Section headings of the role workspaces. */
export const WORKSPACE_LABELS = {
  en: { title: 'Surgical case', milestones: 'Milestones', quotations: 'Quotations', payments: 'Payments', facility: 'Facility booking', travel: 'Travel and accommodation', evidence: 'Clinical evidence', emergency: 'Kiorex is not an emergency service. Call local emergency services when needed.' },
  ar: { title: 'حالة جراحية', milestones: 'مراحل الرحلة', quotations: 'عروض الأسعار', payments: 'المدفوعات', facility: 'حجز المنشأة', travel: 'السفر والإقامة', evidence: 'الأدلة السريرية', emergency: 'كيوركس ليست خدمة طوارئ. اتصل بخدمات الطوارئ المحلية عند الحاجة.' },
} as const;

/** Display names for the state codes shown in the workspaces; an unmapped code is shown as is. */
export const WORKSPACE_STATES: Record<'en' | 'ar', Record<string, string>> = { en: {}, ar: {} };
const STATES: Array<[string, string, string]> = [
  ['INQUIRY_CREATED', 'Inquiry received', 'تم استلام الطلب'],
  ['UNDER_MEDICAL_REVIEW', 'Under medical review', 'قيد المراجعة الطبية'],
  ['MEDICAL_READINESS_PENDING', 'Medical readiness pending', 'في انتظار الجاهزية الطبية'],
  ['PROCEDURE_CONFIRMED', 'Procedure confirmed', 'تم تأكيد الإجراء'],
  ['PRE_OPERATIVE_PHASE', 'Before the procedure', 'مرحلة ما قبل العملية'],
  ['PROCEDURE_IN_PROGRESS', 'Procedure in progress', 'العملية جارية'],
  ['PROCEDURE_COMPLETED', 'Procedure completed', 'اكتملت العملية'],
  ['NOT_STARTED', 'Not started', 'لم تبدأ'],
  ['NOT_REQUIRED', 'Not required', 'غير مطلوب'],
  ['PENDING', 'Pending', 'قيد الانتظار'],
  ['APPROVED', 'Approved', 'معتمد'],
  ['PARTIAL', 'Partly paid', 'مدفوع جزئياً'],
  ['SETTLED', 'Paid', 'مدفوع'],
  ['REFUNDED', 'Refunded', 'مُسترد'],
  ['PARTIALLY_REFUNDED', 'Partly refunded', 'مُسترد جزئياً'],
  ['SUCCEEDED', 'Received', 'تم الاستلام'],
  ['FAILED', 'Failed', 'فشل'],
  ['DISPUTED', 'Disputed', 'متنازع عليه'],
  ['CHARGEBACK', 'Charged back', 'تم رد المبلغ من البنك'],
  ['DISCREPANCY', 'Needs review', 'يحتاج إلى مراجعة'],
  ['HOLD', 'Held', 'محجوز مؤقتاً'],
  ['CONFIRMED', 'Confirmed', 'مؤكد'],
  ['EXPIRED', 'Expired', 'منتهي'],
  ['CANCELLED', 'Cancelled', 'ملغى'],
  ['REQUESTED', 'Requested', 'مطلوب'],
  ['ISSUED', 'Issued', 'صادر'],
  ['ACCEPTED', 'Accepted', 'مقبول'],
  ['WITHDRAWN', 'Withdrawn', 'مسحوب'],
  ['SUPERSEDED', 'Replaced', 'تم استبداله'],
  ['VERIFIED', 'Verified', 'تم التحقق'],
  ['REVOKED', 'Revoked', 'ملغى الاعتماد'],
  ['DOWNGRADED', 'Downgraded', 'تم تخفيض الصلاحية'],
  ['INVALIDATED', 'No longer valid', 'لم يعد صالحاً'],
  ['ACCOMMODATION', 'Accommodation', 'الإقامة'],
  ['TRANSPORT', 'Transport', 'النقل'],
];
for (const [code, en, ar] of STATES) { WORKSPACE_STATES.en[code] = en; WORKSPACE_STATES.ar[code] = ar; }
