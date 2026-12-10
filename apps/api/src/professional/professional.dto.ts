import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { CATEGORIES } from './calendar.service';

const REF = /^[A-Za-z0-9_.:-]{1,128}$/;
export const PRODUCT_SOURCES = ['CLINIC', 'DENTAL', 'HOSPITAL', 'NURSE', 'TELEMEDICINE', 'MEDICAL_TRAVEL'] as const;

export class WorkingHourDto {
  @IsOptional() @Matches(REF) facilityId?: string;
  @IsInt() @Min(0) @Max(6) weekday!: number;
  @IsInt() @Min(0) @Max(1439) startMinute!: number;
  @IsInt() @Min(1) @Max(1440) endMinute!: number;
  @IsString() @MaxLength(64) timezone!: string;
}
export class WorkingHoursDto { @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => WorkingHourDto) hours!: WorkingHourDto[] }

export class BlockDto {
  @IsISO8601() startsAt!: string;
  @IsISO8601() endsAt!: string;
  @IsOptional() @IsString() @MaxLength(120) title?: string;
}

export class PractitionerHoldDto {
  @Matches(REF) practitionerId!: string;
  @Matches(REF) reference!: string;
  @IsIn(CATEGORIES.filter((c) => c !== 'PERSONAL_BLOCK')) category!: string;
  @IsISO8601() startsAt!: string;
  @IsISO8601() endsAt!: string;
  @IsOptional() @IsInt() @Min(0) @Max(480) prepMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(480) recoveryMin?: number;
  @IsOptional() @IsInt() @Min(60) @Max(86400) holdTtlSeconds?: number;
}

export class ProductBookingDto {
  /** The organisation and the practitioner record as the product knows them; operations must have linked the pair. */
  @Matches(REF) orgRef!: string;
  @Matches(REF) practitionerRef!: string;
  @Matches(REF) reference!: string;
  @IsIn(PRODUCT_SOURCES) source!: string;
  @IsIn(CATEGORIES.filter((c) => c !== 'PERSONAL_BLOCK')) category!: string;
  @IsISO8601() startsAt!: string;
  @IsISO8601() endsAt!: string;
  @IsOptional() @IsInt() @Min(0) @Max(480) prepMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(480) recoveryMin?: number;
  @IsOptional() @IsInt() @Min(60) @Max(86400) holdTtlSeconds?: number;
}
export class ProductRefDto {
  @Matches(REF) orgRef!: string;
  @Matches(REF) reference!: string;
  @IsIn(PRODUCT_SOURCES) source!: string;
}
export class ProductAvailabilityDto {
  @Matches(REF) orgRef!: string;
  @Matches(REF) practitionerRef!: string;
  @IsISO8601() from!: string;
  @IsISO8601() to!: string;
}

export class ProfileDto {
  @IsOptional() @IsBoolean() published?: boolean;
  @IsOptional() @IsString() @MaxLength(1500) bioEn?: string;
  @IsOptional() @IsString() @MaxLength(1500) bioAr?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(20, { each: true }) languages?: string[];
  @IsOptional() @IsArray() @IsIn(['IN_CLINIC', 'ONLINE', 'HOME'], { each: true }) consultationTypes?: string[];
  @IsOptional() @IsBoolean() showAffiliations?: boolean;
}

export class LinkDto {
  @Matches(REF) practitionerId!: string;
  @IsIn(['KIOREX_PROVIDER', ...PRODUCT_SOURCES]) product!: string;
  @IsOptional() @Matches(REF) orgRef?: string;
  @Matches(REF) externalRef!: string;
  @IsOptional() @IsBoolean() requiresSync?: boolean;
}
export class FinanceGrantDto {
  @Matches(REF) sub!: string;
  @Matches(REF) orgRef!: string;
  @IsBoolean() active!: boolean;
}
