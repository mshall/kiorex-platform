import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsISO8601, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ENTITY_TYPES, MAPPING_PRODUCTS, ORG_CLASSIFICATIONS, PROFESSIONS, WORKFORCE_CATEGORIES, type EntityType } from './identity.types';
import { PLATFORM_SOURCES } from './identity-migration.service';

const ID = /^[A-Za-z0-9_.-]{1,80}$/;
const REF = /^[A-Za-z0-9_.:/-]{1,120}$/;
const MARKET = /^[A-Z]{2}$/;

class ReasonDto { @IsString() @MinLength(3) @MaxLength(500) reason!: string }

export class CreatePractitionerDto {
  @Matches(MARKET) market!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameAr!: string;
  @IsString() @MaxLength(60) specialty!: string;
  @Matches(ID) licenceAuthority!: string;
  @Matches(ID) licenceNumber!: string;
  @IsOptional() @IsISO8601() licenceValidTo?: string;
  @IsOptional() @Matches(REF) accountSub?: string;
  @IsOptional() @IsIn(PROFESSIONS) profession?: string;
  @IsOptional() @IsString() @MaxLength(200) displayName?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) subSpecialties?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) languages?: string[];
}
export class CreateFacilityDto {
  @Matches(MARKET) market!: string;
  @IsIn(['HOSPITAL', 'SURGICAL_CENTER', 'CLINIC', 'PHARMACY', 'LABORATORY', 'RADIOLOGY_CENTER', 'DENTAL_CLINIC', 'NURSING_CENTER']) kind!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameAr!: string;
  @Matches(ID) licenceAuthority!: string;
  @Matches(ID) licenceNumber!: string;
  @IsOptional() @IsISO8601() licenceValidTo?: string;
}
export class CreateOrganizationDto {
  @Matches(MARKET) market!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @IsIn(ORG_CLASSIFICATIONS, { each: true }) classifications!: string[];
  @IsString() @MinLength(2) @MaxLength(200) legalName!: string;
  @IsString() @MinLength(2) @MaxLength(200) legalNameAr!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) tradingNames?: string[];
  @Matches(ID) registrationAuthority!: string;
  @Matches(ID) registrationNumber!: string;
}
export class CreateBranchDto {
  @Matches(ID) organizationId!: string;
  @IsOptional() @Matches(ID) facilityId?: string;
  @Matches(MARKET) market!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameAr!: string;
  @IsOptional() @Matches(/^[A-Za-z_]+\/[A-Za-z_]+$/) timezone?: string;
  @IsOptional() @IsString() @MaxLength(400) address?: string;
}
export class CreateWorkforceDto {
  @Matches(MARKET) market!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(200) nameAr!: string;
  @IsIn(WORKFORCE_CATEGORIES) category!: string;
  @IsOptional() @Matches(REF) accountSub?: string;
}
export class StatusDto extends ReasonDto { @IsIn(['VERIFIED', 'SUSPENDED', 'CLOSED']) status!: 'VERIFIED' | 'SUSPENDED' | 'CLOSED' }
export class OperatorDto { @Matches(ID) organizationId!: string }
export class RegistrationDto {
  @IsIn(ENTITY_TYPES) entityType!: EntityType;
  @Matches(ID) entityId!: string;
  @Matches(MARKET) market!: string;
  @Matches(ID) authority!: string;
  @Matches(/^[A-Z_]{2,40}$/) scheme!: string;
  @IsString() @MinLength(1) @MaxLength(80) value!: string;
  @IsOptional() @IsISO8601() validTo?: string;
}
export class RevokeDto extends ReasonDto {}
export class MappingDto {
  @IsIn(ENTITY_TYPES) entityType!: EntityType;
  @Matches(ID) canonicalId!: string;
  @IsIn(MAPPING_PRODUCTS) product!: string;
  @IsOptional() @Matches(REF) sourceOrgRef?: string;
  @Matches(REF) localId!: string;
}
export class MappingStatusDto extends ReasonDto { @IsIn(['ACTIVE', 'SUSPENDED', 'REVOKED']) status!: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' }
export class ResolveDto {
  @IsIn(ENTITY_TYPES) entityType!: EntityType;
  @Matches(MARKET) market!: string;
  @Matches(ID) authority!: string;
  @IsString() @MinLength(1) @MaxLength(80) value!: string;
}
export class ScanDto { @IsIn(ENTITY_TYPES) entityType!: EntityType }
export class DismissDto { @IsString() @MinLength(3) @MaxLength(500) note!: string }

class EvidencedDto extends ReasonDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @Matches(REF, { each: true }) evidenceRefs!: string[];
}
export class MergeProposalDto extends EvidencedDto {
  @IsIn(ENTITY_TYPES) entityType!: EntityType;
  @Matches(ID) sourceId!: string;
  @Matches(ID) targetId!: string;
}
export class UnmergeProposalDto extends EvidencedDto { @Matches(ID) mergeRecordId!: string }
export class CorrectionProposalDto extends EvidencedDto {
  @IsIn(ENTITY_TYPES) entityType!: EntityType;
  @Matches(ID) id!: string;
  /** Field names are checked against the per-type allow list in the service. */
  @IsObject() changes!: Record<string, unknown>;
}
export class ApproveDto { @Matches(/^[a-f0-9]{64}$/) contentHash!: string }
export class RejectDto { @IsString() @MinLength(3) @MaxLength(500) note!: string }

export class SourceRecordDto {
  @IsIn(ENTITY_TYPES) entityType!: EntityType;
  @IsIn(MAPPING_PRODUCTS) product!: string;
  @IsOptional() @Matches(REF) sourceOrgRef?: string;
  @Matches(REF) localId!: string;
  @IsOptional() @Matches(MARKET) market?: string;
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @Matches(ID) authority?: string;
  @IsOptional() @IsString() @MaxLength(80) number?: string;
}
export class DryRunDto {
  /** Either a platform source to discover, or the records a product exported. */
  @IsOptional() @IsIn(PLATFORM_SOURCES) platformSource?: (typeof PLATFORM_SOURCES)[number];
  @IsOptional() @IsArray() @ArrayMaxSize(5000) @ValidateNested({ each: true }) @Type(() => SourceRecordDto) records?: SourceRecordDto[];
}
export class MigrationProposalDto extends EvidencedDto { @IsIn(['MIGRATION_APPLY', 'MIGRATION_ROLLBACK']) kind!: 'MIGRATION_APPLY' | 'MIGRATION_ROLLBACK' }
