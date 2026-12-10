/* Patient Health Twin workspace around /records/health-twin: overview, body, timeline, care and privacy. Off unless the
   build sets VITE_HEALTH_TWIN_WORKSPACE=1. It reads only the patient's own, already authorized endpoints, one person at
   a time, and shows no score, no estimate and no body location. */
import { type ComponentType, useState } from "react";
import { Link } from "react-router-dom";
import { useFollowUps, useRecordSharing, useVault, type VaultItem } from "@/api/services";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoadingState } from "@/components/states";
import { usePatient } from "@/hooks/usePatient";
import { useRTL } from "@/hooks/useRTL";
import { formatDate } from "@/lib/format";

const TEXT = {
  en: {
    title: "My health", overview: "Overview", body: "Body", timeline: "Timeline", care: "Care", privacy: "Privacy",
    reference: "Reference anatomy. Your records are listed, not marked on the body.", noBody: "The 3D view is not available here. Your records are listed below.",
    records: "Records", latest: "Latest record", none: "No records yet.", failed: "This could not be loaded. It does not mean there is nothing here.",
    incomplete: "Shows only the records in your Kiorex vault. It may not be your full medical history.",
    all: "All", VISIT_SUMMARY: "Visit summaries", PRESCRIPTION: "Prescriptions", LAB_RESULT: "Lab results", UPLOAD: "My uploads",
    open: "Open record", CANCELLED: "Cancelled", SUPERSEDED: "Replaced", CLINIC: "Clinic", LAB: "Lab", PATIENT: "Added by you",
    nextFollowUp: "Next follow-up", noFollowUp: "No follow-up reminders.", doctor: "set by your doctor", you: "set by you",
    selfOnly: "Reminders and sharing are shown for the account holder only.",
    find: "Find care", appointments: "My appointments", pharmacy: "Pharmacy", lab: "Lab tests", services: "All services",
    emergency: "In an emergency, call your local emergency number. This page is not monitored.",
    sharing: "Sharing of your records", shared: "Shared", notShared: "Not shared", manage: "Manage in My records",
    VISIT: "Visit summaries from clinics", PRESCRIPTIONS: "Prescriptions", LAB_RESULTS: "Lab results", SHARE_WITH_OTHER_CLINICS: "Sharing with other clinics",
  },
  ar: {
    title: "صحتي", overview: "نظرة عامة", body: "الجسم", timeline: "السجل الزمني", care: "الرعاية", privacy: "الخصوصية",
    reference: "تشريح مرجعي. سجلاتك معروضة كقائمة وليست محددة على الجسم.", noBody: "العرض ثلاثي الأبعاد غير متاح هنا. سجلاتك معروضة أدناه.",
    records: "السجلات", latest: "أحدث سجل", none: "لا توجد سجلات بعد.", failed: "تعذر التحميل. هذا لا يعني أنه لا يوجد شيء.",
    incomplete: "يعرض فقط السجلات الموجودة في خزنتك على كيوريكس، وقد لا يكون تاريخك الطبي كاملاً.",
    all: "الكل", VISIT_SUMMARY: "ملخصات الزيارات", PRESCRIPTION: "الوصفات", LAB_RESULT: "نتائج التحاليل", UPLOAD: "ملفاتي المرفوعة",
    open: "فتح السجل", CANCELLED: "ملغاة", SUPERSEDED: "مستبدلة", CLINIC: "عيادة", LAB: "معمل", PATIENT: "أضفته أنت",
    nextFollowUp: "المتابعة القادمة", noFollowUp: "لا توجد تذكيرات متابعة.", doctor: "حددها طبيبك", you: "حددتها أنت",
    selfOnly: "التذكيرات والمشاركة تظهر لصاحب الحساب فقط.",
    find: "ابحث عن رعاية", appointments: "مواعيدي", pharmacy: "الصيدلية", lab: "التحاليل", services: "كل الخدمات",
    emergency: "في حالة الطوارئ اتصل برقم الطوارئ المحلي. هذه الصفحة غير مراقبة.",
    sharing: "مشاركة سجلاتك", shared: "تتم المشاركة", notShared: "لا تتم المشاركة", manage: "إدارتها من سجلاتي",
    VISIT: "ملخصات الزيارات من العيادات", PRESCRIPTIONS: "الوصفات", LAB_RESULTS: "نتائج التحاليل", SHARE_WITH_OTHER_CLINICS: "المشاركة مع عيادات أخرى",
  },
};
type Text = typeof TEXT.en;
const KINDS = ["VISIT_SUMMARY", "PRESCRIPTION", "LAB_RESULT", "UPLOAD"] as const;
const dated = (i: VaultItem) => i.signedAt ?? i.createdAt;
const label = (t: Text, key: string) => (t as Record<string, string>)[key] ?? key;

/** One person only: family members are never mixed. */
export const recordsOf = (items: VaultItem[], dependantId: string | undefined) =>
  items.filter((i) => (i.dependantId ?? undefined) === dependantId).sort((a, b) => dated(b).localeCompare(dated(a)));

