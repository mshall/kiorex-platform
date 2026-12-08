import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  surgicalJourney as journey,
  surgicalPackage as pkg,
  surgicalCatalogue as catalogue,
  surgicalReadiness as readiness,
  surgicalTravel as travel,
  surgicalAiGuard as aiGuard,
  surgicalFinance as finance,
  surgicalHold as hold,
} from '@kiorex/engines';
import { Prisma } from '../prisma/generated/client';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

export const SURGICAL_CARE_FLAG = 'kiorex.surgical_care';
export const SURGICAL_TRAVEL_FLAG = 'kiorex.surgical_travel';

type DomainStates = journey.DomainStates;

/**
 * Kiorex Surgical Care & Medical Travel orchestration (product-owned persistence).
 * Flag OFF → FlagGuard returns FEATURE_DISABLED before this service runs.
 * Never diagnoses, never auto-approves surgery, never books live travel/Pay in production modes here.
 */
@Injectable()
export class SurgicalCareService {
  constructor(private readonly prisma: PrismaService) {}

  private domain(row: { domainStates: unknown }): DomainStates {
    return { ...journey.emptyDomainStates(), ...(row.domainStates as object) };
  }

  private async saveCase(id: string, data: Record<string, unknown>, domainStates: DomainStates) {
    return this.prisma.surgicalCase.update({
      where: { id },
      data: {
        ...(data as object),
        domainStates: domainStates as object,
        journeyStatus: journey.deriveJourneyStatus(domainStates),
      } as any,
    });
  }

  // ── Catalogue / marketplace ───────────────────────────────────────────────

  listPublishedProcedures(market: string, specialty?: string) {
    return this.prisma.surgicalProcedure.findMany({
      where: {
        publicationStatus: 'PUBLISHED',
        marketsEnabled: { has: market },
        ...(specialty ? { specialty } : {}),
      },
      orderBy: [{ specialty: 'asc' }, { nameEn: 'asc' }],
    });
  }

  async upsertProcedureDraft(input: {
    procedureId: string;
    specialty: string;
    nameEn: string;
    nameAr: string;
    descriptionEn?: string;
    descriptionAr?: string;
    complexity?: string;
    facilityRequirements?: string[];
    privilegeRequirements?: string[];
  }) {
    return this.prisma.surgicalProcedure.upsert({
      where: { procedureId: input.procedureId },
      create: {
        procedureId: input.procedureId,
        specialty: input.specialty,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        descriptionEn: input.descriptionEn ?? '',
        descriptionAr: input.descriptionAr ?? '',
        complexity: input.complexity ?? 'MODERATE',
        facilityRequirements: input.facilityRequirements ?? [],
        privilegeRequirements: input.privilegeRequirements ?? [],
        publicationStatus: 'DRAFT',
      },
      update: {
        specialty: input.specialty,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        descriptionEn: input.descriptionEn ?? '',
        descriptionAr: input.descriptionAr ?? '',
        complexity: input.complexity ?? 'MODERATE',
        facilityRequirements: input.facilityRequirements ?? [],
        privilegeRequirements: input.privilegeRequirements ?? [],
      },
    });
  }

  async publishProcedure(procedureId: string, market: string, clinicalReviewBy: string) {
    const proc = await this.prisma.surgicalProcedure.findUnique({ where: { procedureId } });
    if (!proc) throw notFound('PROCEDURE_NOT_FOUND', 'Procedure not found');
    const approved = { ...((proc.categoryApprovedByMarket as Record<string, boolean>) ?? {}), [market]: true };
    const record = {
      procedureId: proc.procedureId,
      specialty: proc.specialty as catalogue.ProcedureSpecialty,
      name: { en: proc.nameEn, ar: proc.nameAr },
      patientFriendlyDescription: { en: proc.descriptionEn || proc.nameEn, ar: proc.descriptionAr || proc.nameAr },
      facilityRequirements: proc.facilityRequirements,
      privilegeRequirements: proc.privilegeRequirements,
      assessmentPrerequisites: [] as string[],
      requiredDocuments: [] as string[],
      indicativePriceAvailable: true,
      insuranceConfigurable: true,
      complexity: proc.complexity as catalogue.ComplexityTier,
      marketsEnabled: proc.marketsEnabled,
      publicationStatus: 'APPROVED' as catalogue.PublicationStatus,
      clinicalReviewBy,
      clinicalReviewedAt: new Date().toISOString(),
      categoryApprovedByMarket: approved,
    };
    const published = catalogue.publishForMarket(record, market);
    return this.prisma.surgicalProcedure.update({
      where: { procedureId },
      data: {
        publicationStatus: 'PUBLISHED',
        marketsEnabled: published.marketsEnabled,
        categoryApprovedByMarket: approved,
        clinicalReviewBy,
        clinicalReviewedAt: new Date(),
        descriptionEn: published.patientFriendlyDescription.en,
        descriptionAr: published.patientFriendlyDescription.ar,
      },
    });
  }

