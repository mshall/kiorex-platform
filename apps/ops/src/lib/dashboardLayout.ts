import type { TFunction } from "i18next";
import { rawApi } from "@/api/client";
import i18n from "@/i18n";
import type { LayoutStore } from "@/brand/cards/dashboard-engine";
import type { DashboardLabels } from "@/brand/cards/Dashboard";

/** Saved arrangements live on the API, keyed by the signed-in person (ADR-112). Nothing is kept in the browser. */
export const apiLayoutStore: LayoutStore = {
  async load(key) {
    const r = await rawApi<{ layout: unknown; revision: string | null }>("GET", `/admin/dashboard-layouts/${key.dashboardId}?context=${key.context}`);
    return r.layout ? { layout: r.layout, revision: r.revision ?? "" } : null;
  },
  save: (key, layout, expected) => rawApi("PUT", `/admin/dashboard-layouts/${key.dashboardId}?context=${key.context}`, { layout, revision: expected }),
};

// Own bundle rather than the shared locale files, so the editor's words travel with it.
const words = {
  en: { edit: "Edit dashboard", save: "Save", cancel: "Cancel", undo: "Undo", reset: "Reset to default", add: "Add cards", search: "Search cards", noneToAdd: "Nothing else to add", loading: "Loading your dashboard", loadFailed: "Your saved layout did not load. The standard layout is shown.", saveFailed: "The layout was not saved. Try again.", conflict: "The layout was changed in another window. The newer one is shown.", changed: "Some cards are no longer available.", widgetFailed: "This card could not be shown.", required: "Always shown", drag: "Drag to reorder", earlier: "Move {{title}} earlier", later: "Move {{title}} later", remove: "Remove {{title}}", size: "Size of {{title}}", moved: "{{title}} moved to position {{position}} of {{of}}", s: "Small", m: "Half", l: "Large", t: "Tall", xl: "Full width", operations: "Operations" },
  ar: { edit: "تعديل اللوحة", save: "حفظ", cancel: "إلغاء", undo: "تراجع", reset: "استعادة الترتيب الافتراضي", add: "إضافة بطاقات", search: "ابحث عن بطاقة", noneToAdd: "لا توجد بطاقات أخرى للإضافة", loading: "جارٍ تحميل لوحتك", loadFailed: "تعذر تحميل ترتيبك المحفوظ، ويُعرض الترتيب الافتراضي.", saveFailed: "لم يتم حفظ الترتيب. حاول مرة أخرى.", conflict: "تم تغيير الترتيب في نافذة أخرى، ويُعرض الأحدث.", changed: "بعض البطاقات لم تعد متاحة.", widgetFailed: "تعذر عرض هذه البطاقة.", required: "تظهر دائماً", drag: "اسحب لإعادة الترتيب", earlier: "قدّم {{title}}", later: "أخّر {{title}}", remove: "أزل {{title}}", size: "حجم {{title}}", moved: "انتقلت {{title}} إلى الموضع {{position}} من {{of}}", s: "صغيرة", m: "نصف", l: "كبيرة", t: "طويلة", xl: "عرض كامل", operations: "التشغيل" },
};
for (const lng of ["en", "ar"] as const) i18n.addResourceBundle(lng, "translation", { dashLayout: words[lng] }, true, true);

export const dashboardLabels = (t: TFunction): DashboardLabels => {
  const w = (key: string, values?: Record<string, unknown>) => String(t(`dashLayout.${key}`, values ?? {}));
  return {
    edit: w("edit"), save: w("save"), cancel: w("cancel"), undo: w("undo"), reset: w("reset"), add: w("add"), search: w("search"), noneToAdd: w("noneToAdd"), loading: w("loading"),
    loadFailed: w("loadFailed"), saveFailed: w("saveFailed"), conflict: w("conflict"), changed: w("changed"), widgetFailed: w("widgetFailed"), required: w("required"), drag: w("drag"),
    earlier: (title) => w("earlier", { title }), later: (title) => w("later", { title }), remove: (title) => w("remove", { title }), size: (title) => w("size", { title }),
    moved: (title, position, of) => w("moved", { title, position, of }),
    sizes: { s: w("s"), m: w("m"), l: w("l"), t: w("t"), xl: w("xl") },
  };
};
