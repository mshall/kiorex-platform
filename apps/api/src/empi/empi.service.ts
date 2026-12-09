import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  assessAssuranceNow,
  EmpiInvariantError,
  EmpiRegistry,
  type AssuranceAssessment,
  type AssuranceEvidenceKind,
  type AssuranceEvidenceRecord,
} from '@kiorex/patient-identity';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/errors';
import { Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaEmpiPersistence } from './prisma-empi-persistence';

/** Evidence validity is server policy: a caller may shorten it, never extend it. */
export const EVIDENCE_MAX_VALIDITY_DAYS = 365;

interface EvidenceRow {
  evidenceId: string; kupid: string; kind: AssuranceEvidenceKind; sourceRef: string; method: string; verifierSub: string;
  holderBound: boolean; verifiedAt: string; validUntil: string | null; revokedAt: string | null;
}
interface ProposalRow {
  proposalId: string; kind: 'MERGE' | 'UNMERGE'; targetMergeId: string | null; sourceKupid: string; survivorKupid: string;
  makerSub: string; reason: string; status: string; checkerSub: string | null; mergeId: string | null; createdAt: string;
}

const nonBlank = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Maps library invariant codes to HTTP errors without leaking whether another provider holds a record. */
function toHttp(e: unknown): never {
  if (e instanceof EmpiInvariantError) {
    if (/NOT_FOUND|MISSING/.test(e.code)) throw notFound(e.code, e.message);
    if (/CONFLICT|ALREADY|NOT_ACTIVE|INACTIVE|SUSPENDED|NOT_UNDOABLE/.test(e.code)) throw conflict(e.code, e.message);
    throw unprocessable(e.code, e.message);
  }
  throw e;
}

/**
 * Operational EMPI service (V4.2 items 4-5). The actor is always the authenticated subject, time is always the server clock, and the
 * assurance level is always derived from stored evidence. Linking never grants clinical access.
 */
@Injectable()
export class EmpiService {
  private readonly store: PrismaEmpiPersistence;
  private readonly registry: EmpiRegistry;
  /** Overridable in tests only. */
  clock: () => string = () => new Date().toISOString();

  constructor(private readonly db: PrismaService) {
    this.store = new PrismaEmpiPersistence(db as never);
    this.registry = new EmpiRegistry(this.store);
  }

