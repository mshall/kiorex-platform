/** eRx notice flags (30 Nov 2026), shared by the vault (lifecycle notices) and the relay (choice notices). Both are OFF unless set, so nothing new is sent while the capability is not live. */
const on = (v: string | undefined) => ['1', 'true', 'on'].includes((v ?? '').trim().toLowerCase());
export const patientNoticesEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => on(env.ERX_PATIENT_NOTICES);
export const clinicNoticesEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => on(env.ERX_CLINIC_NOTICES);
