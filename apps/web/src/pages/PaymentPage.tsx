import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, CreditCard } from "lucide-react";
import { PageHeader } from "@/components/kit";
import { PaymentPanel } from "@/components/pay/PaymentPanel";

/** `/payments/:id`: one own payment (Kiorly Pay, WS5). A provider sends the payer back here with `?returned=1`; that only changes the wording, never the state. */
export default function PaymentPage() {
  const { id = "" } = useParams();
  const [sp] = useSearchParams();
  const { t, i18n } = useTranslation();
  const Back = i18n.language.startsWith("ar") ? ArrowRight : ArrowLeft;
  return (
    <div className="mx-auto max-w-2xl space-y-5" data-testid="payment-page">
      <Link to="/account/payments" className="inline-flex min-h-11 items-center gap-1 text-sm text-ocean"><Back className="h-4 w-4" aria-hidden="true" />{t("pay.accountTitle")}</Link>
      <PageHeader title={t("pay.title")} icon={<CreditCard />} />
      <PaymentPanel paymentId={id} returned={sp.get("returned") === "1"} />
    </div>
  );
}
