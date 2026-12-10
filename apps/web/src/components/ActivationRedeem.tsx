import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/states";
import { useFamily, useSetConsent } from "@/api/hooks";
import { ApiError } from "@/api/errors";
import { activationRedeemErrorKey, previewActivation, redeemActivation } from "@/api/patientAcquisition";

/** Signed-in step of `/activate/:token`: choose who it is for, give consent, confirm. Never grants clinical access. */
export default function ActivationRedeem({ token }: { token: string }) {
  const { t } = useTranslation();
  const [dependantId, setDependantId] = useState<string | null>(null);
  const family = useFamily();
  const setConsent = useSetConsent();
  const preview = useQuery({
    queryKey: ["patient-acquisition-preview", token, dependantId],
    retry: 0,
    queryFn: () => previewActivation(token, dependantId),
  });
  const confirm = useMutation({ mutationFn: () => redeemActivation(token, dependantId) });

  const failure = confirm.error ?? preview.error;
  const code = failure instanceof ApiError ? failure.code : failure ? "generic" : null;
  const needsConsent = code === "CONSENT_REQUIRED";
  const members = (family.data ?? []).filter((m) => !m.guardianAccessExpired);

  if (confirm.isSuccess) {
    return (
      <div className="space-y-4">
        <p role="status" data-testid="activation-done">{t("acquisition.done")}</p>
        <Button asChild className="w-full"><Link to="/">{t("acquisition.browse")}</Link></Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {members.length > 0 && (
        <label className="block text-start text-sm">
          <span className="mb-1 block font-medium">{t("acquisition.whoLabel")}</span>
          <select
            className="w-full rounded-md border bg-background p-2"
            data-testid="activation-who"
            value={dependantId ?? ""}
            onChange={(e) => { confirm.reset(); setDependantId(e.target.value || null); }}
          >
            <option value="">{t("acquisition.whoMe")}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      )}
      {preview.isLoading && <LoadingState label={t("acquisition.checking")} />}
      {code && !needsConsent && (
        <p role="alert" className="text-sm text-destructive" data-testid="activation-redeem-error">
          {t(`acquisition.error.${activationRedeemErrorKey(code)}`)}
        </p>
      )}
      {needsConsent && (
        <>
          <p className="text-sm text-muted-foreground" data-testid="activation-consent-needed">{t("acquisition.consentNeeded")}</p>
          <Button
            size="lg"
            className="w-full"
            data-testid="activation-consent"
            disabled={setConsent.isPending}
            onClick={() => setConsent.mutate({ type: "marketplace_processing", granted: true }, { onSuccess: () => { confirm.reset(); void preview.refetch(); } })}
          >
            {t("acquisition.consentGrant")}
          </Button>
          {setConsent.isError && <p role="alert" className="text-sm text-destructive">{t("acquisition.error.generic")}</p>}
        </>
      )}
      {preview.isSuccess && !code && (
        <>
          <p className="text-sm text-muted-foreground" data-testid="activation-ready">{t("acquisition.noClinicalAccess")}</p>
          <Button size="lg" className="w-full" data-testid="activation-confirm" disabled={confirm.isPending} onClick={() => confirm.mutate()}>
            {t("acquisition.confirm")}
          </Button>
        </>
      )}
    </div>
  );
}
