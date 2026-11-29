import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import { useSharedView } from "@/api/diagnostics";
import { CardSkeleton, EmptyState } from "@/components/states";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDate } from "@/lib/format";
import { ResultsTable } from "./WalletReportPage";

/** `/wallet/shared/:token`: what a patient chose to share, no login, no patient name. A single uniform "not available" for unknown, expired or ended links. */
export default function SharedWalletPage() {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const { token = "" } = useParams();
  const q = useSharedView(token);
  return (
    <div className="container max-w-3xl space-y-6 py-8" data-testid="shared-wallet-page">
      <meta name="robots" content="noindex,nofollow" />
      <PageHeader title={t("dx.shared.title")} icon={<FileText />} />
      {q.isLoading ? <CardSkeleton rows={2} /> : q.error || !q.data ? <EmptyState title={t("dx.shared.gone")} icon={<FileText />} /> : (
        <>
          <p className="rounded-xl border bg-card p-3 text-sm" data-testid="shared-notice">{t("dx.shared.notice")} {t("dx.shared.until", { date: formatDate(q.data.expiresAt, lang) })}</p>
          {q.data.items.map((r) => (
            <section key={r.id} className="kx-card space-y-3 p-5" data-testid="shared-item">
              <div className="flex flex-wrap items-center gap-2"><StatusChip tone={r.withdrawn ? "danger" : r.verifyStatus === "VERIFIED" ? "success" : "warning"}>{r.withdrawn ? t("dx.wallet.withdrawn") : r.verifyStatus === "VERIFIED" ? t("dx.wallet.verified") : t("dx.wallet.unverified")}</StatusChip>{r.performingLab && <span className="text-sm">{t("dx.wallet.provenance", { lab: r.performingLab.name })}</span>}</div>
              {r.withdrawn ? <p className="text-sm">{t("dx.wallet.withdrawnHint", { reason: t(`dx.wallet.reason.${r.withdrawnReason ?? "OTHER"}`) })}</p> : <ResultsTable results={r.results} lang={lang} />}
            </section>))}
        </>
      )}
    </div>
  );
}
