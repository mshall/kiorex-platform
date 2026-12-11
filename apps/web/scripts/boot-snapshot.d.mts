export type Words = Record<string, Record<string, [string, string, [string, string][]?]>>;
export function snapshotWords(): Words;
export const BUTTONS: Record<string, number>;
export function fontScript(words: Words): string;
export function bootScript(words: Words): string;
export function withSnapshot(html: string, words: Words, env?: Record<string, string | undefined>): string;