  /** Serialises evidence changes and evidence-dependent writes for one identity, across replicas. */
  private locked<T>(kupid: string, fn: () => Promise<T>): Promise<T> {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${'empi:' + kupid}))`);
      return fn();
    }, { timeout: 15_000, maxWait: 10_000 });
  }

  private audit(action: string, actor: string, kupid: string, refId: string, reason?: string) {
    return this.store.appendAudit({ at: this.clock(), action, kupid, refId, operatorRef: actor, reason } as never);
  }

  async createMaster(actor: string) {
    const m = await this.registry.createMaster(this.clock());
    await this.audit('MASTER_CREATED', actor, m.kupid, m.kupid);
    return m;
  }

  private async requireMaster(kupid: string) {
    const m = await this.store.getMaster(kupid);
    if (!m) throw notFound('MASTER_NOT_FOUND', 'identity not found');
    return m;
  }

  async assess(kupid: string): Promise<AssuranceAssessment> {
    await this.requireMaster(kupid);
    const rows = await this.db.$queryRaw<EvidenceRow[]>(Prisma.sql`SELECT e.* FROM "EmpiEvidence" e JOIN "EmpiVerifierSource" s ON s."sourceRef" = e."sourceRef" AND s."status" = 'ACTIVE' WHERE e."kupid" = ${kupid}`);
    const records: AssuranceEvidenceRecord[] = rows.map((r) => ({
      kind: r.kind, verifiedAt: r.verifiedAt, validUntil: r.validUntil ?? undefined, revoked: r.revokedAt !== null,
      source: r.sourceRef, holderBound: r.holderBound, subjectRef: r.kupid,
    }));
    return assessAssuranceNow({ evidence: [], evidenceRecords: records, expectedSubjectRef: kupid }, () => new Date(this.clock()));
  }

  async recordEvidence(actor: string, kupid: string, input: { sourceRef: string; kind: AssuranceEvidenceKind; method: string; holderBound?: boolean; validDays?: number }) {
    if (!nonBlank(input.method) || !nonBlank(input.sourceRef)) throw badRequest('EVIDENCE_INCOMPLETE', 'source and method are required');
    const days = input.validDays ?? EVIDENCE_MAX_VALIDITY_DAYS;
    if (!Number.isInteger(days) || days < 1 || days > EVIDENCE_MAX_VALIDITY_DAYS) throw badRequest('EVIDENCE_VALIDITY_INVALID', 'validDays out of range');
    await this.requireMaster(kupid);
    return this.locked(kupid, async () => {
      const [src] = await this.db.$queryRaw<{ allowedKinds: string[]; status: string }[]>(Prisma.sql`SELECT "allowedKinds","status" FROM "EmpiVerifierSource" WHERE "sourceRef" = ${input.sourceRef}`);
      if (!src || src.status !== 'ACTIVE') throw forbidden('EVIDENCE_SOURCE_UNREGISTERED', 'verification source is not registered');
      if (!src.allowedKinds.includes(input.kind)) throw forbidden('EVIDENCE_KIND_NOT_ALLOWED', 'this source cannot attest that kind of evidence');
      const now = this.clock();
      const until = new Date(Date.parse(now) + days * 86_400_000).toISOString();
      const evidenceId = `evd_${randomUUID()}`;
      await this.db.$executeRaw(Prisma.sql`INSERT INTO "EmpiEvidence" ("evidenceId","kupid","kind","sourceRef","method","verifierSub","holderBound","verifiedAt","validUntil")
        VALUES (${evidenceId},${kupid},${input.kind},${input.sourceRef},${input.method},${actor},${input.holderBound === true},${now},${until})`);
      await this.audit('EVIDENCE_RECORDED', actor, kupid, evidenceId);
      return { evidenceId, assessment: await this.assess(kupid) };
    });
  }

  /** Revocation downgrades immediately; document bindings that need IA3 are revoked when the level drops below it. */
  async revokeEvidence(actor: string, evidenceId: string, reason: string) {
    if (!nonBlank(reason)) throw badRequest('REASON_REQUIRED', 'a reason is required');
    const [row] = await this.db.$queryRaw<EvidenceRow[]>(Prisma.sql`SELECT * FROM "EmpiEvidence" WHERE "evidenceId" = ${evidenceId}`);
    if (!row) throw notFound('EVIDENCE_NOT_FOUND', 'evidence not found');
    return this.locked(row.kupid, async () => {
      const n = await this.db.$executeRaw(Prisma.sql`UPDATE "EmpiEvidence" SET "revokedAt"=${this.clock()},"revokedBy"=${actor},"revokeReason"=${reason} WHERE "evidenceId"=${evidenceId} AND "revokedAt" IS NULL`);
      if (n !== 1) throw conflict('EVIDENCE_ALREADY_REVOKED', 'evidence is already revoked');
      await this.audit('EVIDENCE_REVOKED', actor, row.kupid, evidenceId, reason);
      const assessment = await this.assess(row.kupid);
      if (assessment.level !== 'IA3' && assessment.level !== 'IA4') {
        const docs = await this.db.$queryRaw<{ documentId: string }[]>(Prisma.sql`SELECT "documentId" FROM "EmpiDocumentBinding" WHERE "kupid"=${row.kupid} AND "revokedAt" IS NULL`);
        for (const d of docs) await this.registry.revokeDocumentBinding(d.documentId, this.clock(), { operatorRef: actor, reason: `assurance downgraded: ${reason}` }).catch(toHttp);
      }
      return { assessment };
    });
  }

  async linkLocal(actor: string, input: { kupid: string; orgRef: string; localPatientRef: string }) {
    if (!nonBlank(input.orgRef) || !nonBlank(input.localPatientRef)) throw badRequest('LINK_REFS_REQUIRED', 'orgRef and localPatientRef are required');
    return this.locked(input.kupid, async () => {
      const { level } = await this.assess(input.kupid);
      const m = await this.registry.linkLocal({
        kupid: input.kupid, orgRef: input.orgRef, localPatientRef: input.localPatientRef, mappingId: `map_${randomUUID()}`, at: this.clock(),
        auth: { matchOutcome: 'VERIFIED_EXISTING', assurance: level, linkingAuthorized: true, centralMatchingPermitted: true },
      }).catch(toHttp);
      await this.audit('MAPPING_LINKED', actor, input.kupid, m.mappingId);
      return m;
    });
  }

  async unlink(actor: string, mappingId: string, reason: string) {
    await this.registry.unlinkLocal({ mappingId, at: this.clock(), operatorRef: actor, reason }).catch(toHttp);
    return { mappingId, status: 'REVOKED' };
  }

  async resolve(actor: string, orgRef: string, localPatientRef: string) {
    const m = await this.store.getActiveMapping(orgRef, localPatientRef);
    if (!m) throw notFound('MAPPING_NOT_FOUND', 'no active mapping');
    const survivorKupid = await this.registry.resolveSurvivor(m.kupid).catch(toHttp);
    await this.audit('MAPPING_RESOLVED', actor, survivorKupid, m.mappingId);
    return { kupid: survivorKupid, mappingId: m.mappingId };
  }

  async bindDocument(actor: string, kupid: string, input: { namespace: string; documentType: string; valueBlindIndex: string }) {
    return this.locked(kupid, async () => {
      const assessment = await this.assess(kupid);
      const d = await this.registry.bindAuthoritativeDocument(
        { documentId: `doc_${randomUUID()}`, kupid, namespace: input.namespace, documentType: input.documentType, valueBlindIndex: input.valueBlindIndex, issuingCountry: input.namespace.split(':')[0] } as never,
        assessment, this.clock(),
      ).catch(toHttp);
      await this.audit('DOCUMENT_BOUND', actor, kupid, d.documentId);
      return { documentId: d.documentId };
    });
  }

  // ---- Identity Resolution Center: maker proposes, a different checker decides ----

  async propose(actor: string, input: { kind: 'MERGE' | 'UNMERGE'; sourceKupid?: string; survivorKupid?: string; mergeId?: string; reason: string }) {
    if (!nonBlank(input.reason)) throw badRequest('REASON_REQUIRED', 'a reason is required');
    let source = input.sourceKupid ?? '';
    let survivor = input.survivorKupid ?? '';
    if (input.kind === 'UNMERGE') {
      const l = await this.store.getLineage(input.mergeId ?? '');
      if (!l || (l as { undoneAt?: string }).undoneAt) throw conflict('MERGE_NOT_UNDOABLE', 'merge cannot be undone');
      source = l.sourceKupid; survivor = l.survivorKupid;
    } else {
      if (source === survivor) throw unprocessable('MERGE_SAME', 'cannot merge identity into itself');
      const [a, b] = [await this.requireMaster(source), await this.requireMaster(survivor)];
      if (a.status !== 'ACTIVE' || b.status !== 'ACTIVE') throw conflict('MASTER_NOT_ACTIVE', 'both identities must be active');
    }
    const proposalId = `prp_${randomUUID()}`;
    try {
      await this.db.$executeRaw(Prisma.sql`INSERT INTO "EmpiMergeProposal" ("proposalId","kind","targetMergeId","sourceKupid","survivorKupid","makerSub","reason","createdAt")
        VALUES (${proposalId},${input.kind},${input.kind === 'UNMERGE' ? input.mergeId! : null},${source},${survivor},${actor},${input.reason},${this.clock()})`);
    } catch (e) {
      if (/unique|duplicate key/i.test(String((e as Error).message))) throw conflict('PROPOSAL_ALREADY_OPEN', 'an open proposal already exists for this identity');
      throw e;
    }
    await this.audit('PROPOSAL_CREATED', actor, source, proposalId, input.reason);
    return { proposalId };
  }

  async listProposals(status = 'PROPOSED') {
    return this.db.$queryRaw<ProposalRow[]>(Prisma.sql`SELECT * FROM "EmpiMergeProposal" WHERE "status"=${status} ORDER BY "createdAt" LIMIT 100`);
  }

  async decide(actor: string, proposalId: string, decision: 'APPROVE' | 'REJECT') {
    const [p] = await this.db.$queryRaw<ProposalRow[]>(Prisma.sql`SELECT * FROM "EmpiMergeProposal" WHERE "proposalId"=${proposalId}`);
    if (!p) throw notFound('PROPOSAL_NOT_FOUND', 'proposal not found');
    if (p.makerSub === actor) throw forbidden('MAKER_CHECKER_REQUIRED', 'the proposer cannot decide their own proposal');
    // Claim first (conditional update) so two checkers cannot both execute.
    const claim = await this.db.$executeRaw(Prisma.sql`UPDATE "EmpiMergeProposal" SET "status"=${decision === 'APPROVE' ? 'APPROVED' : 'REJECTED'},"checkerSub"=${actor},"decidedAt"=${this.clock()} WHERE "proposalId"=${proposalId} AND "status"='PROPOSED'`);
    if (claim !== 1) throw conflict('PROPOSAL_ALREADY_DECIDED', 'proposal was already decided');
    if (decision === 'REJECT') {
      await this.audit('PROPOSAL_REJECTED', actor, p.sourceKupid, proposalId);
      return { status: 'REJECTED' };
    }
    const approval = { operatorRef: p.makerSub, approverRef: actor, reason: p.reason };
    try {
      let mergeId = p.targetMergeId;
      if (p.kind === 'MERGE') mergeId = await this.registry.mergeMasters(p.sourceKupid, p.survivorKupid, this.clock(), approval);
      else await this.registry.unmergeMasters(p.targetMergeId!, this.clock(), approval);
      await this.db.$executeRaw(Prisma.sql`UPDATE "EmpiMergeProposal" SET "mergeId"=${mergeId} WHERE "proposalId"=${proposalId}`);
      return { status: 'APPROVED', mergeId };
    } catch (e) {
      // The identities changed since the proposal was made: nothing was applied.
      await this.db.$executeRaw(Prisma.sql`UPDATE "EmpiMergeProposal" SET "status"='SUPERSEDED' WHERE "proposalId"=${proposalId}`);
      toHttp(e);
    }
  }
}