function RecordRows({ items, t, lang }: { items: VaultItem[]; t: Text; lang: "ar" | "en" }) {
  if (!items.length) return <p className="py-4 text-sm text-muted-foreground">{t.none}</p>;
  return (
    <ul className="space-y-2" data-testid="health-records">
      {items.map((i) => (
        <li key={i.id} className="kx-card flex flex-wrap items-center justify-between gap-2 p-4">
          <div>
            <p className="font-medium">{i.title ?? label(t, i.kind)}</p>
            <p className="text-xs text-muted-foreground">
              {label(t, i.kind)} · {label(t, i.source)} · {formatDate(dated(i), lang)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {i.rxState === "CANCELLED" || i.rxState === "SUPERSEDED" ? <Badge variant="outline">{label(t, i.rxState)}</Badge> : null}
            <Button asChild variant="outline" size="sm">
              <Link to={`/records/${i.id}`}>{t.open}</Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Workspace({ Body }: { Body: ComponentType | null }) {
  const { lang } = useRTL();
  const t = TEXT[lang];
  const { dependantId } = usePatient();
  const vault = useVault();
  const followUps = useFollowUps();
  const sharing = useRecordSharing();
  const [kind, setKind] = useState<(typeof KINDS)[number] | "ALL">("ALL");
  const [webGl] = useState(() => Boolean(document.createElement("canvas").getContext("webgl2")));
  const self = dependantId === undefined;

  if (vault.isPending) return <LoadingState />;
  const items = vault.data ? recordsOf(vault.data.items, dependantId) : [];
  const failed = <p role="alert" className="py-4 text-sm text-destructive">{t.failed}</p>;
  const next = (followUps.data ?? []).filter((f) => f.status !== "CANCELLED").sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl">{t.title}</h1>
      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          {(["overview", "body", "timeline", "care", "privacy"] as const).map((v) => (
            <TabsTrigger key={v} value={v}>{t[v]}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="space-y-3">
          <p className="text-sm text-muted-foreground">{t.incomplete}</p>
          {vault.isError ? failed : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="kx-card p-4">
                <p className="text-sm text-muted-foreground">{t.records}</p>
                <p className="text-2xl" data-testid="health-record-count">{items.length}</p>
                <p className="text-xs text-muted-foreground">{KINDS.map((k) => `${t[k]}: ${items.filter((i) => i.kind === k).length}`).join(" · ")}</p>
              </div>
              <div className="kx-card p-4">
                <p className="text-sm text-muted-foreground">{t.latest}</p>
                <p className="text-lg">{items[0] ? formatDate(dated(items[0]), lang) : t.none}</p>
                {items[0] ? <p className="text-xs text-muted-foreground">{items[0].title ?? label(t, items[0].kind)}</p> : null}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="body" className="space-y-2">
          <p role="status" className="text-sm text-muted-foreground" data-testid="health-twin-mode">{Body && webGl ? t.reference : t.noBody}</p>
          {Body && webGl ? <Body /> : vault.isError ? failed : <RecordRows items={items} t={t} lang={lang} />}
        </TabsContent>

        <TabsContent value="timeline" className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(["ALL", ...KINDS] as const).map((k) => (
              <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k === "ALL" ? t.all : t[k]}
              </Button>
            ))}
          </div>
          {vault.isError ? failed : <RecordRows items={kind === "ALL" ? items : items.filter((i) => i.kind === kind)} t={t} lang={lang} />}
        </TabsContent>

        <TabsContent value="care" className="space-y-3">
          {!self ? <p className="text-sm text-muted-foreground">{t.selfOnly}</p> : followUps.isError ? failed : (
            <div className="kx-card p-4">
              <p className="text-sm text-muted-foreground">{t.nextFollowUp}</p>
              <p data-testid="health-follow-up">{next ? `${formatDate(next.dueAt, lang)} · ${next.source === "DOCTOR" ? t.doctor : t.you}` : t.noFollowUp}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {([["/search", t.find], ["/appointments", t.appointments], ["/pharmacy", t.pharmacy], ["/lab", t.lab], ["/services", t.services]] as const).map(([to, text]) => (
              <Button key={to} asChild variant="outline"><Link to={to}>{text}</Link></Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t.emergency}</p>
        </TabsContent>

        <TabsContent value="privacy" className="space-y-3">
          {!self ? <p className="text-sm text-muted-foreground">{t.selfOnly}</p> : sharing.isError ? failed : (
            <div className="kx-card space-y-2 p-4">
              <p className="font-medium">{t.sharing}</p>
              <ul className="space-y-1 text-sm">
                {(sharing.data?.scopes ?? []).map((s) => (
                  <li key={s.scope} className="flex justify-between gap-2">
                    <span>{s.scope === "VISIT_SUMMARY" ? t.VISIT : label(t, s.scope)}</span>
                    <span>{s.granted ? t.shared : t.notShared}</span>
                  </li>
                ))}
              </ul>
              <Button asChild variant="outline" size="sm"><Link to="/records">{t.manage}</Link></Button>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function HealthWorkspacePage({ Body = null }: { Body?: ComponentType | null }) {
  const { selected, isLoading } = usePatient();
  if (isLoading || !selected) return <LoadingState />;
  // keyed by person: tabs and filters never carry over to the next family member
  return <Workspace key={selected.id} Body={Body} />;
}
