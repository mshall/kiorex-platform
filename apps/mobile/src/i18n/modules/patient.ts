// Patient app strings for notifications, insurance, urgent care, surgery and medical travel.
export const en = {
  inbox: {
    title: "Notifications", empty: "No notifications yet", emptyHint: "Booking, result and order updates appear here.", new: "New", open: "Open", markRead: "Mark as read", prefs: "How we reach you",
    safety: "Urgent safety notices may still be sent.",
    kind: { BOOKING_CONFIRMED: "Booking confirmed", REMINDER_24H: "Appointment tomorrow", REMINDER_2H: "Appointment soon", WAITLIST_OFFER: "A slot is available", RECORD_SHARED: "A record was shared", FOLLOW_UP_DUE: "Follow-up due", LAB_RESULT_RELEASED: "A result is ready", PHARMACY_ORDER_READY: "Order ready", PHARMACY_ORDER_OUT_FOR_DELIVERY: "Order on the way", TELEMEDICINE_STARTING: "Video visit starting", OTHER: "Update" },
    channel: { PUSH: "App notifications", WHATSAPP: "WhatsApp", SMS: "Text message", EMAIL: "Email" },
  },
  insurance: {
    title: "Insurance", disclaimer: "Adding a card records what you tell us. It is not confirmation of cover or approval by the insurer.", empty: "No insurance added yet.", primary: "Main", verified: "Confirmed by the insurer", notVerified: "Not confirmed by the insurer",
    add: "Add insurance", insurer: "Insurance company", plan: "Plan (optional)", memberNumber: "Member number (we keep the last 4 digits)", save: "Save", saved: "Insurance saved", remove: "Remove",
    relationship: { SELF: "Me", SPOUSE: "Spouse", CHILD: "Child", OTHER: "Other" },
  },
  urgent: { title: "Urgent care", notDispatch: "Booking in this app is not an emergency service and does not send help.", find: "Find a doctor or clinic", tele: "Video consultation", maps: "Hospitals near me (opens maps)", mapsQuery: "emergency hospital near me" },
  surgery: {
    title: "Surgery", caseTitle: "My surgery case", offersTitle: "Treatment packages", hint: "See which verified surgeons operate at which hospitals, then ask the hospital to confirm.", travelOffers: "Medical travel packages", chooseProcedure: "Choose a procedure",
    noProcedures: "No procedures are published yet.", noCombinations: "No verified surgeon and hospital for this procedure yet.", indicative: "Indicative only: {{from}} to {{to}}", noPrice: "No price published",
    ask: "Ask the hospital", askConfirm: "Send a request for {{surgeon}} at {{facility}}? This is not a confirmed booking.", myRequests: "My requests", noRequests: "You have no requests.", notConfirmed: "A request is confirmed only when the hospital accepts it.",
    confirm: "Confirm", sent: "Done", emergency: "If this is an emergency, call your local emergency number now.", journey: "Stage", readiness: "Medical readiness", consent: "Clinical consent recorded", yes: "Yes", no: "No",
    quotations: "Quotations", noQuotes: "No quotation yet.", accept: "Accept quotation", acceptConfirm: "Accepting agrees the price and terms. It does not confirm you are medically ready.", decline: "Decline", declineConfirm: "Decline this quotation?",
    travel: "Travel", complication: "Report a problem after surgery", complicationConfirm: "This alerts the care team. In an emergency call the emergency number instead.", quoteNotConsent: "A quotation or payment is not medical consent or clearance.",
    offersHint: "Packages offered by verified medical tourism companies. The company is responsible for travel and stay.", tab: { packages: "Packages", requests: "My requests" }, country: "Your country code (2 letters)", noPackages: "No packages are published yet.",
    validTo: "Price valid until {{date}}", included: "Included: {{list}}", excluded: "Not included: {{list}}", cancellation: "Cancellation: {{terms}}", refund: "Refunds: {{terms}}", askOffer: "Ask for an offer", askOfferConfirm: "Send your request to {{company}}?",
    disclosure: "Different companies can offer the same surgeon and hospital at different prices.", coordination: "The company asks your permission to request: {{service}}", agree: "Allow", agreeConfirm: "The provider will be able to see this request.",
    withdraw: "Withdraw request", acceptNote: "Accepting opens your surgery case. The hospital still confirms.", docs: { share: "Share a document", stop: "Stop sharing", consent: "Share this document with this company for 90 days?", none: "Upload a document in Records first." },
    status: { REQUESTED: "Waiting for hospital", ACCEPTED: "Accepted", DECLINED: "Declined", OPEN: "Sent", QUOTED: "Quotation received", ISSUED: "Offered", REJECTED: "Declined", CANCELLED: "Withdrawn", EXPIRED: "Expired" },
    kind: { PROCEDURE: "Procedure", DIAGNOSTICS: "Tests", HOSPITAL_STAY: "Hospital stay", AIRPORT_RECEPTION: "Airport reception", ACCOMMODATION: "Accommodation", TRANSPORT: "Transport", INTERPRETER: "Interpreter", COMPANION: "Companion", COORDINATOR: "Coordinator", RECOVERY: "Recovery", RETURN_JOURNEY: "Return journey", POST_RETURN: "After return", OTHER: "Other" },
    error: { COMBINATION_NOT_ELIGIBLE: "This surgeon is no longer bookable at this hospital." },
  },
};
export const ar: typeof en = {
  inbox: {
    title: "الإشعارات", empty: "لا توجد إشعارات بعد", emptyHint: "تظهر هنا تحديثات الحجز والنتائج والطلبات.", new: "جديد", open: "فتح", markRead: "تحديد كمقروء", prefs: "كيف نتواصل معك",
    safety: "قد تُرسل تنبيهات السلامة العاجلة رغم ذلك.",
    kind: { BOOKING_CONFIRMED: "تم تأكيد الحجز", REMINDER_24H: "موعدك غدًا", REMINDER_2H: "موعدك قريبًا", WAITLIST_OFFER: "يتوفر موعد", RECORD_SHARED: "تمت مشاركة سجل", FOLLOW_UP_DUE: "حان موعد المتابعة", LAB_RESULT_RELEASED: "نتيجة جاهزة", PHARMACY_ORDER_READY: "طلبك جاهز", PHARMACY_ORDER_OUT_FOR_DELIVERY: "طلبك في الطريق", TELEMEDICINE_STARTING: "تبدأ الزيارة المرئية", OTHER: "تحديث" },
    channel: { PUSH: "إشعارات التطبيق", WHATSAPP: "واتساب", SMS: "رسالة نصية", EMAIL: "البريد الإلكتروني" },
  },
  insurance: {
    title: "التأمين", disclaimer: "إضافة البطاقة تسجّل ما تذكره لنا فقط، وليست تأكيدًا للتغطية أو موافقة من شركة التأمين.", empty: "لم تُضف تأمينًا بعد.", primary: "الأساسي", verified: "مؤكد من شركة التأمين", notVerified: "غير مؤكد من شركة التأمين",
    add: "إضافة تأمين", insurer: "شركة التأمين", plan: "الخطة (اختياري)", memberNumber: "رقم العضوية (نحتفظ بآخر ٤ أرقام)", save: "حفظ", saved: "تم حفظ التأمين", remove: "إزالة",
    relationship: { SELF: "أنا", SPOUSE: "الزوج/الزوجة", CHILD: "ابن/ابنة", OTHER: "آخر" },
  },
  urgent: { title: "الرعاية العاجلة", notDispatch: "الحجز في هذا التطبيق ليس خدمة طوارئ ولا يرسل المساعدة.", find: "ابحث عن طبيب أو عيادة", tele: "استشارة مرئية", maps: "مستشفيات قريبة (يفتح الخرائط)", mapsQuery: "مستشفى طوارئ بالقرب مني" },
  surgery: {
    title: "الجراحة", caseTitle: "حالتي الجراحية", offersTitle: "باقات العلاج", hint: "تعرّف على الجراحين المعتمدين والمستشفيات التي يعملون بها، ثم اطلب تأكيد المستشفى.", travelOffers: "باقات السياحة العلاجية", chooseProcedure: "اختر العملية",
    noProcedures: "لا توجد عمليات منشورة بعد.", noCombinations: "لا يوجد جراح ومستشفى معتمدان لهذه العملية بعد.", indicative: "سعر استرشادي فقط: من {{from}} إلى {{to}}", noPrice: "لا يوجد سعر منشور",
    ask: "اطلب من المستشفى", askConfirm: "إرسال طلب إلى {{surgeon}} في {{facility}}؟ هذا ليس حجزًا مؤكدًا.", myRequests: "طلباتي", noRequests: "لا توجد طلبات.", notConfirmed: "لا يتأكد الطلب إلا بعد قبول المستشفى.",
    confirm: "تأكيد", sent: "تم", emergency: "إذا كانت حالة طارئة فاتصل برقم الطوارئ المحلي الآن.", journey: "المرحلة", readiness: "الجاهزية الطبية", consent: "تم تسجيل الموافقة الطبية", yes: "نعم", no: "لا",
    quotations: "عروض الأسعار", noQuotes: "لا يوجد عرض سعر بعد.", accept: "قبول العرض", acceptConfirm: "القبول يعني الموافقة على السعر والشروط، ولا يعني أنك جاهز طبيًا.", decline: "رفض", declineConfirm: "رفض هذا العرض؟",
    travel: "السفر", complication: "الإبلاغ عن مشكلة بعد العملية", complicationConfirm: "سيتم تنبيه فريق الرعاية. في الطوارئ اتصل برقم الطوارئ.", quoteNotConsent: "عرض السعر أو الدفع ليس موافقة أو تصريحًا طبيًا.",
    offersHint: "باقات من شركات سياحة علاجية معتمدة. الشركة مسؤولة عن السفر والإقامة.", tab: { packages: "الباقات", requests: "طلباتي" }, country: "رمز بلدك (حرفان)", noPackages: "لا توجد باقات منشورة بعد.",
    validTo: "السعر سارٍ حتى {{date}}", included: "يشمل: {{list}}", excluded: "لا يشمل: {{list}}", cancellation: "الإلغاء: {{terms}}", refund: "الاسترداد: {{terms}}", askOffer: "اطلب عرضًا", askOfferConfirm: "إرسال طلبك إلى {{company}}؟",
    disclosure: "قد تقدم شركات مختلفة الجراح والمستشفى نفسيهما بأسعار مختلفة.", coordination: "تطلب الشركة إذنك لطلب: {{service}}", agree: "أوافق", agreeConfirm: "سيتمكن مقدم الخدمة من رؤية هذا الطلب.",
    withdraw: "سحب الطلب", acceptNote: "القبول يفتح حالتك الجراحية، ويبقى تأكيد المستشفى مطلوبًا.", docs: { share: "مشاركة مستند", stop: "إيقاف المشاركة", consent: "مشاركة هذا المستند مع الشركة لمدة ٩٠ يومًا؟", none: "ارفع مستندًا في السجلات أولًا." },
    status: { REQUESTED: "بانتظار المستشفى", ACCEPTED: "مقبول", DECLINED: "مرفوض", OPEN: "تم الإرسال", QUOTED: "وصل عرض السعر", ISSUED: "معروض", REJECTED: "مرفوض", CANCELLED: "مسحوب", EXPIRED: "منتهي" },
    kind: { PROCEDURE: "العملية", DIAGNOSTICS: "الفحوصات", HOSPITAL_STAY: "الإقامة بالمستشفى", AIRPORT_RECEPTION: "الاستقبال بالمطار", ACCOMMODATION: "الإقامة", TRANSPORT: "الانتقالات", INTERPRETER: "مترجم", COMPANION: "مرافق", COORDINATOR: "منسق", RECOVERY: "التعافي", RETURN_JOURNEY: "رحلة العودة", POST_RETURN: "بعد العودة", OTHER: "أخرى" },
    error: { COMBINATION_NOT_ELIGIBLE: "لم يعد هذا الجراح متاحًا في هذا المستشفى." },
  },
};
