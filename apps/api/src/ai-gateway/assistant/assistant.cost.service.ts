import { Injectable, Logger } from '@nestjs/common';
import { marketOffsetMinutes } from '../../common/market-time';
import { MessagingHub } from '../../messaging/messaging-public';
import { PrismaService } from '../../prisma/prisma.service';
import { AssistantAudit } from './assistant.audit';
import type { AssistantPolicy } from './assistant.config';
import { marketDate } from './assistant.lexicon';
import {
  alertCopy,
  crossedThreshold,
  parseAlertEmails,
  parseAlertPhones,
  warnAtBp,
  type CapAlertKind,
} from './assistant.cost-alerts';

export type BudgetVerdict =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'CONVERSATION_TOKENS'
        | 'CONVERSATION_TURNS'
        | 'SUBJECT_DAY'
        | 'MARKET_BREAKER'
        | 'TENANT_COST'
        | 'FEATURE_COST'
        | 'AGENT_COST';
    };

export type CostDim = 'TENANT' | 'FEATURE' | 'AGENT';

/**
 * Budgets and the cost breaker (policy ASSISTANT_POLICY): per-turn cap, per-conversation tokens/turns, per-subject daily tokens, and
 * the per-market daily cost cap in minor units (founder default **10_000 EGP** = 1_000_000 minor). At warn threshold (default 80%) and at 100%
 * the breaker trips for the rest of the Cairo day; ops are notified by Email, SMS and WhatsApp when `COST_CAP_ALERT_*` recipients are set.
 */
