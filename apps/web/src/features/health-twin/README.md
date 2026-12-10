# Health Twin 3D (shared engine E51) in the Kiorex patient app

This folder is only the product adapter. Rendering, anatomy, layers and UI come from `@kiorex/health-twin`.

- **Flag:** `VITE_HEALTH_TWIN=1` at build time registers `/records/health-twin`. Default off.
- **Not mergeable yet:** the engine is private (licensed source and anatomy) and this repository is public, so it
  is deliberately not in `package.json`. CI cannot build this branch until a private package registry exists.
- **CSP:** uses the WebAssembly-free model variant; the policy is unchanged.
- **Data:** `GET /me/vault` only, one person at a time. No anatomy is inferred, so no structure is painted.

## Specialties (engine 0.2.0)

`VITE_HEALTH_TWIN_SPECIALTIES=brain,cardiology,...` switches modules on at build time; unset means none. They show
generic anatomy only: no imaging study is passed in. These are display switches, not server-side authorization, which
is required before any patient imaging is wired. Anatomy is served by the engine's Vite plugin (`healthTwinAssets`).

