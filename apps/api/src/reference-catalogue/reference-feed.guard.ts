import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { KIORLY_HEADERS, verifyKiorlyRequest } from '@kiorex/contracts';
import { cfg } from '../common/config';
import { ApiError } from '../common/errors';
import { ProductKeyGuard } from '../control-plane/control-plane-public';

/** Product name the shared platform credential stands for (it cannot tell the Pharmacy from the Lab). */
export const SHARED_FEED_PRODUCT = 'platform-shared-credential';
const nonces = new Map<string, number>();
const safeEq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * Authentication of the reference catalogue feed. TWO ways in, both HMAC over the canonical request with the secret never sent, and the response page is signed with the same secret:
 *  1. the control-plane PRODUCT KEY of a product (`X-Kiorex-Product-Key`): per product, so each product is served only its own catalogue;
 *  2. the platform-level credential pair that Kiorex already shares with the Pharmacy and the Lab for plan prices (`KIORLY_PLANS_ADMIN_CLIENT_KEY` / `_SECRET`, `X-Kiorly-Client-Key` scheme). It cannot tell
 *     the two products apart, so it may read both catalogues. The data is read-only reference data without any tenant or patient content, and every holder of this pair can already call the product price routes.
 * Neither credential configured and no registered product: the request is refused with 401 (nothing is served).
 */
@Injectable()
export class ReferenceFeedGuard implements CanActivate {
  constructor(private readonly productKey: ProductKeyGuard) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    if (req.headers['x-kiorex-product-key']) return this.productKey.canActivate(ctx);
    const key = String(req.headers[KIORLY_HEADERS.clientKey.toLowerCase()] ?? '');
    const c = cfg();
    if (!key) throw new ApiError(401, 'PRODUCT_KEY_REQUIRED', 'A product key or the platform credential is required');
    if (!c.plansAdminClientKey || c.plansAdminClientKey.length < 8 || c.plansAdminClientSecret.length < 24 || !safeEq(key, c.plansAdminClientKey)) throw new ApiError(401, 'UNKNOWN_CLIENT_KEY', 'Unknown client key');
    const v = verifyKiorlyRequest({ headers: req.headers, method: req.method, path: req.originalUrl.split('?')[0], body: req.rawBody ?? Buffer.alloc(0), secret: c.plansAdminClientSecret });
    if (!v.ok) throw new ApiError(401, `HMAC_${v.reason.toUpperCase()}`, 'Request signature rejected');
    const nonce = String(req.headers[KIORLY_HEADERS.nonce.toLowerCase()] ?? ''); const now = Date.now();
    for (const [k, t] of nonces) if (now - t > 10 * 60_000) nonces.delete(k);
    if (nonces.has(nonce)) throw new ApiError(401, 'NONCE_REUSED', 'Nonce already used');
    nonces.set(nonce, now);
    req.product = SHARED_FEED_PRODUCT; req.productSecret = c.plansAdminClientSecret;
    return true;
  }
}
