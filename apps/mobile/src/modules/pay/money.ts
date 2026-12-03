import { westernDigits } from "@/lib/format";
/** ISO 4217 minor-unit exponents (pay-contract money rules): most are 2; these differ. */
const EXP: Record<string, number> = { JPY: 0, KRW: 0, VND: 0, CLP: 0, ISK: 0, KWD: 3, BHD: 3, OMR: 3, JOD: 3, TND: 3, LYD: 3, IQD: 3, CLF: 4, UYW: 4 };
export const exponentOf = (currency: string) => EXP[currency.toUpperCase()] ?? 2;
/** Integer minor units to a localised amount (Western digits in Arabic too). Never floats on the way in. */
export function formatMinor(minor: number, currency: string, lang: string): string {
  const e = exponentOf(currency); const major = minor / 10 ** e;
  try { return westernDigits(new Intl.NumberFormat(lang.startsWith("ar") ? "ar-EG-u-nu-latn" : "en-GB", { style: "currency", currency, minimumFractionDigits: e, maximumFractionDigits: e }).format(major)); }
  catch { return `${major.toFixed(e)} ${currency}`; }
}
