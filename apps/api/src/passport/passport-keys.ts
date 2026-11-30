import type { HmacKey } from '@kiorex/patient-identity';
import { parseKeyring } from './passport-core';

export const PASSPORT_KEYS = Symbol('PASSPORT_KEYS');
/** Resolved at provider construction, so a production boot without HEALTH_PASSPORT_KEYS (or with a malformed ring) fails before the app listens. */
export const passportKeysFactory = (): HmacKey[] => parseKeyring(process.env.HEALTH_PASSPORT_KEYS, process.env.NODE_ENV === 'production');
