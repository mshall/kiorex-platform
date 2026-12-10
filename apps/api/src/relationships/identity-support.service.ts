import { Injectable } from '@nestjs/common';
import { Prisma } from '../prisma/generated/client';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxService } from '../outbox/outbox-public';
import { decide, type AccessContext, type Decision, type GrantFact } from './authorization';
import { isLive, type EntityKind, type Permission } from './relationship-rules';

export type Db = Prisma.TransactionClient | PrismaService;
export interface Ref { kind: string; id: string }
export const OPS = ['ops_admin', 'super_admin'];
export const isOps = (u: AuthUser) => u.roles.some((r) => OPS.includes(r));

/** Facts read fresh from the database on every call, so a revocation applies to the very next request whatever the token says. */
@Injectable()
export class IdentitySupport {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxService) {}

  /** The account and the practitioner record linked to it. */
  async subjectsOf(db: Db, sub: string): Promise<Ref[]> {
    const p = await db.registryPractitioner.findUnique({ where: { accountSub: sub }, select: { id: true } });
    return [{ kind: 'ACCOUNT', id: sub }, ...(p ? [{ kind: 'PRACTITIONER', id: p.id }] : [])];
  }

  async authorize(db: Db, sub: string, permission: Permission, context: AccessContext, at = new Date()): Promise<Decision> {
    const subjects = await this.subjectsOf(db, sub);
    const grants = (await db.identityRelationship.findMany({ where: { OR: subjects.map((s) => ({ sourceKind: s.kind, sourceId: s.id })) } })) as GrantFact[];
    const operates = context.organizationId
      ? ((await db.identityRelationship.findMany({ where: { type: 'OPERATES', sourceKind: 'ORGANIZATION', sourceId: context.organizationId } })) as GrantFact[])
      : [];
    return decide({ subjects, permission, context, grants, operates }, at);
  }

  /** May `sub` speak for this entity today? Platform operations are handled by the caller, never here. */
  async controls(db: Db, sub: string, ref: Ref): Promise<boolean> {
    switch (ref.kind as EntityKind) {
      case 'ACCOUNT':
        return ref.id === sub;
      case 'PRACTITIONER':
        return !!(await db.registryPractitioner.findFirst({ where: { id: ref.id, accountSub: sub }, select: { id: true } }));
      case 'ORGANIZATION':
        return (await this.authorize(db, sub, 'MANAGE_RELATIONSHIPS', { organizationId: ref.id })).allowed;
      case 'FACILITY':
      case 'BRANCH': {
        const operators = await db.identityRelationship.findMany({ where: { type: 'OPERATES', targetKind: ref.kind, targetId: ref.id, status: 'ACTIVE' } });
        const at = new Date();
        for (const o of operators.filter((r) => isLive(r, at))) {
          const where = ref.kind === 'FACILITY' ? { organizationId: o.sourceId, facilityId: ref.id } : { organizationId: o.sourceId, branchId: ref.id };
          if ((await this.authorize(db, sub, 'MANAGE_RELATIONSHIPS', where)).allowed) return true;
        }
        return false;
      }
      default:
        return false;
    }
  }

  /** History row, audit row and outbox record, all inside the caller's transaction. `version` makes consumers ignore stale deliveries. */
  async record(tx: Prisma.TransactionClient, u: AuthUser, c: { subjectType: 'RELATIONSHIP' | 'CREDENTIAL' | 'CLAIM'; subjectId: string; version: number; from: string | null; to: string; reason?: string | null; refs?: Record<string, unknown> }) {
    await tx.identityChangeEvent.create({ data: { subjectType: c.subjectType, subjectId: c.subjectId, version: c.version, fromStatus: c.from, toStatus: c.to, actor: u.sub, reason: c.reason ?? null } });
    await tx.auditLog.create({ data: { actor: u.sub, action: `identity.${c.subjectType.toLowerCase()}_${c.to.toLowerCase()}`, resource: `Identity${c.subjectType}`, resourceId: c.subjectId, metadata: { from: c.from, version: c.version, ...(c.reason ? { reason: c.reason } : {}), ...(c.refs ?? {}) } as Prisma.InputJsonValue } });
    if (c.subjectType !== 'CLAIM') {
      await this.outbox.enqueue(tx, {
        type: c.subjectType === 'RELATIONSHIP' ? 'IdentityRelationshipChanged' : 'IdentityCredentialChanged',
        aggregateType: `Identity${c.subjectType}`, aggregateId: c.subjectId,
        payload: { id: c.subjectId, version: c.version, status: c.to, ...(c.refs ?? {}) }, dedupeKey: `identity:${c.subjectType}:${c.subjectId}:${c.version}`,
      });
    }
  }
}
