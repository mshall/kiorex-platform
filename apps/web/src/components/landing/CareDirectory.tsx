import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { useFlags } from "@/api/hooks";
import { CARE_DIRECTORY, type CareEntry } from "./careConfig";

/** Live flag state for public marketing: true only when the control plane says so. */
export function useLiveFlags() {
  const { data } = useFlags();
  const flags = data?.flags as Record<string, { enabled: boolean }> | undefined;
  return (key: string) => flags?.[key]?.enabled === true;
}

export function CareDirectory({ entries = CARE_DIRECTORY }: { entries?: CareEntry[] }) {
  const { t } = useTranslation();
  const on = useLiveFlags();
  return (
    <ul className="kx-lp-care-grid" data-testid="care-directory">
      {entries.map(({ id, icon: Icon, to, flag, info }) => {
        const open = !flag || on(flag);
        return (
          <li key={id}>
            <Link to={open ? to : (info ?? "/services")} className="kx-lp-care-tile group" data-testid={`care-${id}`} data-open={open}>
              <span className="kx-lp-icon-well kx-lp-icon-well-lg">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-semibold tracking-tight">{t(`lp.care.${id}.title`)}</h3>
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{t(`lp.care.${id}.body`)}</p>
              {!open && <span className="kxm-demo-tag self-start">{t("lp.care.soon")}</span>}
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                {open ? t("lp.care.open") : t("lp.care.status")}
                <ArrowRight className="rtl-flip h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
