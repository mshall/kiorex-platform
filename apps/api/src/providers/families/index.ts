import type { FamilyDef } from '../core/family';
import type { ProviderPort } from '../core/types';
import { mapsFamily } from './maps/maps';
import { pushFamily } from './push/push';
import { malwareFamily } from './malware/malware';
import { identityNidFamily } from './identity/nid';
import { identityOtpFamily } from './identity/otp';
import { esignFamily } from './esign/esign';
import { kycIdentityFamily, kycLicenceFamily } from './kyc/kyc';
import { insuranceFamily } from './insurance/insurance';

/** Every provider family built on the shared runtime. Payments and the five messaging channels keep their own implementations (src/pay, src/messaging) and appear on the ops page as bridged entries. */
export const FAMILIES: FamilyDef<any>[] = [mapsFamily, pushFamily, malwareFamily, identityNidFamily, identityOtpFamily, esignFamily, kycIdentityFamily, kycLicenceFamily, insuranceFamily] as FamilyDef<ProviderPort>[];
export const familyOf = (family: string) => FAMILIES.find((f) => f.family === family);
