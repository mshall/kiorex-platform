import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser, IS_PUBLIC, ROLES_KEY, STEP_UP_ACR, STEP_UP_KEY, STEP_UP_MAX_AGE_S, isFreshStepUp } from '../common/auth';
import { hasBroadRole, hasKiorexScopedRole, scopedAllows } from './internal-roles';
import { ApiError, forbidden } from '../common/errors';
import { AuthSessionService } from './auth-session.service';
import { TOKEN_VERIFIER, TokenVerifier } from './token-verifier';
import { hasKiorlyRole, kiorlyDecision, routeKeyOf } from './kiorly-roles';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier,
    private readonly sessions: AuthSessionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const req = ctx.switchToHttp().getRequest();
    const h = String(req.headers.authorization ?? '');
    if (!h.toLowerCase().startsWith('bearer ')) throw new ApiError(401, 'UNAUTHENTICATED', 'Bearer token required');
    let payload;
    try {
      payload = await this.verifier.verifyAccess(h.slice(7).trim());
    } catch {
      throw new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired token');
    }
    const roles = Array.isArray(payload.kx_roles) ? (payload.kx_roles as string[]) : [];
    const user: AuthUser = {
      sub: String(payload.sub),
      roles,
      phone: payload.phone_number as string | undefined,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: payload.email_verified === true, // GRW-P4-C: only an explicit true claim; Passport issues it only after the person verified the address with a code (gap closure; the web and app request the email scope)
      name: payload.name as string | undefined,
      locale: payload.locale as string | undefined,
      sid: (payload.sid as string | undefined) ?? undefined,
      clientId: (payload.azp as string | undefined) ?? (payload.client_id as string | undefined),
      acr: typeof payload.acr === 'string' ? payload.acr : undefined,
      amr: Array.isArray(payload.amr) ? payload.amr.filter((x): x is string => typeof x === 'string') : undefined,
      authTime: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    };
    if (user.sid) {
      if (await this.sessions.isRevoked(user.sid)) throw new ApiError(401, 'SESSION_REVOKED', 'Session has been signed out');
      await this.sessions.touch(user.sub, user.sid, { clientId: user.clientId, device: String(req.headers['user-agent'] ?? '').slice(0, 200), ip: req.ip });
    }
    req.user = user;
    const need = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, targets);
    // Kiorly-only roles (ADR-062): deny by default. The explicit allow-list REPLACES the @Roles check for them (a route with no @Roles is refused too), and a token that
    // mixes a Kiorly role with any other role is refused everywhere.
    if (hasKiorlyRole(roles)) {
      const d = kiorlyDecision(roles, routeKeyOf(ctx.getClass(), ctx.getHandler()));
      if (d.ok) return this.stepUp(ctx, user);
      if (d.reason === 'MIXED') throw forbidden('FORBIDDEN_MIXED_ROLES', 'A sign-in may hold Kiorex roles or Kiorly roles, never both', { required: need ?? [] });
      throw forbidden('FORBIDDEN_ROLE', 'Insufficient role', { required: need ?? [] });
    }
    // Internal department roles (internal-roles.ts): DENY BY DEFAULT. A token holding only scoped roles reaches only their allow-list; one that also holds a broad role
    // (super_admin, ops_admin, finance, support, growth_admin) passes when either its @Roles check or the allow-list passes.
    if (hasKiorexScopedRole(roles)) {
      const listed = scopedAllows(roles, routeKeyOf(ctx.getClass(), ctx.getHandler()));
      const byRoles = hasBroadRole(roles) && (!need?.length || need.some((r) => roles.includes(r)));
      if (!listed && !byRoles) throw forbidden('FORBIDDEN_ROLE', 'Insufficient role', { required: need ?? [] });
      return this.stepUp(ctx, user);
    }
    if (need?.length && !need.some((r) => roles.includes(r))) throw forbidden('FORBIDDEN_ROLE', 'Insufficient role', { required: need });
    return this.stepUp(ctx, user);
  }

  /** KA-10: money and legal actions need a fresh MFA step-up token from Passport (POST /api/step-up). */
  private stepUp(ctx: ExecutionContext, user: AuthUser): boolean {
    if (!this.reflector.getAllAndOverride<boolean>(STEP_UP_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    if (!isFreshStepUp(user)) throw new ApiError(401, 'STEP_UP_REQUIRED', 'This action needs a fresh MFA step-up', { acr: STEP_UP_ACR, maxAgeSeconds: STEP_UP_MAX_AGE_S });
    return true;
  }
}
