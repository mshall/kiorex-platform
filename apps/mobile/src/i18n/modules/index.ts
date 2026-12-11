/** Feature strings: add `src/i18n/modules/<area>.ts` exporting `{ en, ar }` and list it here, so parallel work never edits locales/*.json. */
import * as patient from "./patient";

export const moduleStrings: { en: Record<string, unknown>; ar: Record<string, unknown> }[] = [patient];
