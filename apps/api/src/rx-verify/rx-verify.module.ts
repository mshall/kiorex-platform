import { Module } from '@nestjs/common';
import { RxVerifyController } from './rx-verify.controller';
import { RxVerifyLimiter } from '../records/records-public';
import { RxVerifyService } from './rx-verify.service';

/** Verification gateway bounded context (WP4). Reuses the records token contract and limiter; the entitlement ledger (WP5) and policy engine (WP7) plug in as optional ports. */
@Module({ controllers: [RxVerifyController], providers: [RxVerifyService, RxVerifyLimiter] })
export class RxVerifyModule {}
