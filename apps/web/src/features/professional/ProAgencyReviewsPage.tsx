import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Star } from "lucide-react";
import { PageHeader } from "@/components/kit";
import { ProviderReviews } from "./ProviderReviews";
import { Gate } from "./shared";

export default function ProAgencyReviewsPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.reviews.title")} icon={<Star />} />
        <ProviderReviews type="TRAVEL_AGENCY" id={id} />
      </div>
    </Gate>
  );
}
