import { Injectable } from '@nestjs/common';
import {
  surgicalJourney as journey,
  surgicalPackage as pkg,
  surgicalCatalogue as catalogue,
  surgicalReadiness as readiness,
  surgicalTravel as travel,
  surgicalAiGuard as aiGuard,
} from '@kiorex/engines';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

export const SURGICAL_CARE_FLAG = 'kiorex.surgical_care';
export const SURGICAL_TRAVEL_FLAG = 'kiorex.surgical_travel';

/**
 * Kiorex Surgical Care & Medical Travel orchestration (product-owned persistence).
 * Flag OFF → FlagGuard returns FEATURE_DISABLED before this service runs.
 * Never diagnoses, never auto-approves surgery, never books live travel APIs in this wave.
 */
@Injectable()
export class SurgicalCareService {
  constructor(private readonly prisma: PrismaService) {}

  listPublishedProcedures(market: string) {
    return this.prisma.surgicalProcedure.findMany({
      where: { publicationStatus: 'PUBLISHED', marketsEnabled: { has: market } },
      orderBy: { specialty: 'asc' },
    });
  }

  async createInquiry(input: {
    market?: string;
    patientSub?: string;
    procedureId?: string;
    operatingModel?: string;
    preferredLanguage?: string;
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
          assessmentPrerequisites: [],
          requiredDocuments: [],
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
    return this.prisma.surgicalCase.create({
      data: {
        market,
        patientSub: input.patientSub,
        procedureId: input.procedureId,
        operatingModel: input.operatingModel ?? 'MEDICAL_ONLY',
        preferredLanguage: input.preferredLanguage ?? 'ar',
        intakeJson: input.intakeJson ?? {},
        domainStates,
        journeyStatus: journey.deriveJourneyStatus(domainStates),
      },
    });
  }

  async getCase(id: string) {
    const row = await this.prisma.surgicalCase.findUnique({ where: { id } });
    if (!row) throw notFound('SURGICAL_CASE_NOT_FOUND', 'Case not found');
    return row;
  }

  async assignCoordinator(caseId: string, coordinatorRef: string) {
    await this.getCase(caseId);
    return this.prisma.surgicalCase.update({
      where: { id: caseId },
      data: { coordinatorRef },
    });
  }

  /**
   * Clinician-only medical readiness approval. Payment/quote acceptance never suffice.
   */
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
    const decision = readiness.decideMedicalReadiness({
      on: input.on,
      patientIdentityVerified: input.patientIdentityVerified,
      clinicalAssessmentComplete: input.clinicalAssessmentComplete,
      clinicalConsentRecorded: row.clinicalConsentRecorded,
      quotationAccepted: (row.domainStates as journey.DomainStates)?.quotation === 'ACCEPTED',
      paymentSettled: (row.domainStates as journey.DomainStates)?.payment === 'SETTLED',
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
    const domainStates: journey.DomainStates = {
      ...journey.emptyDomainStates(),
      ...(row.domainStates as object),
      medicalReadiness: 'APPROVED',
    };
    journey.assertJourneyTransition({
      from: row.journeyStatus as journey.JourneyStatus,
      to: 'PROCEDURE_CONFIRMED',
      actor: 'CLINICIAN',
      medicalReadiness: 'APPROVED',
      clinicalConsentRecorded: row.clinicalConsentRecorded,
    });
    return this.prisma.surgicalCase.update({
      where: { id: input.caseId },
      data: {
        medicalReadiness: 'APPROVED',
        domainStates,
        journeyStatus: 'PROCEDURE_CONFIRMED',
      },
    });
  }

  async recordClinicalConsent(caseId: string, clinicianRef: string) {
    await this.getCase(caseId);
    return this.prisma.surgicalCase.update({
      where: { id: caseId },
      data: { clinicalConsentRecorded: true, clinicianRef },
    });
  }

  async createManualTravelReservation(input: {
    caseId: string;
    kind: 'ACCOMMODATION' | 'TRANSPORT';
    partnerId: string;
    payload: Record<string, unknown>;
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
    return this.prisma.surgicalTravelReservation.create({
      data: {
        caseId: input.caseId,
        kind: input.kind,
        partnerId: input.partnerId,
        mode: 'MANUAL',
        status: 'REQUESTED',
        payloadJson: input.payload,
      },
    });
  }

  evaluateAiAssist(body: { intent: string; role: string; untrustedText?: string; toolName?: string }) {
    return aiGuard.decideAiAssist({
      intent: body.intent,
      role: body.role as 'PATIENT' | 'COORDINATOR' | 'TRAVEL_OPS' | 'CLINICIAN' | 'ANONYMOUS',
      untrustedText: body.untrustedText,
      toolName: body.toolName,
    });
  }

  /** Pure helper for package issuance validation (used by unit tests and future UI). */
  issueQuotationFromTemplate(template: pkg.PackageTemplate, meta: {
    quotationId: string;
    caseRef: string;
    depositRequiredMinor: number;
    validUntil: string;
    issuedAt: string;
    medicalApprovalBy: string;
  }) {
    try {
      return pkg.issueQuotation({ template, ...meta });
    } catch (e: any) {
      if (e?.code) throw badRequest(e.code, e.message);
      throw e;
    }
  }

  assertPartnerDocumentAccess(partner: readiness.PartnerDataClass, docClass: string) {
    try {
      readiness.assertPartnerMayAccessDocument(partner, docClass);
    } catch (e: any) {
      if (e?.code === 'PARTNER_DOCUMENT_DENIED') throw conflict(e.code, e.message);
      throw e;
    }
  }
}
