import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

/**
 * Phase D1: explicit allowlisted request DTOs. The global ValidationPipe runs with `whitelist: true`, so anything not declared here (patientSub, orgRef, clinicianRef, caseId, actor,
 * readiness / consent / money / ownership fields, client clocks) never reaches the service. Route parameters are the only source of resource ids.
 */
const REF = /^[A-Za-z0-9_.:-]{1,80}$/;
export class ProcedureDraftDto {
  @Matches(/^[a-z0-9_]{3,64}$/) procedureId!: string;
  @IsString() @MaxLength(60) specialty!: string;
  @IsString() @MaxLength(200) nameEn!: string;
  @IsString() @MaxLength(200) nameAr!: string;
  @IsOptional() @IsString() @MaxLength(4000) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(4000) descriptionAr?: string;
  @IsOptional() @IsIn(['LOW', 'MODERATE', 'HIGH', 'COMPLEX']) complexity?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) facilityRequirements?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) privilegeRequirements?: string[];
}
export class PublishProcedureDto { @Matches(/^[A-Z]{2}$/) market!: string }
export class PackageCreateDto {
  @Matches(/^[A-Za-z0-9_.-]{3,64}$/) templateId!: string;
  @IsIn(['MEDICAL_ONLY', 'COMPLETE_MEDICAL', 'DOMESTIC_ASSISTED', 'INTERNATIONAL_TRAVEL', 'ENTERPRISE_SPONSORED']) operatingModel!: string;
  @Matches(/^[A-Z]{2}$/) market!: string;
  @Matches(/^[a-z0-9_]{3,64}$/) procedureId!: string;
  @Matches(/^[A-Z]{3}$/) currency!: string;
  @IsArray() @ArrayMaxSize(100) components!: Array<Record<string, unknown>>;
}
export class CreateCaseDto {
  @IsOptional() @Matches(/^[A-Z]{2}$/) market?: string;
  @IsOptional() @Matches(/^[a-z0-9_]{3,64}$/) procedureId?: string;
  @IsOptional() @IsIn(['MEDICAL_ONLY', 'COMPLETE_MEDICAL', 'DOMESTIC_ASSISTED', 'INTERNATIONAL_TRAVEL', 'ENTERPRISE_SPONSORED']) operatingModel?: string;
  @IsOptional() @IsIn(['ar', 'en']) preferredLanguage?: string;
  /** Patient-submitted intake ONLY. Reserved (system/clinical/financial) keys are refused at any depth by the service. */
  @IsOptional() @IsObject() intakeJson?: Record<string, unknown>;
}
export class CoordinatorDto { @Matches(REF) coordinatorRef!: string }
export class ClinicianAssignDto { @Matches(REF) clinicianRef!: string; @IsString() @MinLength(5) @MaxLength(500) reason!: string }
export class FacilityAssignDto { @Matches(REF) facilityRef!: string; @Matches(REF) orgRef!: string }
export class ScopeDto {
  @Matches(REF) sub!: string;
  @IsIn(['FACILITY', 'TRAVEL_PARTNER']) kind!: string;
  @Matches(REF) ref!: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class RepresentativeDto {
  @Matches(REF) sub!: string;
  @IsIn(['GUARDIAN', 'REPRESENTATIVE']) role!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsIn(['QUOTE_ACCEPT', 'READ'], { each: true }) scopes?: string[];
  @IsOptional() @IsString() validUntil?: string;
}
export class AssessmentDto { @IsIn(['PENDING', 'ADDITIONAL_INFO_REQUIRED', 'PROPOSED', 'UNSUITABLE', 'REFERRED', 'COMPLETED']) state!: string }
export class ConsentDto { @Matches(/^[A-Za-z0-9_.-]{1,40}$/) docVersion!: string }
export class RevokeConsentDto { @IsString() @MinLength(3) @MaxLength(500) reason!: string }
export class EvidenceDto {
  @IsArray() @ArrayMaxSize(50) credentials!: Array<Record<string, unknown>>;
  @IsObject() privilegeRight!: Record<string, unknown>;
  @IsObject() facilityPrivilege!: Record<string, unknown>;
  @IsObject() facilityEligibility!: Record<string, unknown>;
  @IsArray() @ArrayMaxSize(100) checklist!: Array<Record<string, unknown>>;
  @IsBoolean() emergencyArrangementConfirmed!: boolean;
}
export class VerifyEvidenceDto { @IsBoolean() identityVerified!: boolean }
export class InsuranceDto {
  @IsIn(['UNKNOWN', 'PENDING_VERIFICATION', 'AUTHORIZED', 'DENIED', 'NOT_APPLICABLE']) state!: string;
  @IsOptional() @Matches(REF) evidenceRef?: string;
}
export class QuoteIssueDto {
  @IsString() @MaxLength(60) templateDbId!: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(2_000_000_000) depositRequiredMinor!: number;
  @IsString() @MaxLength(40) validUntil!: string;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(500) amendmentReason?: string;
}
export class ClearanceDto { @IsBoolean() approve!: boolean }
export class PhaseDto { @IsIn(['PRE_OPERATIVE', 'IN_PROGRESS', 'COMPLETED']) phase!: string }
export class DischargeDto { @IsObject() plan!: Record<string, unknown> }
export class InterpreterDto { @Matches(/^[a-z]{2,3}$/) language!: string; @IsIn(['NONE', 'REQUESTED', 'ASSIGNED', 'COMPLETED', 'CANCELLED']) status!: string }
export class CompanionDto { @Matches(REF) companionRef!: string; @IsOptional() @IsBoolean() accessToClinical?: boolean }
export class LinkOperationDto { @Matches(REF) clinicOperationExternalRef!: string }
export class FacilityHoldDto {
  @Matches(REF) resourceKey!: string;
  @IsString() @MaxLength(40) startsAt!: string;
  @IsString() @MaxLength(40) endsAt!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1440) ttlMinutes!: number;
}
export class HoldExtendDto { @Type(() => Number) @IsInt() @Min(1) @Max(1440) ttlMinutes!: number }
export class TravelCreateDto {
  @IsString() @MaxLength(60) caseId!: string;
  @IsIn(['ACCOMMODATION', 'TRANSPORT']) kind!: string;
  @Matches(REF) partnerId!: string;
  @IsObject() payload!: Record<string, unknown>;
  @IsOptional() @Matches(REF) resourceKey?: string;
  @IsOptional() @IsIn(['REQUESTED', 'HOLD']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1440) holdTtlMinutes?: number;
}
export class TravelConfirmDto { @Matches(REF) confirmationRef!: string }
export class AccommodationExtendDto { @IsString() @MaxLength(40) newCheckOut!: string }
export class DisruptionDto { @IsIn(['DELAYED_ARRIVAL', 'CANCELLED_TRAVEL', 'SURGERY_DATE_CHANGED', 'ACCOMMODATION_UNAVAILABLE', 'TRANSPORT_CANCELLED', 'EXTENDED_STAY', 'TRAVEL_NOT_CLEARED']) kind!: string; @IsString() @MaxLength(60) caseRef!: string }
export class AiAssistDto { @IsString() @MaxLength(200) intent!: string; @IsOptional() @IsString() @MaxLength(8000) untrustedText?: string; @IsOptional() @IsString() @MaxLength(80) toolName?: string }
export class RefundPreviewDto { @IsArray() @ArrayMaxSize(100) lines!: Array<Record<string, unknown>>; @IsString() @MaxLength(60) reason!: string }
export class EconomicsDto { @IsObject() snapshot!: Record<string, unknown>; @IsOptional() @IsObject() costs?: Record<string, unknown> }
export class FacilityResourceDto { @Matches(REF) facilityRef!: string; @Matches(REF) resourceKey!: string; @IsIn(['THEATRE', 'BED', 'ICU_BED', 'EQUIPMENT']) kind!: string; @IsOptional() @IsBoolean() active?: boolean }
export class EvidenceInvalidateDto { @Matches(REF) clinicianRef!: string; @IsIn(['REVOKED', 'DOWNGRADED']) kind!: string; @IsString() @MinLength(5) @MaxLength(500) reason!: string }

