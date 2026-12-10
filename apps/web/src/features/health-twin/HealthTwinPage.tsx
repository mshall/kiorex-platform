/* Health Twin 3D (shared engine E51) over the patient's record vault. Registered only when VITE_HEALTH_TWIN=1. */
import manifest from "@kiorex/health-twin/assets/sagitta-classic-v1.nowasm.manifest.json";
// The WebAssembly-free variant: the site CSP does not allow 'wasm-unsafe-eval' and is not loosened for it.
import glbUrl from "@kiorex/health-twin/assets/sagitta-classic-v1.nowasm.glb?url";
import type { ModelManifest } from "@kiorex/health-twin/contracts";
import { resolveAssets } from "@kiorex/health-twin/core";
import { AnatomyExplorer, BRAIN_ASSET_NOWASM, brainPlugin, catalogPlugins, createSpecialtyRegistry, modelFromSnapshots, SDK_VERSION, specialtyFlag } from "@kiorex/health-twin/react";
import "@kiorex/health-twin/styles.css";
import { useMemo, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useVault } from "@/api/services";
import { LoadingState } from "@/components/states";
import { usePatient } from "@/hooks/usePatient";
import { useRTL } from "@/hooks/useRTL";
import { vaultSnapshot } from "./vaultSnapshot";

const classic = manifest as unknown as ModelManifest;

// Specialty modules are off unless listed here at build time, e.g. "brain,cardiology". Generic anatomy only: no
// patient imaging is passed to them.
const SPECIALTY_FLAGS = String(import.meta.env.VITE_HEALTH_TWIN_SPECIALTIES ?? "")
  .split(",")
  .filter(Boolean)
  .map((id) => specialtyFlag(id));
const registry = createSpecialtyRegistry();
[brainPlugin(() => () => {}), ...catalogPlugins(() => () => {})].forEach((p) => registry.register(p));
const environment = { coreVersion: SDK_VERSION, enabledFlags: SPECIALTY_FLAGS, permissions: [] };
const assets = `${import.meta.env.BASE_URL}health-twin/`;

const watchTheme = (notify: () => void) => {
  const o = new MutationObserver(notify);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => o.disconnect();
};
const readTheme = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

export default function HealthTwinPage() {
  const navigate = useNavigate();
  const { lang } = useRTL();
  const theme = useSyncExternalStore(watchTheme, readTheme, () => "light" as const);
  const { selected, dependantId, isLoading } = usePatient();
  const vault = useVault();
  const asset = useMemo(() => resolveAssets(classic, { classic: glbUrl }, window.location.href), []);
  const model = useMemo(() => {
    if (!selected || vault.isPending) return null;
    const snapshot = vaultSnapshot({ person: selected, dependantId, items: vault.data?.items, locale: lang, now: new Date().toISOString() });
    return modelFromSnapshots([snapshot], asset.manifest, lang);
  }, [selected, dependantId, vault.data, vault.isPending, lang, asset]);

  if (isLoading || !model || !selected) return <LoadingState />;
  return (
    <div className="flex flex-col" style={{ height: "calc(100dvh - 8rem)", minHeight: 560 }}>
      <div className="min-h-0 flex-1">
        <AnatomyExplorer
        contextKey={selected.id}
        registry={registry}
        environment={environment}
        specialtyBaseUrl={`${assets}specialties/`}
        brain={{ assetBaseUrl: `${assets}models/`, asset: BRAIN_ASSET_NOWASM }}
        body={{
          manifest: asset.manifest,
          assetBaseUrl: asset.assetBaseUrl,
          model,
          config: { locale: lang, theme },
          actions: { onBack: () => navigate("/records") },
        }}
      />
      </div>
      <p className="px-3 py-1 text-xs opacity-70" dir="ltr">
        Anatomy: BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International.
      </p>
    </div>
  );
}
