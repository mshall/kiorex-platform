import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'kx:public';
export const ROLES_KEY = 'kx:roles';
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Any-of role requirement (kx_roles claim). */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
export const OPS_ROLES = ['ops_admin', 'super_admin'];
export const OpsOnly = () => Roles(...OPS_ROLES);
export const SuperAdminOnly = () => Roles('super_admin');
/** KA-10 step-up: the route needs a token with acr=urn:kiorex:acr:mfa and auth_time within STEP_UP_MAX_AGE_S (401 STEP_UP_REQUIRED otherwise). */
export const STEP_UP_KEY = 'kx:step-up';
export const STEP_UP_ACR = 'urn:kiorex:acr:mfa';
export const STEP_UP_MAX_AGE_S = 300;
export const StepUp = () => SetMetadata(STEP_UP_KEY, true);

export interface AuthUser {
  sub: string;
  roles: string[];
  phone?: string;
  email?: string;
  /** `email_verified` claim of the Passport token, true only when explicitly true. */
  emailVerified?: boolean;
  name?: string;
  locale?: string;
  sid?: string;
  clientId?: string;
  /** `acr` and `auth_time` of the Passport token (KA-10 step-up). */
  acr?: string;
  authTime?: number;
}

export const CurrentUser = createParamDecorator((_d: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user);
