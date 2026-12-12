import { useTranslation } from "react-i18next";
import { deploymentLabel } from "@/lib/deployment-mode";

/** Persistent label for investor-demo and internal-test builds (VITE_DEPLOYMENT_MODE). No close button by design. */
export function DeploymentModeBanner(props: { mode?: string }) {
  const mode = props.mode ?? (import.meta.env.VITE_DEPLOYMENT_MODE as string | undefined);
  const { i18n } = useTranslation();
  const text = deploymentLabel(mode, i18n.language ?? "en");
  if (!text) return null;
  return (
    <div role="status" data-testid="deployment-mode-banner" dir="auto" className="sticky top-0 z-50 w-full bg-amber-100 px-3 py-1 text-center text-xs font-medium text-amber-950">
      {text}
    </div>
  );
}
