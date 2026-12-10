import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { useProActions, useProProfile, type ProfileSettings } from "@/api/professional";
import { FormField, PageHeader, StatusBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Gate, Loaded, ProNav, Section } from "./shared";

function Form({ initial, practitionerId, verified }: { initial: ProfileSettings | null; practitionerId: string; verified: boolean }) {
  const { t } = useTranslation();
  const { saveProfile } = useProActions();
  const [f, setF] = useState({ published: initial?.published ?? false, bioEn: initial?.bioEn ?? "", bioAr: initial?.bioAr ?? "", languages: (initial?.languages ?? []).join(", "), showAffiliations: initial?.showAffiliations ?? true });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    saveProfile.mutate({ ...f, languages: f.languages.split(/[,،]/).map((x) => x.trim()).filter(Boolean) }, { onSuccess: () => toast.success(t("pro.saved")), onError: () => toast.error(t("pro.cal.failed")) });
  };
  return (
    <Section title={t("pro.profile.title")}>
      {!verified && <StatusBanner tone="warning">{t("pro.profile.unverified")}</StatusBanner>}
      <form onSubmit={submit} className="space-y-3">
        <FormField label={t("pro.profile.bioAr")}><Textarea dir="rtl" maxLength={1500} value={f.bioAr} onChange={(e) => setF({ ...f, bioAr: e.target.value })} /></FormField>
        <FormField label={t("pro.profile.bioEn")}><Textarea dir="ltr" maxLength={1500} value={f.bioEn} onChange={(e) => setF({ ...f, bioEn: e.target.value })} /></FormField>
        <FormField label={t("pro.profile.languages")} hint={t("pro.profile.languagesHint")}><Input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} /></FormField>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.showAffiliations} onChange={(e) => setF({ ...f, showAffiliations: e.target.checked })} />{t("pro.profile.showAffiliations")}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.published} disabled={!verified} onChange={(e) => setF({ ...f, published: e.target.checked })} data-testid="pro-publish" />{t("pro.profile.publish")}</label>
        <Button type="submit" disabled={saveProfile.isPending} data-testid="pro-profile-save">{t("pro.save")}</Button>
      </form>
      {initial?.published && <Link className="text-sm text-primary underline" to={`/professionals/${practitionerId}`}>{t("pro.profile.view")}</Link>}
    </Section>
  );
}

function Body() {
  const q = useProProfile();
  return <Loaded q={q}>{(d) => <Form initial={d.profile} practitionerId={d.practitionerId} verified={d.verified} />}</Loaded>;
}

export default function ProProfilePage() {
  const { t } = useTranslation();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.nav.profile")} hint={t("pro.profile.hint")} icon={<UserRoundCheck />} />
        <ProNav />
        <Body />
      </div>
    </Gate>
  );
}
