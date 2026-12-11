/** Pure façade: the per-provider Passport patient pseudonym only (no services, no module graph). Kiorly Pay uses it to match a product's kiorexPatientRef to a saved method's Passport owner. */
export { kiorlyPatientRef as kiorexPatientRef } from './passport-core';
