/**
 * Re-export (Kiorly Pay WS2, mandate section 7, G2): the psp-event wire format has ONE home since @kiorex/pay-contract 1.0.0 (`/psp-vendors`, moved there verbatim from this file).
 * Change it in kiorex-pay-contract, never here.
 */
export { PSP_EVENT_TYPES } from '@kiorex/pay-contract/psp-vendors';
export type { PspEventType, PspCardFacts, PspEvent, PspPaymentState, PspStatus } from '@kiorex/pay-contract/psp-vendors';
