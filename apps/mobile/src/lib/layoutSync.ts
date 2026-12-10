// The home arrangement follows the patient between devices (`/api/v1/me/preferences/dashboards`, ADR-112: section ids and flags only).
// The phone copy is what is shown; a server that is unreachable, older or refusing never gets in the way.
// The route is not in the generated client yet, so it goes through the typed client with a path cast (as passport.ts does).
import { api, send } from "@/api/client";
import type { DashboardLayout } from "@/lib/dashboard-engine";

type Loose = { GET(p: string): Promise<never>; PUT(p: string, o: unknown): Promise<never> };
const PATH = "/api/v1/me/preferences/dashboards/home?context=patient-app";

export interface Remote { layout: unknown; revision: string | null }
type Saved = { ok: boolean; revision: string };

export async function pullLayout(): Promise<Remote | null> {
  try {
    const r = (await send((api as unknown as Loose).GET(PATH) as never)) as Remote;
    return r && "revision" in r ? r : null;
  } catch { return null; }
}

/** Saves what this person just chose. On a conflict their latest choice wins: one retry on the server's revision. Returns the new revision, or false if it did not arrive. */
export async function pushLayout(layout: DashboardLayout, revision: string | null): Promise<string | false> {
  const put = (rev: string | null) => send((api as unknown as Loose).PUT(PATH, { body: { layout, revision: rev } }) as never) as Promise<Saved>;
  try {
    let r = await put(revision);
    if (r && !r.ok) r = await put(r.revision || null);
    return r?.ok ? r.revision : false;
  } catch { return false; }
}
