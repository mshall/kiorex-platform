/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** Build id baked in by vite.config.ts (commit sha in CI); compared with /build-id.json by the new-version banner. */
  readonly VITE_BUILD_ID?: string;
  readonly VITE_KIORLY_CLINICS_URL?: string;
  readonly VITE_KIORLY_SITE_URL?: string;
  readonly VITE_OIDC_AUTHORITY?: string;
  readonly VITE_OIDC_CLIENT_ID?: string;
  readonly VITE_MAP_PROVIDER?: string;
  readonly VITE_MAP_STYLE_URL?: string;
  readonly VITE_MAP_TILES_URL?: string;
  readonly VITE_MAP_ATTRIBUTION?: string;
  readonly VITE_AMAZON_LOCATION_STYLE_URL?: string;
  readonly VITE_MAP_RTL_TEXT_PLUGIN_URL?: string;
  readonly VITE_MAP_DEFAULT_CENTER?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
