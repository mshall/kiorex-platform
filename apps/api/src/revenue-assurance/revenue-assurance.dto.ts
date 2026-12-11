import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { COST_KINDS, EVIDENCE_CATEGORIES, FEE_TYPES, SOURCES, SOURCE_KINDS } from './ra-rules';
import { DISPUTE_KINDS, REMEDY_KINDS } from './ra-oversight.service';

/** Allowlisted request bodies (global ValidationPipe whitelist). Actors, versions and states are server-derived. */
const REF = /^[A-Za-z0-9_.:-]{1,80}$/;
const CUR = /^[A-Z]{3}$/;
const HASH = /^[a-f0-9]{64}$/;
const MAX = 2_000_000_000;

export class OpenCaseDto { @IsOptional() @Matches(REF) agencyRef?: string }
export class AttributionDto {
  @IsIn(SOURCES.filter((s) => s !== 'DISPUTED')) source!: string;
  @IsOptional() @Matches(REF) originatingOrgRef?: string;
  @IsOptional() @IsString() @MaxLength(80) channel?: string;
  @IsOptional() @IsString() @MaxLength(80) campaignRef?: string;
  @IsOptional() @IsString() authoritativeAt?: string;
  @IsString() @MinLength(2) @MaxLength(80) evidenceSource!: string;
  @IsString() @MinLength(2) @MaxLength(200) evidenceRef!: string;
  @IsOptional() @Matches(REF) agreementKey?: string;
}
export class CorrectionDto {
  @IsIn(SOURCES.filter((s) => s !== 'DISPUTED')) proposedSource!: string;
  @IsOptional() @Matches(REF) proposedOrgRef?: string;
  @IsString() @MinLength(5) @MaxLength(500) reason!: string;
  @IsString() @MinLength(2) @MaxLength(200) evidenceRef!: string;
}
export class DecideDto { @IsBoolean() approve!: boolean }
export class PolicyDto {
  @Matches(/^[A-Z]{2}$/) market!: string;
  @IsOptional() @Matches(REF) partnerRef?: string;
  @IsOptional() @IsString() @MaxLength(60) serviceCategory?: string;
  @IsOptional() @IsString() @MaxLength(60) caseType?: string;
  @IsOptional() @IsIn(SOURCES) source?: string;
  @IsOptional() @Matches(REF) agreementKey?: string;
  @IsInt() @Min(1) @Max(3650) windowDays!: number;
  @IsString() effectiveFrom!: string;
  @IsOptional() @IsString() effectiveTo?: string;
}
export class PolicyApproveDto { @IsString() @MinLength(2) @MaxLength(200) legalApprovalRef!: string }
export class ExistingPatientDto {
  @Matches(REF) claimantOrgRef!: string;
  @IsString() relationshipSince!: string;
  @IsString() @MinLength(2) @MaxLength(80) evidenceKind!: string;
  @IsString() @MinLength(2) @MaxLength(200) evidenceRef!: string;
}
export class RaAgreementDto {
  @Matches(REF) agreementKey!: string;
  @Matches(REF) providerPartyRef!: string;
  @Matches(REF) payerPartyRef!: string;
  @IsIn(['HOSPITAL', 'AGENCY', 'PRACTITIONER', 'PARTNER']) partnerKind!: string;
  @Matches(/^[A-Z]{2}$/) market!: string;
  @Matches(CUR) currency!: string;
  @IsIn(FEE_TYPES) feeType!: string;
  @IsArray() @ArrayMaxSize(12) @IsString({ each: true }) coveredSources!: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) coveredProcedures?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) basisComponents?: string[];
  @IsObject() terms!: Record<string, unknown>;
  @IsString() @MinLength(2) @MaxLength(200) signedDocumentRef!: string;
  @Matches(HASH) signedDocumentHash!: string;
  @IsOptional() @IsString() @MaxLength(200) legalApprovalRef?: string;
  @IsString() effectiveFrom!: string;
  @IsOptional() @IsString() effectiveTo?: string;
}
export class RaReasonDto { @IsString() @MinLength(5) @MaxLength(500) reason!: string }
export class RaEvidenceDto {
  @IsIn(EVIDENCE_CATEGORIES) category!: string;
  @IsOptional() @IsIn(SOURCE_KINDS) sourceKind?: string;
  @IsOptional() @Matches(REF) sourceOrgRef?: string;
  @IsString() @MinLength(2) @MaxLength(120) originRef!: string;
  @IsOptional() @IsIn(['OCCURRED', 'DID_NOT_OCCUR']) claim?: string;
  @IsString() occurredAt!: string;
  @IsString() @MinLength(2) @MaxLength(200) evidenceRef!: string;
  @IsOptional() @Matches(REF) supersedesId?: string;
  @IsOptional() @IsBoolean() revoked?: boolean;
}
export class PatientConfirmationDto {
  @IsIn(['CONSULTATION_COMPLETED', 'PROCEDURE_COMPLETED', 'AGENCY_SERVICE_FULFILLED']) category!: string;
  @IsBoolean() provided!: boolean;
  @IsOptional() @IsBoolean() needsAssistance?: boolean;
}
export class AccessDto { @Matches(REF) sub!: string; @Matches(REF) agencyRef!: string; @IsOptional() @IsBoolean() active?: boolean }
export class PostFeeDto { @Matches(REF) agreementKey!: string }
export class InvoiceDto { @Matches(REF) invoiceRef!: string }
export class CollectDto {
  @IsInt() @Min(1) @Max(MAX) amountMinor!: number;
  @IsString() @MinLength(2) @MaxLength(200) evidenceRef!: string;
  @IsOptional() @Matches(REF) paymentId?: string;
}
export class AdjustDto { @IsIn(['WAIVE', 'REVERSE', 'WRITE_OFF']) kind!: string; @IsString() @MinLength(5) @MaxLength(500) reason!: string }
export class StatementLineDto {
  @Matches(REF) caseRef!: string;
  @IsBoolean() serviceCompleted!: boolean;
  @IsOptional() @IsString() completedOn?: string;
  @IsOptional() @Matches(REF) invoiceRef?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) invoiceAmountMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) feeMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) refundMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) paidMinor?: number;
}
export class StatementDto {
  @Matches(REF) partnerRef!: string;
  @Matches(CUR) currency!: string;
  @IsString() periodStart!: string;
  @IsString() periodEnd!: string;
  @IsInt() @Min(-MAX) @Max(MAX) openingMinor!: number;
  @IsInt() @Min(-MAX) @Max(MAX) closingMinor!: number;
  @IsArray() @ArrayMaxSize(2000) @ValidateNested({ each: true }) @Type(() => StatementLineDto) lines!: StatementLineDto[];
}
export class NoteDto { @IsString() @MinLength(3) @MaxLength(1000) note!: string }
export class AdvanceDto {
  @IsString() @MaxLength(40) to!: string;
  @IsString() @MinLength(3) @MaxLength(1000) note!: string;
  @IsOptional() @IsString() @MaxLength(200) evidenceRef?: string;
  @IsOptional() @Matches(REF) assigneeSub?: string;
  @IsOptional() @IsIn(['CONFIRMED', 'DISMISSED']) outcome?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) recoveryMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) recoveryCostMinor?: number;
}
export class DisputeDto {
  @Matches(REF) partnerRef!: string;
  @IsIn(DISPUTE_KINDS) kind!: string;
  @Matches(REF) caseId!: string;
  @IsOptional() @Matches(REF) feeId?: string;
  @IsString() @MinLength(2) @MaxLength(200) evidenceRef!: string;
  @IsString() @MinLength(5) @MaxLength(1000) description!: string;
}
export class DisputeDecisionDto { @IsIn(['UNDER_REVIEW', 'ESCALATED', 'UPHELD', 'REJECTED']) decision!: string; @IsString() @MinLength(3) @MaxLength(1000) note!: string }
export class RemedyDto { @Matches(REF) agreementKey!: string; @Matches(REF) partnerRef!: string; @IsIn(REMEDY_KINDS) kind!: string; @Matches(REF) investigationId!: string }
export class CostDto {
  @Matches(REF) caseId!: string;
  @IsIn(COST_KINDS) kind!: string;
  @IsInt() @Min(0) @Max(MAX) amountMinor!: number;
  @Matches(CUR) currency!: string;
  @IsIn(['ACTUAL', 'ESTIMATE']) basis!: string;
  @IsString() @MinLength(2) @MaxLength(120) sourceRef!: string;
}
export class RefreshDto {
  @IsOptional() @IsInt() @Min(1) @Max(365) stalledCaseDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1000) maxActiveCasesPerCoordinator?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000) cancellationAlertCount?: number;
}
export class ActionDto {
  @IsIn(['UNDER_REVIEW', 'ASSIGNED', 'APPROVAL_REQUIRED', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'VERIFIED', 'DISMISSED', 'REOPENED']) to!: string;
  @IsOptional() @Matches(REF) assigneeSub?: string;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(500) measuredOutcome?: string;
}
export class TwinBaselineDto {
  @Matches(CUR) currency!: string;
  @IsInt() @Min(0) @Max(100000) casesPerMonth!: number;
  @IsInt() @Min(0) @Max(MAX) avgRevenueMinor!: number;
  @IsInt() @Min(0) @Max(MAX) avgHotelCostMinor!: number;
  @IsInt() @Min(0) @Max(MAX) avgTransportCostMinor!: number;
  @IsInt() @Min(0) @Max(MAX) avgOtherVariableCostMinor!: number;
  @IsInt() @Min(0) @Max(10000) coordinators!: number;
  @IsInt() @Min(0) @Max(10000) casesPerCoordinator!: number;
  @IsInt() @Min(0) @Max(MAX) coordinatorMonthlyCostMinor!: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) fleetVehicles?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) tripsPerVehicle?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) avgTripsPerCase?: number;
}
export class TwinChangeDto {
  @IsOptional() @IsInt() @Min(-10000) @Max(100000) casesDeltaBps?: number;
  @IsOptional() @IsInt() @Min(-10000) @Max(100000) priceDeltaBps?: number;
  @IsOptional() @IsInt() @Min(-10000) @Max(100000) hotelCostDeltaBps?: number;
  @IsOptional() @IsInt() @Min(-10000) @Max(100000) transportCostDeltaBps?: number;
  @IsOptional() @IsInt() @Min(-10000) @Max(10000) coordinatorsDelta?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX) outsourcedTransportPerCaseMinor?: number;
}
export class TwinDto {
  @ValidateNested() @Type(() => TwinBaselineDto) baseline!: TwinBaselineDto;
  @ValidateNested() @Type(() => TwinChangeDto) change!: TwinChangeDto;
}
export class WorkspaceQuery {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) market?: string;
  @IsOptional() @Matches(REF) agencyRef?: string;
  @IsOptional() @Matches(REF) facilityRef?: string;
  @IsOptional() @Matches(REF) clinicianRef?: string;
  @IsOptional() @Matches(REF) procedureId?: string;
  @IsOptional() @Matches(REF) source?: string;
  @IsOptional() @Matches(REF) feeState?: string;
  @IsOptional() @Matches(REF) investigationState?: string;
}
export class DirectPaymentDto {
  @IsInt() @Min(1) @Max(MAX) amountMinor!: number;
  @Matches(CUR) currency!: string;
  @IsIn(['CASH', 'BANK_TRANSFER', 'CARD_TERMINAL', 'OTHER']) method!: string;
  @Matches(REF) reference!: string;
  @IsString() paidOn!: string;
}
export class DirectPaymentAnswerDto { @IsBoolean() confirmed!: boolean }