  comparePackages(templateIds: string[]) {
    return this.prisma.surgicalPackageTemplate.findMany({
      where: { templateId: { in: templateIds }, status: 'PUBLISHED' },
      orderBy: [{ templateId: 'asc' }, { version: 'desc' }],
    });
  }

  // ── Cases ─────────────────────────────────────────────────────────────────

  async createInquiry(input: {
    market?: string;
    orgRef?: string;
    patientSub?: string;
    procedureId?: string;
    operatingModel?: string;
    preferredLanguage?: string;
    facilityRef?: string;
    intakeJson?: Record<string, unknown>;
  }) {
    const market = input.market ?? 'EG';
    if (input.procedureId) {
      const proc = await this.prisma.surgicalProcedure.findUnique({ where: { procedureId: input.procedureId } });
      if (proc) {
        const record = {
          procedureId: proc.procedureId,
          specialty: proc.specialty as catalogue.ProcedureSpecialty,
          name: { en: proc.nameEn, ar: proc.nameAr },
          patientFriendlyDescription: { en: proc.descriptionEn, ar: proc.descriptionAr },
          facilityRequirements: proc.facilityRequirements,
          privilegeRequirements: proc.privilegeRequirements,
          assessmentPrerequisites: [] as string[],
          requiredDocuments: [] as string[],
          indicativePriceAvailable: true,
          insuranceConfigurable: true,
          complexity: proc.complexity as catalogue.ComplexityTier,
          marketsEnabled: proc.marketsEnabled,
          publicationStatus: proc.publicationStatus as catalogue.PublicationStatus,
          clinicalReviewBy: proc.clinicalReviewBy ?? undefined,
          clinicalReviewedAt: proc.clinicalReviewedAt?.toISOString(),
          categoryApprovedByMarket: (proc.categoryApprovedByMarket ?? {}) as Record<string, boolean>,
        };
        if (!catalogue.isDiscoverable(record, market)) {
          throw badRequest('PROCEDURE_NOT_PUBLISHED', 'Procedure is not discoverable in this market');
        }
      }
    }
    const domainStates = journey.emptyDomainStates();
    domainStates.clinicalAssessment = 'NOT_STARTED';
    return this.prisma.surgicalCase.create({
      data: {
        market,
        orgRef: input.orgRef,
        patientSub: input.patientSub,
        procedureId: input.procedureId,
        operatingModel: input.operatingModel ?? 'MEDICAL_ONLY',
        preferredLanguage: input.preferredLanguage ?? 'ar',
        facilityRef: input.facilityRef,
        intakeJson: (input.intakeJson ?? {}) as Prisma.InputJsonValue,
        domainStates: domainStates as unknown as Prisma.InputJsonValue,
        journeyStatus: journey.deriveJourneyStatus(domainStates),
      },
    });
  }

  async getCase(id: string) {
    const row = await this.prisma.surgicalCase.findUnique({ where: { id } });
    if (!row) throw notFound('SURGICAL_CASE_NOT_FOUND', 'Case not found');
    return row;
  }

  /** Tenant/partner isolation: case must belong to orgRef when provided. */
  async getCaseForOrg(id: string, orgRef: string) {
    const row = await this.getCase(id);
    if (row.orgRef && row.orgRef !== orgRef) throw notFound('SURGICAL_CASE_NOT_FOUND', 'Case not found');
    return row;
  }