const ID = /^[A-Za-z0-9_.-]{3,64}$/;
export class RegistryPractitionerDto {
  @Matches(/^[A-Z]{2}$/) market!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameAr!: string;
  @IsString() @MaxLength(60) specialty!: string;
  @Matches(ID) licenceAuthority!: string;
  @Matches(ID) licenceNumber!: string;
  @IsOptional() @IsISO8601() licenceValidTo?: string;
  @IsOptional() @Matches(REF) accountSub?: string;
}
export class RegistryFacilityDto {
  @IsOptional() @Matches(ID) id?: string;
  @IsOptional() @Matches(ID) parentId?: string;
  @Matches(/^[A-Z]{2}$/) market!: string;
  @IsIn(['HOSPITAL', 'SURGICAL_CENTER', 'CLINIC']) kind!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameAr!: string;
  @Matches(ID) licenceAuthority!: string;
  @Matches(ID) licenceNumber!: string;
  @IsOptional() @IsISO8601() licenceValidTo?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(200) @Matches(/^[a-z0-9_]{3,64}$/, { each: true }) procedureCapabilities?: string[];
}
export class RegistryStatusDto {
  @IsIn(['VERIFIED', 'SUSPENDED']) status!: 'VERIFIED' | 'SUSPENDED';
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}
export class AffiliationRequestDto {
  @Matches(ID) practitionerId!: string;
  @Matches(ID) facilityId!: string;
  @IsOptional() @IsISO8601() validTo?: string;
}
export class AffiliationDecisionDto { @IsIn(['ACTIVE', 'REJECTED']) decision!: 'ACTIVE' | 'REJECTED' }
export class AffiliationEndDto {
  @IsIn(['SUSPENDED', 'REVOKED']) status!: 'SUSPENDED' | 'REVOKED';
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}
export class PrivilegeGrantDto {
  @Matches(/^[a-z0-9_]{3,64}$/) procedureId!: string;
  @Matches(REF) evidenceRef!: string;
  @IsOptional() @IsISO8601() validTo?: string;
}
