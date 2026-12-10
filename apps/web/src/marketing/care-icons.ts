// Canonical care icons (24x24, stroke 2, round caps and joins, currentColor; same family as Lucide). Original drawings. The only source for the dental
// and surgical symbols: vendor this file (node _marketing/scripts/vendor.cjs <dir>), do not redraw them in products. Not for odontogram notation.
export const TOOTH_PATH = "M12 5.4C10.6 3.8 9.2 3 7.6 3 5.2 3 3.5 5 3.5 7.6c0 1.9.8 3.1 1.4 4.7.5 1.5.7 3.1.9 4.7.3 2.200.9 4 2.200 4 1.700 0 1.500-3.100 2.200-4.9.3-.9.900-1.500 1.800-1.500s1.500.6 1.800 1.500c.7 1.800.5 4.900 2.200 4.900 1.300 0 1.900-1.800 2.200-4 .2-1.600.4-3.200.9-4.700.6-1.600 1.400-2.800 1.400-4.7C20.500 5 18.800 3 16.4 3c-1.6 0-3 .8-4.400 2.400Z";
/** An operating light: a restrained, non-graphic symbol for surgical care, clearly distinct from the dental tooth. */
export const SURGICAL_PATH = "M12 2v4M5 11a7 5 0 0 1 14 0ZM8 15l-1.500 3M12 15v4M16 15l1.500 3";
export const careIconSvg = (path: string, className = "ic"): string =>
  `<svg class="${className}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