  async listCases(filter: {
    market?: string;
    journeyStatus?: string;
    coordinatorRef?: string;
    orgRef?: string;
    facilityRef?: string;
    limit?: number;
  }) {
    return this.prisma.surgicalCase.findMany({
      where: {
        ...(filter.market ? { market: filter.market } : {}),
        ...(filter.journeyStatus ? { journeyStatus: filter.journeyStatus } : {}),
        ...(filter.coordinatorRef ? { coordinatorRef: filter.coordinatorRef } : {}),
        ...(filter.orgRef ? { orgRef: filter.orgRef } : {}),
        ...(filter.facilityRef ? { facilityRef: filter.facilityRef } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: Math.min(filter.limit ?? 50, 200),
    });
  }

  async caseWorkspace(caseId: string) {
    const c = await this.getCase(caseId);
    const [quotations, travelRows] = await Promise.all([
      this.prisma.surgicalQuotation.findMany({ where: { caseId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.surgicalTravelReservation.findMany({ where: { caseId }, orderBy: { createdAt: 'desc' } }),
    ]);
    return {
      case: c,
      quotations,
      travel: travelRows,
      milestones: {
        journeyStatus: c.journeyStatus,
        clinicalConsentRecorded: c.clinicalConsentRecorded,
        medicalReadiness: c.medicalReadiness,
        domainStates: this.domain(c),
      },
      emergencyNote: 'Kiorex is not an emergency response service. Call local emergency services when needed.',
    };
  }

  async assignCoordinator(caseId: string, coordinatorRef: string) {
    await this.getCase(caseId);
    return this.prisma.surgicalCase.update({ where: { id: caseId }, data: { coordinatorRef } });
  }

  async setClinicalAssessment(caseId: string, state: journey.ClinicalAssessmentState, actor: journey.ActorRole) {
    const row = await this.getCase(caseId);
    if (actor !== 'CLINICIAN' && actor !== 'SYSTEM') throw badRequest('ASSESSMENT_UNAUTHORIZED', 'only clinicians may set assessment outcome');
    const domainStates = this.domain(row);
    domainStates.clinicalAssessment = state;
    if (state === 'UNSUITABLE') {
      // Clinical unsuitability is not a sales failure.
      domainStates.onHold = false;
    }
    return this.saveCase(caseId, {}, domainStates);
  }

  async recordClinicalConsent(caseId: string, clinicianRef: string) {
    await this.getCase(caseId);
    return this.prisma.surgicalCase.update({
      where: { id: caseId },
      data: { clinicalConsentRecorded: true, clinicianRef },
    });
  }

  async approveMedicalReadiness(input: {
    caseId: string;
    actor: 'CLINICIAN';
    on: string;
    credentials: Parameters<typeof readiness.decideMedicalReadiness>[0]['credentials'];
    privilegeRight: Parameters<typeof readiness.decideMedicalReadiness>[0]['privilegeRight'];
    facilityPrivilege: NonNullable<Parameters<typeof readiness.decideMedicalReadiness>[0]['facilityPrivilege']>;
    facilityEligibility: NonNullable<Parameters<typeof readiness.decideMedicalReadiness>[0]['facilityEligibility']>;
    checklist: Parameters<typeof readiness.decideMedicalReadiness>[0]['checklist'];
    emergencyArrangementConfirmed: boolean;
    patientIdentityVerified: boolean;
    clinicalAssessmentComplete: boolean;
  }) {
    const row = await this.getCase(input.caseId);
    const domain = this.domain(row);
    const decision = readiness.decideMedicalReadiness({
      on: input.on,
      patientIdentityVerified: input.patientIdentityVerified,
      clinicalAssessmentComplete: input.clinicalAssessmentComplete,
      clinicalConsentRecorded: row.clinicalConsentRecorded,
      quotationAccepted: domain.quotation === 'ACCEPTED',
      paymentSettled: domain.payment === 'SETTLED' || domain.payment === 'NOT_REQUIRED',
      credentials: input.credentials,
      privilegeRight: input.privilegeRight,
      orgRef: input.facilityPrivilege.facilityRef,
      staffRef: input.facilityPrivilege.staffRef,
      facilityPrivilege: input.facilityPrivilege,
      facilityEligibility: input.facilityEligibility,
      checklist: input.checklist,
      emergencyArrangementConfirmed: input.emergencyArrangementConfirmed,
    });
    readiness.assertApproveReadiness(decision, input.actor);
    domain.medicalReadiness = 'APPROVED';
    domain.facilityReservation = domain.facilityReservation === 'NONE' ? 'CONFIRMED' : domain.facilityReservation;
    journey.assertJourneyTransition({
      from: 'MEDICAL_READINESS_PENDING',
      to: 'PROCEDURE_CONFIRMED',
      actor: 'CLINICIAN',
      medicalReadiness: 'APPROVED',
      clinicalConsentRecorded: row.clinicalConsentRecorded,
    });
    return this.saveCase(input.caseId, { medicalReadiness: 'APPROVED' }, domain);
  }

  async recordPaymentFixture(caseId: string, paymentRef: string, seenRefs: string[] = []) {
    const row = await this.getCase(caseId);
    const seen = new Set(seenRefs);
    const d = finance.dedupePaymentCallback(seen, paymentRef);
    if (d.duplicate) return { case: row, duplicate: true, paymentRefs: [...seen] };
    const domain = this.domain(row);
    domain.payment = 'SETTLED';
    return { case: await this.saveCase(caseId, {}, domain), duplicate: false, paymentRefs: [...seen] };
  }

  async setInsuranceState(caseId: string, state: journey.InsuranceState) {
    const row = await this.getCase(caseId);
    finance.assertInsuranceHonesty(
      state === 'AUTHORIZED' ? 'AUTHORIZED' : state === 'DENIED' ? 'DENIED' : state === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : state === 'PENDING_VERIFICATION' ? 'PENDING_VERIFICATION' : 'UNKNOWN',
      state === 'AUTHORIZED',
    );
    const domain = this.domain(row);
    domain.insurance = state;
    return this.saveCase(caseId, {}, domain);
  }

  // ── Packages / quotations ─────────────────────────────────────────────────

  async createPackageTemplate(input: {
    templateId: string;
    operatingModel: pkg.OperatingModel;
    market: string;
    procedureId: string;
    currency: string;
    components: pkg.PackageComponent[];
  }) {
    pkg.validateComponents(input.components, input.currency);
    return this.prisma.surgicalPackageTemplate.create({
      data: {
        templateId: input.templateId,
        version: 1,
        operatingModel: input.operatingModel,
        market: input.market,
        procedureId: input.procedureId,
        status: 'DRAFT',
        currency: input.currency,
        componentsJson: input.components as unknown as Prisma.InputJsonValue,
        immutable: false,
      },
    });
  }

  async publishPackageTemplate(id: string) {
    const row = await this.prisma.surgicalPackageTemplate.findUnique({ where: { id } });
    if (!row) throw notFound('PACKAGE_NOT_FOUND', 'Package template not found');
    const components = row.componentsJson as unknown as pkg.PackageComponent[];
    const published = pkg.publishTemplate({
      templateId: row.templateId,
      version: row.version,
      operatingModel: row.operatingModel as pkg.OperatingModel,
      market: row.market,
      procedureRef: row.procedureId,
      status: 'COMMERCIAL_APPROVED',
      components,
      currency: row.currency,
      validFrom: row.validFrom.toISOString().slice(0, 10),
      immutable: false,
    });
    return this.prisma.surgicalPackageTemplate.update({
      where: { id },
      data: { status: 'PUBLISHED', immutable: true, componentsJson: published.components as unknown as Prisma.InputJsonValue },
    });
  }

  async issueQuotation(input: {
    caseId: string;
    templateDbId: string;
    depositRequiredMinor: number;
    validUntil: string;
    medicalApprovalBy: string;
  }) {
    const c = await this.getCase(input.caseId);
    const row = await this.prisma.surgicalPackageTemplate.findUnique({ where: { id: input.templateDbId } });
    if (!row || row.status !== 'PUBLISHED') throw badRequest('QUOTATION_TEMPLATE_NOT_PUBLISHED', 'template must be PUBLISHED');
    const template: pkg.PackageTemplate = {
      templateId: row.templateId,
      version: row.version,
      operatingModel: row.operatingModel as pkg.OperatingModel,
      market: row.market,
      procedureRef: row.procedureId,
      status: 'PUBLISHED',
      components: row.componentsJson as unknown as pkg.PackageComponent[],
      currency: row.currency,
      validFrom: row.validFrom.toISOString().slice(0, 10),
      immutable: true,
    };
    const issued = pkg.issueQuotation({
      quotationId: `q_${randomUUID()}`,
      caseRef: c.id,
      template,
      depositRequiredMinor: input.depositRequiredMinor,
      validUntil: input.validUntil,
      issuedAt: new Date().toISOString().slice(0, 10),
      medicalApprovalBy: input.medicalApprovalBy,
    });
    const domain = this.domain(c);
    domain.quotation = 'ISSUED';
    await this.saveCase(c.id, {}, domain);
    return this.prisma.surgicalQuotation.create({
      data: {
        quotationId: issued.quotationId,
        caseId: c.id,
        templateId: issued.templateId,
        templateVersion: issued.templateVersion,
        status: 'ISSUED',
        currency: issued.currency,
        patientPayableMinor: issued.patientPayableMinor,
        depositRequiredMinor: issued.depositRequiredMinor,
        linesJson: issued.lines as unknown as Prisma.InputJsonValue,
        frozen: true,
        medicalApprovalBy: issued.medicalApprovalBy,
        validUntil: new Date(issued.validUntil),
        issuedAt: new Date(),
      },
    });
  }

  async acceptQuotation(quotationId: string, actor: 'PATIENT' | 'GUARDIAN' | 'REPRESENTATIVE', on: string) {
    const q = await this.prisma.surgicalQuotation.findUnique({ where: { quotationId } });
    if (!q) throw notFound('QUOTATION_NOT_FOUND', 'Quotation not found');
    const accepted = pkg.acceptQuotation(
      {
        quotationId: q.quotationId,
        caseRef: q.caseId,
        templateId: q.templateId,
        templateVersion: q.templateVersion,
        status: q.status as pkg.QuotationStatus,
        lines: q.linesJson as unknown as pkg.QuotationLine[],
        currency: q.currency,
        patientPayableMinor: q.patientPayableMinor,
        depositRequiredMinor: q.depositRequiredMinor,
        validUntil: (q.validUntil ?? new Date()).toISOString().slice(0, 10),
        issuedAt: q.issuedAt?.toISOString().slice(0, 10),
        medicalApprovalBy: q.medicalApprovalBy ?? undefined,
        frozen: q.frozen,
      },
      on,
      actor,
    );
    await this.prisma.surgicalQuotation.update({
      where: { quotationId },
      data: { status: 'ACCEPTED', acceptedAt: new Date(on), frozen: true },
    });
    const c = await this.getCase(q.caseId);
    const domain = this.domain(c);
    domain.quotation = 'ACCEPTED';
    await this.saveCase(q.caseId, {}, domain);
    return { quotation: accepted, allocation: pkg.allocateByProvider(accepted) };
  }

  caseEconomics(input: finance.CaseFinancialSnapshot, costs: Parameters<typeof finance.buildUnitEconomics>[1]) {
    return finance.buildUnitEconomics(input, costs);
  }

  // ── Travel ────────────────────────────────────────────────────────────────

  async createManualTravelReservation(input: {
    caseId: string;
    kind: 'ACCOMMODATION' | 'TRANSPORT';
    partnerId: string;
    payload: Record<string, unknown>;
    resourceKey?: string;
    holdExpiresAt?: string;
    status?: 'REQUESTED' | 'HOLD';
  }) {
    await this.getCase(input.caseId);
    if (input.kind === 'TRANSPORT') {
      travel.assertTransportBooking({
        reservationId: 'pending',
        partnerId: input.partnerId,
        transportClass: (input.payload.transportClass as travel.TransportClass) ?? 'ORDINARY_PASSENGER',
        pickup: String(input.payload.pickup ?? ''),
        destination: String(input.payload.destination ?? ''),
        scheduledAt: String(input.payload.scheduledAt ?? ''),
        status: 'REQUESTED',
        clinicallyRequiredMedicalTransport: Boolean(input.payload.clinicallyRequiredMedicalTransport),
      });
    }
    if (input.kind === 'ACCOMMODATION') {
      travel.assertAccommodationListing({
        reservationId: 'pending',
        partnerId: input.partnerId,
        accommodationClass: (input.payload.accommodationClass as travel.AccommodationClass) ?? 'HOTEL',
        roomType: String(input.payload.roomType ?? 'standard'),
        occupancy: Number(input.payload.occupancy ?? 1),
        accessibilityFeatures: (input.payload.accessibilityFeatures as string[]) ?? [],
        checkIn: String(input.payload.checkIn ?? ''),
        checkOut: String(input.payload.checkOut ?? ''),
        status: 'REQUESTED',
        medicallySupportedQualified: Boolean(input.payload.medicallySupportedQualified),
      });
    }
    travel.assertNonMedicalReservationTiming({
      clinicalAssessmentComplete: Boolean(input.payload.clinicalAssessmentComplete),
      procedureScheduleConfirmed: Boolean(input.payload.procedureScheduleConfirmed),
      reservationKind: input.kind,
      irreversible: Boolean(input.payload.irreversible),
    });
    const status = input.status ?? 'REQUESTED';
    if (status === 'HOLD' && !input.holdExpiresAt) {
      throw badRequest('HOLD_EXPIRES_REQUIRED', 'HOLD requires holdExpiresAt');
    }
    return this.prisma.surgicalTravelReservation.create({
      data: {
        caseId: input.caseId,
        kind: input.kind,
        partnerId: input.partnerId,
        mode: 'MANUAL',
        status,
        payloadJson: input.payload as Prisma.InputJsonValue,
        resourceKey: input.resourceKey,
        holdExpiresAt: input.holdExpiresAt ? new Date(input.holdExpiresAt) : undefined,
      } as any,
    });
  }

  planDisruption(kind: travel.DisruptionEvent['kind'], caseRef: string) {
    return travel.planDisruption({ kind, caseRef });
  }

  registerCompanion(input: { caseId: string; companionRef: string; accessToClinical: boolean }) {
    if (input.accessToClinical) {
      throw badRequest('COMPANION_NO_AUTO_CLINICAL', 'companions do not automatically receive clinical access');
    }
    return { caseId: input.caseId, companionRef: input.companionRef, clinicalAccess: false };
  }

  travelClearance(input: { clinicianApproved: boolean; actor: journey.ActorRole }) {
    return journey.assertTravelClearance(input);
  }

  // ── Partner portals / remaining domain gaps ───────────────────────────────

  /** Hospital partner queue — cases for a facility only (no cross-facility leak). */
  async hospitalPartnerCases(facilityRef: string, limit = 50) {
    const cases = await this.listCases({ facilityRef, limit });
    return {
      facilityRef,
      cases: cases.map((c) => ({
        id: c.id,
        market: c.market,
        journeyStatus: c.journeyStatus,
        procedureId: c.procedureId,
        medicalReadiness: c.medicalReadiness,
        clinicalConsentRecorded: c.clinicalConsentRecorded,
        interpreterStatus: c.interpreterStatus,
        interpreterLanguage: c.interpreterLanguage,
        clinicOperationExternalRef: c.clinicOperationExternalRef,
        updatedAt: c.updatedAt,
      })),
      note: 'Hospital portal scaffold — clinical SoR remains Clinic Operation / facility EHR.',
    };
  }

  /** Travel partner queue — logistics only; no diagnosis / clinical notes. */
  async travelPartnerReservations(partnerId: string, limit = 50) {
    const rows = await this.prisma.surgicalTravelReservation.findMany({
      where: { partnerId },
      orderBy: { updatedAt: 'desc' },
      take: Math.min(limit, 200),
    });
    return {
      partnerId,
      reservations: rows.map((r) => ({
        id: r.id,
        caseId: r.caseId,
        kind: r.kind,
        status: r.status,
        mode: r.mode,
        resourceKey: r.resourceKey,
        holdExpiresAt: r.holdExpiresAt,
        confirmationRef: r.confirmationRef,
        // payload may include logistics fields only — strip clinical keys defensively
        logistics: this.stripClinicalFromTravelPayload(r.payloadJson as Record<string, unknown>),
        updatedAt: r.updatedAt,
      })),
      note: 'Travel partners must not receive diagnosis or clinical documents.',
    };
  }

  private stripClinicalFromTravelPayload(payload: Record<string, unknown>) {
    const blocked = new Set([
      'diagnosis',
      'diagnoses',
      'clinicalNotes',
      'soap',
      'procedureNotes',
      'labResults',
      'imaging',
      'phi',
    ]);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload ?? {})) {
      if (blocked.has(k)) continue;
      out[k] = v;
    }
    return out;
  }

  async placeFacilityHold(caseId: string, expiresAt: string, resourceKey: string) {
    const row = await this.getCase(caseId);
    const now = new Date().toISOString();
    const next = hold.expireHoldIfDue(
      { holdId: caseId, status: 'HOLD', expiresAt, resourceKey },
      now,
    );
    if (next.status === 'EXPIRED') throw conflict('HOLD_EXPIRED', 'hold already past expiresAt');
    const peers = await this.prisma.surgicalCase.findMany({
      where: { facilityRef: row.facilityRef ?? undefined, id: { not: caseId } },
      take: 20,
    });
    const concurrent = hold.resolveConcurrentHolds(
      [
        { holdId: caseId, status: 'HOLD', expiresAt, resourceKey },
        ...peers
          .filter((p) => (this.domain(p).facilityReservation === 'HOLD'))
          .map((p) => ({
            holdId: p.id,
            status: 'HOLD' as const,
            expiresAt: String((p.intakeJson as any)?.facilityHoldExpiresAt ?? expiresAt),
            resourceKey: String((p.intakeJson as any)?.facilityResourceKey ?? resourceKey),
          })),
      ],
      resourceKey,
      now,
    );
    if (concurrent.winner && concurrent.winner.holdId !== caseId) {
      throw conflict('HOLD_CONFLICT', 'another active hold owns this facility resource');
    }
    const domain = this.domain(row);
    domain.facilityReservation = 'HOLD';
    return this.saveCase(
      caseId,
      {
        intakeJson: {
          ...((row.intakeJson as object) ?? {}),
          facilityHoldExpiresAt: expiresAt,
          facilityResourceKey: resourceKey,
        },
      },
      domain,
    );
  }

  async expireFacilityHoldIfDue(caseId: string, nowIso?: string) {
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    if (domain.facilityReservation !== 'HOLD') return row;
    const expiresAt = String((row.intakeJson as any)?.facilityHoldExpiresAt ?? '');
    const resourceKey = String((row.intakeJson as any)?.facilityResourceKey ?? caseId);
    const next = hold.expireHoldIfDue(
      { holdId: caseId, status: 'HOLD', expiresAt, resourceKey },
      nowIso ?? new Date().toISOString(),
    );
    if (next.status !== 'EXPIRED') return row;
    domain.facilityReservation = 'EXPIRED';
    return this.saveCase(caseId, {}, domain);
  }

  async expireTravelReservationIfDue(reservationId: string, nowIso?: string) {
    const row = await this.prisma.surgicalTravelReservation.findUnique({ where: { id: reservationId } });
    if (!row) throw notFound('TRAVEL_RESERVATION_NOT_FOUND', 'Reservation not found');
    const next = hold.expireHoldIfDue(
      {
        holdId: row.id,
        status: row.status as hold.HoldStatus,
        expiresAt: row.holdExpiresAt?.toISOString(),
        resourceKey: row.resourceKey ?? row.id,
      },
      nowIso ?? new Date().toISOString(),
    );
    if (next.status === row.status) return row;
    return this.prisma.surgicalTravelReservation.update({
      where: { id: reservationId },
      data: { status: next.status },
    });
  }

  async confirmTravelReservation(reservationId: string, confirmationRef: string, nowIso?: string) {
    const row = await this.prisma.surgicalTravelReservation.findUnique({ where: { id: reservationId } });
    if (!row) throw notFound('TRAVEL_RESERVATION_NOT_FOUND', 'Reservation not found');
    try {
      hold.assertConfirmHold(
        {
          holdId: row.id,
          status: row.status as hold.HoldStatus,
          expiresAt: row.holdExpiresAt?.toISOString(),
          resourceKey: row.resourceKey ?? row.id,
        },
        nowIso ?? new Date().toISOString(),
      );
    } catch (e: any) {
      if (e?.code) throw conflict(e.code, e.message);
      throw e;
    }
    const updated = await this.prisma.surgicalTravelReservation.update({
      where: { id: reservationId },
      data: { status: 'CONFIRMED', confirmationRef },
    });
    const c = await this.getCase(row.caseId);
    const domain = this.domain(c);
    if (row.kind === 'ACCOMMODATION') domain.accommodation = 'CONFIRMED';
    if (row.kind === 'TRANSPORT') domain.transport = 'SCHEDULED';
    await this.saveCase(row.caseId, {}, domain);
    return updated;
  }

  async extendAccommodation(reservationId: string, newCheckOut: string) {
    const row = await this.prisma.surgicalTravelReservation.findUnique({ where: { id: reservationId } });
    if (!row) throw notFound('TRAVEL_RESERVATION_NOT_FOUND', 'Reservation not found');
    if (row.kind !== 'ACCOMMODATION') throw badRequest('NOT_ACCOMMODATION', 'only accommodation can be extended');
    const payload = { ...((row.payloadJson as object) ?? {}), checkOut: newCheckOut, extended: true };
    const updated = await this.prisma.surgicalTravelReservation.update({
      where: { id: reservationId },
      data: { payloadJson: payload as Prisma.InputJsonValue, status: row.status === 'CONFIRMED' ? 'CONFIRMED' : row.status },
    });
    const c = await this.getCase(row.caseId);
    const domain = this.domain(c);
    domain.accommodation = 'EXTENDED';
    await this.saveCase(row.caseId, {}, domain);
    return updated;
  }

  async requestSecondOpinion(sourceCaseId: string, actor: journey.ActorRole) {
    if (actor !== 'CLINICIAN' && actor !== 'COORDINATOR' && actor !== 'SYSTEM') {
      throw badRequest('SECOND_OPINION_UNAUTHORIZED', 'only clinician/coordinator may request second opinion');
    }
    const source = await this.getCase(sourceCaseId);
    const domain = this.domain(source);
    domain.clinicalAssessment = 'SECOND_OPINION_PENDING';
    await this.saveCase(sourceCaseId, {}, domain);
    const linked = await this.createInquiry({
      market: source.market,
      orgRef: source.orgRef ?? undefined,
      patientSub: source.patientSub ?? undefined,
      procedureId: source.procedureId ?? undefined,
      operatingModel: source.operatingModel,
      preferredLanguage: source.preferredLanguage,
      facilityRef: source.facilityRef ?? undefined,
      intakeJson: { secondOpinionOf: sourceCaseId, purpose: 'SECOND_OPINION' },
    });
    return this.prisma.surgicalCase.update({
      where: { id: linked.id },
      data: {
        secondOpinionOfCaseId: sourceCaseId,
        domainStates: { ...journey.emptyDomainStates(), clinicalAssessment: 'PENDING' } as unknown as Prisma.InputJsonValue,
        journeyStatus: 'UNDER_MEDICAL_REVIEW',
      },
    });
  }

  async setInterpreter(
    caseId: string,
    input: { language: string; status: journey.InterpreterStatus },
  ) {
    await this.getCase(caseId);
    return this.prisma.surgicalCase.update({
      where: { id: caseId },
      data: { interpreterLanguage: input.language, interpreterStatus: input.status },
    });
  }

  async linkClinicOperation(caseId: string, clinicOperationExternalRef: string) {
    await this.getCase(caseId);
    return this.prisma.surgicalCase.update({
      where: { id: caseId },
      data: { clinicOperationExternalRef },
    });
  }

  async advanceProcedurePhase(
    caseId: string,
    phase: journey.ProcedurePhase,
    actor: journey.ActorRole,
  ) {
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    const from = row.journeyStatus as journey.JourneyStatus;
    const toMap: Record<Exclude<journey.ProcedurePhase, 'NONE'>, journey.JourneyStatus> = {
      PRE_OPERATIVE: 'PRE_OPERATIVE_PHASE',
      IN_PROGRESS: 'PROCEDURE_IN_PROGRESS',
      COMPLETED: 'PROCEDURE_COMPLETED',
    };
    if (phase === 'NONE') throw badRequest('PROCEDURE_PHASE_INVALID', 'phase cannot be NONE');
    const to = toMap[phase];
    journey.assertJourneyTransition({
      from,
      to,
      actor,
      medicalReadiness: domain.medicalReadiness,
      clinicalConsentRecorded: row.clinicalConsentRecorded,
    });
    domain.procedurePhase = phase;
    if (phase === 'COMPLETED') domain.recovery = 'IN_PROGRESS';
    return this.saveCase(caseId, {}, domain);
  }

  async setDischargeCarePlan(caseId: string, plan: Record<string, unknown>, actor: journey.ActorRole) {
    if (actor !== 'CLINICIAN' && actor !== 'SYSTEM') {
      throw badRequest('DISCHARGE_UNAUTHORIZED', 'only clinicians may set discharge care plans');
    }
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    domain.recovery = domain.recovery === 'NOT_STARTED' ? 'IN_PROGRESS' : domain.recovery;
    return this.saveCase(caseId, { dischargeCarePlanJson: plan }, domain);
  }

  async markReturnHomeClearance(caseId: string, clinicianApproved: boolean, actor: journey.ActorRole) {
    const clearance = journey.assertTravelClearance({ clinicianApproved, actor });
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    domain.travelClearance = clearance;
    domain.recovery = clearance === 'APPROVED' ? 'CLEARED' : 'TRAVEL_CLEARANCE_PENDING';
    return this.saveCase(caseId, {}, domain);
  }

  async markFollowUpComplete(caseId: string, actor: journey.ActorRole) {
    if (actor !== 'CLINICIAN' && actor !== 'COORDINATOR' && actor !== 'SYSTEM') {
      throw badRequest('FOLLOW_UP_UNAUTHORIZED', 'only clinician/coordinator may complete follow-up');
    }
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    domain.recovery = 'FOLLOW_UP_COMPLETE';
    if (domain.travelClearance === 'NOT_REQUIRED') domain.travelClearance = 'APPROVED';
    return this.saveCase(caseId, {}, domain);
  }

  async startFollowUp(caseId: string, actor: journey.ActorRole) {
    if (actor !== 'CLINICIAN' && actor !== 'COORDINATOR' && actor !== 'SYSTEM') {
      throw badRequest('FOLLOW_UP_UNAUTHORIZED', 'only clinician/coordinator may start follow-up');
    }
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    domain.recovery = 'FOLLOW_UP_IN_PROGRESS';
    return this.saveCase(caseId, {}, domain);
  }

  // ── Ops / AI / recovery ───────────────────────────────────────────────────

  async opsControlCenter(market?: string) {
    const cases = await this.listCases({ market, limit: 100 });
    const byStatus: Record<string, number> = {};
    for (const c of cases) byStatus[c.journeyStatus] = (byStatus[c.journeyStatus] ?? 0) + 1;
    return {
      market: market ?? 'ALL',
      totals: { cases: cases.length },
      byStatus,
      queues: {
        documentsPending: cases.filter((c) => c.journeyStatus === 'DOCUMENTS_PENDING').map((c) => c.id),
        assessmentPending: cases.filter((c) => c.journeyStatus.includes('ASSESSMENT') || c.journeyStatus === 'UNDER_MEDICAL_REVIEW').map((c) => c.id),
        readinessPending: cases.filter((c) => c.medicalReadiness === 'PENDING' || c.journeyStatus === 'MEDICAL_READINESS_PENDING').map((c) => c.id),
        complicationEscalated: cases.filter((c) => c.journeyStatus === 'COMPLICATION_ESCALATED').map((c) => c.id),
      },
      note: 'Clinical escalation is distinct from ordinary business alerts.',
    };
  }

  evaluateAiAssist(body: { intent: string; role: string; untrustedText?: string; toolName?: string }) {
    return aiGuard.decideAiAssist({
      intent: body.intent,
      role: body.role as 'PATIENT' | 'COORDINATOR' | 'TRAVEL_OPS' | 'CLINICIAN' | 'ANONYMOUS',
      untrustedText: body.untrustedText,
      toolName: body.toolName,
    });
  }

  async reportComplication(caseId: string, reporter: journey.ActorRole) {
    const row = await this.getCase(caseId);
    const domain = this.domain(row);
    domain.complicationEscalated = true;
    domain.recovery = 'ESCALATED';
    // Commercial disputes must not block escalation — we always allow the transition.
    void reporter;
    return this.saveCase(caseId, {}, domain);
  }

  assertPartnerDocumentAccess(partner: readiness.PartnerDataClass, docClass: string) {
    try {
      readiness.assertPartnerMayAccessDocument(partner, docClass);
    } catch (e: any) {
      if (e?.code === 'PARTNER_DOCUMENT_DENIED') throw conflict(e.code, e.message);
      throw e;
    }
  }

  commercialScenario(input: Parameters<typeof finance.planCommercialScenario>[0]) {
    return finance.planCommercialScenario(input);
  }

  refundPreview(lines: finance.RefundLine[], reason: finance.RefundReason) {
    return finance.calculateComponentRefunds(lines, reason);
  }
}