@Injectable()
export class AssistantCostService {
  private readonly log = new Logger('assistant-cost');
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AssistantAudit,
    private readonly hub: MessagingHub,
  ) {}

  dayKey(now = new Date()) { return new Date(`${marketDate(now)}T00:00:00Z`); }
  private startOfMarketDay(now = new Date()) { return new Date(this.dayKey(now).getTime() - marketOffsetMinutes(now) * 60_000); }

  async breakerTripped(market: string, now = new Date()): Promise<boolean> {
    const row = await this.prisma.assistantUsageDaily.findUnique({ where: { day_market: { day: this.dayKey(now), market } } });
    return !!row?.breakerTripped;
  }

  private async dimTripped(market: string, dim: CostDim, dimKey: string, now = new Date()): Promise<boolean> {
    if (!dimKey) return false;
    const row = await this.prisma.assistantCostDimDaily.findUnique({
      where: { day_market_dim_dimKey: { day: this.dayKey(now), market, dim, dimKey } },
    });
    return !!row?.breakerTripped;
  }

  async check(o: {
    market: string;
    sub: string | null;
    session: { turns: number; tokenBudgetUsed: number };
    policy: AssistantPolicy;
    now?: Date;
    /** Org / partner tenant key when known (Passport org or Kiorly orgRef hash). */
    tenantKey?: string | null;
    /** Feature key e.g. assistant.booking | assistant.search */
    featureKey?: string | null;
    /** Agent / model / human-desk key */
    agentKey?: string | null;
  }): Promise<BudgetVerdict> {
    const now = o.now ?? new Date(); const b = o.policy.budgets;
    if (await this.breakerTripped(o.market, now)) return { ok: false, reason: 'MARKET_BREAKER' };
    if (o.session.turns >= b.turnsPerConversation) return { ok: false, reason: 'CONVERSATION_TURNS' };
    if (o.session.tokenBudgetUsed >= b.tokensPerConversation) return { ok: false, reason: 'CONVERSATION_TOKENS' };
    if (o.sub) {
      const a = await this.prisma.assistantTurn.aggregate({ _sum: { tokensIn: true, tokensOut: true }, where: { session: { sub: o.sub }, createdAt: { gte: this.startOfMarketDay(now) } } });
      if ((a._sum.tokensIn ?? 0) + (a._sum.tokensOut ?? 0) >= b.tokensPerSubjectDay) return { ok: false, reason: 'SUBJECT_DAY' };
    }
    if (b.costPerTenantDayMinor > 0 && o.tenantKey && (await this.dimTripped(o.market, 'TENANT', o.tenantKey, now))) {
      return { ok: false, reason: 'TENANT_COST' };
    }
    if (b.costPerFeatureDayMinor > 0 && o.featureKey && (await this.dimTripped(o.market, 'FEATURE', o.featureKey, now))) {
      return { ok: false, reason: 'FEATURE_COST' };
    }
    if (b.costPerAgentDayMinor > 0 && o.agentKey && (await this.dimTripped(o.market, 'AGENT', o.agentKey, now))) {
      return { ok: false, reason: 'AGENT_COST' };
    }
    // Strict dim caps: atomically reserve a floor before the model runs so concurrent turns cannot both pass then both spend.
    // Actual cost is reconciled later in record() via an additional reserve of the observed costMinor.
    const floor = Math.max(1, Number(process.env.ASSISTANT_DIM_RESERVE_FLOOR_MINOR ?? 100) || 100);
    if (b.costPerTenantDayMinor > 0 && o.tenantKey) {
      const r = await this.reserveDim({
        market: o.market, dim: 'TENANT', dimKey: o.tenantKey, reserveMinor: floor, cap: b.costPerTenantDayMinor, now,
      });
      if (!r.ok) return r;
    }
    if (b.costPerFeatureDayMinor > 0 && o.featureKey) {
      const r = await this.reserveDim({
        market: o.market, dim: 'FEATURE', dimKey: o.featureKey, reserveMinor: floor, cap: b.costPerFeatureDayMinor, now,
      });
      if (!r.ok) return r;
    }
    if (b.costPerAgentDayMinor > 0 && o.agentKey) {
      const r = await this.reserveDim({
        market: o.market, dim: 'AGENT', dimKey: o.agentKey, reserveMinor: floor, cap: b.costPerAgentDayMinor, now,
      });
      if (!r.ok) return r;
    }
    return { ok: true };
  }

  /**
   * Atomic dim budget reservation when a strict cap is configured (cap > 0).
   * Uses a single SQL upsert that refuses the increment when costMinor + reserve would exceed the cap
   * (or the breaker already tripped). Callers must supply a real dimKey from the request path.
   */
  async reserveDim(o: {
    market: string;
    dim: CostDim;
    dimKey: string;
    reserveMinor: number;
    cap: number;
    now?: Date;
  }): Promise<{ ok: true; costMinor: number } | { ok: false; reason: 'TENANT_COST' | 'FEATURE_COST' | 'AGENT_COST' }> {
    if (!o.dimKey || o.cap <= 0 || o.reserveMinor <= 0) return { ok: true, costMinor: 0 };
    const day = this.dayKey(o.now ?? new Date());
    const reason =
      o.dim === 'TENANT' ? 'TENANT_COST' : o.dim === 'FEATURE' ? 'FEATURE_COST' : 'AGENT_COST';
    // Insert-or-increment only when under cap and breaker open.
    const rows = await this.prisma.$queryRaw<Array<{ costMinor: number }>>`
      INSERT INTO "AssistantCostDimDaily" ("day", "market", "dim", "dimKey", "tokens", "costMinor", "breakerTripped", "updatedAt")
      VALUES (${day}, ${o.market}, ${o.dim}, ${o.dimKey}, 0, ${o.reserveMinor}, false, NOW())
      ON CONFLICT ("day", "market", "dim", "dimKey") DO UPDATE
        SET "costMinor" = "AssistantCostDimDaily"."costMinor" + ${o.reserveMinor},
            "updatedAt" = NOW()
        WHERE "AssistantCostDimDaily"."breakerTripped" = false
          AND "AssistantCostDimDaily"."costMinor" + ${o.reserveMinor} <= ${o.cap}
      RETURNING "costMinor"
    `;
    if (!rows.length) return { ok: false, reason };
    const costMinor = Number(rows[0]!.costMinor);
    if (costMinor >= o.cap) {
      await this.prisma.assistantCostDimDaily.update({
        where: { day_market_dim_dimKey: { day, market: o.market, dim: o.dim, dimKey: o.dimKey } },
        data: { breakerTripped: true },
      });
      await this.audit.record('budget_dim_breaker_tripped', null, {
        kind: 'AssistantDimBudgetBreakerTripped',
        market: o.market,
        dim: o.dim,
        dimKey: o.dimKey,
        costMinor,
        capMinor: o.cap,
      });
    }
    return { ok: true, costMinor };
  }

  private async recordDim(o: {
    market: string;
    dim: CostDim;
    dimKey: string;
    tokens: number;
    costMinor: number;
    cap: number;
    now: Date;
  }) {
    if (!o.dimKey) return;
    if (o.cap > 0) {
      // Strict path: reserve then reconcile token counters (cost already reserved).
      const reserved = await this.reserveDim({
        market: o.market,
        dim: o.dim,
        dimKey: o.dimKey,
        reserveMinor: o.costMinor,
        cap: o.cap,
        now: o.now,
      });
      if (!reserved.ok) return;
      const day = this.dayKey(o.now);
      await this.prisma.assistantCostDimDaily.update({
        where: { day_market_dim_dimKey: { day, market: o.market, dim: o.dim, dimKey: o.dimKey } },
        data: { tokens: { increment: o.tokens } },
      });
      return;
    }
    const day = this.dayKey(o.now);
    await this.prisma.assistantCostDimDaily.upsert({
      where: { day_market_dim_dimKey: { day, market: o.market, dim: o.dim, dimKey: o.dimKey } },
      create: { day, market: o.market, dim: o.dim, dimKey: o.dimKey, tokens: o.tokens, costMinor: o.costMinor },
      update: { tokens: { increment: o.tokens }, costMinor: { increment: o.costMinor } },
    });
  }

  /** Adds this turn's usage to the session, market day, and optional tenant/feature/agent dimensions. */
  async record(o: {
    market: string;
    sessionId: string;
    tokens: number;
    costMinor: number;
    newConversation: boolean;
    policy: AssistantPolicy;
    now?: Date;
    tenantKey?: string | null;
    featureKey?: string | null;
    agentKey?: string | null;
  }) {
    const now = o.now ?? new Date(); const day = this.dayKey(now);
    await this.prisma.assistantSession.update({ where: { id: o.sessionId }, data: { tokenBudgetUsed: { increment: o.tokens }, costMinorUsed: { increment: o.costMinor } } });
    const before = await this.prisma.assistantUsageDaily.findUnique({ where: { day_market: { day, market: o.market } } });
    const prevCost = before?.costMinor ?? 0;
    const row = await this.prisma.assistantUsageDaily.upsert({
      where: { day_market: { day, market: o.market } },
      create: { day, market: o.market, tokens: o.tokens, costMinor: o.costMinor, conversations: o.newConversation ? 1 : 0 },
      update: { tokens: { increment: o.tokens }, costMinor: { increment: o.costMinor }, ...(o.newConversation ? { conversations: { increment: 1 } } : {}) },
    });
    const b = o.policy.budgets;
    await this.recordDim({ market: o.market, dim: 'TENANT', dimKey: o.tenantKey ?? '', tokens: o.tokens, costMinor: o.costMinor, cap: b.costPerTenantDayMinor, now });
    await this.recordDim({ market: o.market, dim: 'FEATURE', dimKey: o.featureKey ?? '', tokens: o.tokens, costMinor: o.costMinor, cap: b.costPerFeatureDayMinor, now });
    await this.recordDim({ market: o.market, dim: 'AGENT', dimKey: o.agentKey ?? '', tokens: o.tokens, costMinor: o.costMinor, cap: b.costPerAgentDayMinor, now });
    const cap = b.costPerMarketDayMinor;
    const warnBp = warnAtBp();
    if (cap > 0 && crossedThreshold(prevCost, row.costMinor, cap, warnBp) && !row.breakerTripped) {
      await this.audit.record('budget_cap_warn', null, { kind: 'AssistantBudgetCapWarn', market: o.market, costMinor: row.costMinor, capMinor: cap, warnBp });
      this.log.warn(`AssistantBudgetCapWarn market=${o.market} cost=${row.costMinor}/${cap} bp=${warnBp}`);
      await this.notify({ kind: 'WARN', market: o.market, costMinor: row.costMinor, capMinor: cap });
    }
    if (!row.breakerTripped && cap > 0 && row.costMinor >= cap && prevCost < cap) {
      await this.prisma.assistantUsageDaily.update({ where: { day_market: { day, market: o.market } }, data: { breakerTripped: true } });
      await this.audit.record('budget_breaker_tripped', null, { kind: 'AssistantBudgetBreakerTripped', market: o.market, costMinor: row.costMinor, breaker: true, capMinor: cap });
      this.log.warn(`AssistantBudgetBreakerTripped market=${o.market} cost=${row.costMinor}/${cap}`);
      await this.notify({ kind: 'TRIPPED', market: o.market, costMinor: row.costMinor, capMinor: cap });
      return { tripped: true, warned: false };
    }
    return { tripped: false, warned: cap > 0 && crossedThreshold(prevCost, row.costMinor, cap, warnBp) };
  }

  async reset(market: string, actor: string, now = new Date()) {
    await this.prisma.assistantUsageDaily.updateMany({ where: { day: this.dayKey(now), market }, data: { breakerTripped: false } });
    await this.audit.record('budget_breaker_reset', null, { market, actor, breaker: false }, actor);
  }

  /** Fire-and-forget ops alerts on EMAIL + SMS + WhatsApp. Missing recipients → audit only (no throw). */
  private async notify(o: { kind: CapAlertKind; market: string; costMinor: number; capMinor: number }) {
    const emails = parseAlertEmails();
    const phones = parseAlertPhones();
    if (!emails.length && !phones.length) {
      this.log.warn(`cost-cap ${o.kind}: no COST_CAP_ALERT_EMAILS / COST_CAP_ALERT_PHONES configured — ops banner/audit only`);
      return;
    }
    const en = alertCopy({ ...o, locale: 'en' });
    const ar = alertCopy({ ...o, locale: 'ar' });
    const body = `${en.body}\n\n---\n${ar.body}`;
    const subject = `${en.subject} | ${ar.subject}`;
    const jobs: Promise<unknown>[] = [];
    for (const to of emails) {
      jobs.push(
        this.hub.send({
          channel: 'EMAIL',
          to,
          templateId: en.templateId,
          locale: 'en',
          subject,
          body,
          market: o.market,
          messageClass: 'SECURITY',
        }).catch((e) => this.log.warn(`cost-cap email failed: ${(e as Error)?.message ?? e}`)),
      );
    }
    for (const to of phones) {
      for (const channel of ['SMS', 'WHATSAPP'] as const) {
        jobs.push(
          this.hub.send({
            channel,
            to,
            templateId: en.templateId,
            locale: 'en',
            body: body.slice(0, 900),
            market: o.market,
            messageClass: 'SECURITY',
          }).catch((e) => this.log.warn(`cost-cap ${channel} failed: ${(e as Error)?.message ?? e}`)),
        );
      }
    }
    await Promise.allSettled(jobs);
  }
}
