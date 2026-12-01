import type { AnyChannel } from '../../channel-config/channel-config-public';
import type { Http2Request } from '../../common/providers/vendors/apns';
import type { HttpTransport, StreamTransport } from './transport';
import type { AdapterMeta, Environment, Mode, ProviderPort } from './types';

/** What an adapter factory receives: the mode, the plain settings and the RESOLVED secret values (in memory only), and the injected transports. */
export interface BuildCtx { mode: Mode; environment: Environment; values: Record<string, string>; transport: HttpTransport; stream: StreamTransport; http2: Http2Request; now: () => number; /** Collaborators supplied by the host application (an SMS sender, the OTP ledger): never configuration, never secrets. */ extra: Extra }
export interface Extra { sendSms?: (to: string, text: string, idempotencyKey: string) => Promise<void>; otpStore?: import('../families/identity/otp-store').OtpStore; bankFiles?: { list(dir: string): Promise<string[]>; read(path: string): Promise<string> } }
export interface AdapterDef<P extends ProviderPort = ProviderPort> { meta: AdapterMeta; build(c: BuildCtx): P }
export interface FamilyDef<P extends ProviderPort = ProviderPort> {
  family: string;
  /** Channel key in the per-environment document (channel-config). */
  channel: AnyChannel;
  label: string;
  /** Deterministic stand-in used in simulated mode. */
  fixture: AdapterDef<P>;
  /** Vendor adapters by provider id (the catalogue ids of channel-config/provider-catalog.families.ts). */
  vendors: Record<string, AdapterDef<P>>;
  /** Port methods that do not change anything at the vendor (no idempotency ledger). Every other method needs `idempotencyKey` in its input. */
  readOnly: string[];
  /** The method a webhook receiver calls, when the family has inbound webhooks. */
  webhookAdapters?: string[];
  /** A harmless operation for the ops test button (simulated / sandbox only). */
  probe(port: P): Promise<unknown>;
}
export const adapterMeta = (family: string, id: string, label: string, kind: AdapterMeta['kind'], basis: string): AdapterMeta => ({ family, id, label, kind, fidelity: 'FIXTURE_TESTED', verifiedAgainstRealProvider: false, basis });
export type { Environment };
