-- Surgical & Medical Tourism V2, waves 2, 3 and 5. Additive only.

CREATE TABLE "TravelAgency" (
    "id" TEXT NOT NULL,
    "orgRef" TEXT,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "country" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "licenceAuthority" TEXT NOT NULL,
    "licenceNumber" TEXT NOT NULL,
    "licenceScope" TEXT NOT NULL DEFAULT '',
    "licenceValidTo" TIMESTAMP(3),
    "insuranceEvidenceRef" TEXT,
    "kiorexAgreementRef" TEXT,
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sourceMarkets" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "destinations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "services" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "supportContact" TEXT NOT NULL DEFAULT '',
    "operatingMode" TEXT NOT NULL DEFAULT 'STANDALONE',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "statusReason" TEXT,
    "createdBy" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelAgency_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelAgencyMember" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "addedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelAgencyMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelAgreement" (
    "id" TEXT NOT NULL,
    "agreementRef" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "agencyId" TEXT NOT NULL,
    "counterpartyKind" TEXT NOT NULL,
    "counterpartyId" TEXT NOT NULL,
    "coversPractitionerServices" BOOLEAN NOT NULL DEFAULT false,
    "exclusive" BOOLEAN NOT NULL DEFAULT false,
    "procedureIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "priceTermsJson" JSONB NOT NULL DEFAULT '{}',
    "settlementSchedule" TEXT NOT NULL DEFAULT '',
    "cancellationPolicy" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),
    "proposedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "endedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelAgreement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SurgicalDirectOffer" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "practitionerId" TEXT NOT NULL,
    "procedureId" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "priceFromMinor" INTEGER,
    "priceToMinor" INTEGER,
    "includes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excludes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "priceValidTo" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalDirectOffer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SurgicalBookingRequest" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "patientSub" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "practitionerId" TEXT NOT NULL,
    "procedureId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "decidedBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalBookingRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelPackage" (
    "id" TEXT NOT NULL,
    "packageRef" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "agencyId" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "procedureId" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "optionsJson" JSONB NOT NULL DEFAULT '[]',
    "componentsJson" JSONB NOT NULL DEFAULT '[]',
    "discountMinor" INTEGER NOT NULL DEFAULT 0,
    "priceMinor" INTEGER NOT NULL DEFAULT 0,
    "priceValidTo" TIMESTAMP(3),
    "cancellationTerms" TEXT NOT NULL DEFAULT '',
    "refundTerms" TEXT NOT NULL DEFAULT '',
    "accommodationCategory" TEXT NOT NULL DEFAULT '',
    "transportCategory" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT NOT NULL,
    "submittedBy" TEXT,
    "publishedBy" TEXT,
    "publishedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelPackage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelInquiry" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "patientSub" TEXT,
    "leadId" TEXT,
    "packageId" TEXT,
    "procedureId" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "sourceCountry" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT 'en',
    "groupRef" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "practitionerId" TEXT,
    "facilityId" TEXT,
    "surgicalCaseId" TEXT,
    "coordinatorSub" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelInquiry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelQuotation" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "currency" TEXT NOT NULL,
    "linesJson" JSONB NOT NULL,
    "totalMinor" INTEGER NOT NULL,
    "practitionerId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "cancellationTerms" TEXT NOT NULL DEFAULT '',
    "refundTerms" TEXT NOT NULL DEFAULT '',
    "amendmentReason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "quoteHash" TEXT NOT NULL,
    "issuedBy" TEXT NOT NULL,
    "acceptedBy" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelQuotation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelLead" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "contactKey" TEXT,
    "source" TEXT NOT NULL DEFAULT 'DIRECT',
    "referralSource" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "language" TEXT NOT NULL DEFAULT 'en',
    "preferredChannel" TEXT NOT NULL DEFAULT 'PHONE',
    "coordinatorSub" TEXT,
    "lostReason" TEXT,
    "qualification" TEXT NOT NULL DEFAULT 'UNQUALIFIED',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelLead_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelLeadActivity" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "dueAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "actorSub" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelLeadActivity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelSupplier" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT '',
    "contact" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelSupplier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelSupplierContract" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "serviceScope" TEXT NOT NULL,
    "ratesJson" JSONB NOT NULL DEFAULT '[]',
    "availabilityRules" TEXT NOT NULL DEFAULT '',
    "paymentTerms" TEXT NOT NULL DEFAULT '',
    "cancellationTerms" TEXT NOT NULL DEFAULT '',
    "slaTerms" TEXT NOT NULL DEFAULT '',
    "liabilityTerms" TEXT NOT NULL DEFAULT '',
    "documentRefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelSupplierContract_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelTrip" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "inquiryId" TEXT,
    "leadId" TEXT,
    "surgicalCaseId" TEXT,
    "patientSub" TEXT,
    "travellerName" TEXT NOT NULL,
    "companions" INTEGER NOT NULL DEFAULT 0,
    "language" TEXT NOT NULL DEFAULT 'en',
    "coordinatorSub" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNING',
    "handoverNote" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelTrip_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelItineraryItem" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "responsibleKind" TEXT NOT NULL,
    "responsibleRef" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "location" TEXT NOT NULL DEFAULT '',
    "dependsOn" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "instructions" TEXT NOT NULL DEFAULT '',
    "confirmationRef" TEXT,
    "atRisk" BOOLEAN NOT NULL DEFAULT false,
    "historyJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelItineraryItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelAccommodation" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "roomCategory" TEXT NOT NULL,
    "checkIn" TIMESTAMP(3) NOT NULL,
    "checkOut" TIMESTAMP(3) NOT NULL,
    "companionRooms" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "bookingRef" TEXT,
    "rateMinor" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "invoiceRef" TEXT,
    "invoiceMinor" INTEGER,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelAccommodation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelVehicle" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "documentsValidTo" TIMESTAMP(3),
    "maintenanceDueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelVehicle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelDriver" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "sub" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "licenceValidTo" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelDriver_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TravelDispatch" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "pickup" TEXT NOT NULL,
    "dropoff" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "passengers" INTEGER NOT NULL DEFAULT 1,
    "vehicleId" TEXT,
    "driverId" TEXT,
    "supplierId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "flightRef" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "expenseMinor" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "incident" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelDispatch_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TravelAgency_status_market_idx" ON "TravelAgency"("status", "market");

CREATE UNIQUE INDEX "TravelAgency_market_licenceAuthority_licenceNumber_key" ON "TravelAgency"("market", "licenceAuthority", "licenceNumber");

CREATE INDEX "TravelAgencyMember_sub_idx" ON "TravelAgencyMember"("sub");

CREATE UNIQUE INDEX "TravelAgencyMember_agencyId_sub_key" ON "TravelAgencyMember"("agencyId", "sub");

CREATE INDEX "TravelAgreement_agencyId_status_idx" ON "TravelAgreement"("agencyId", "status");

CREATE INDEX "TravelAgreement_counterpartyKind_counterpartyId_status_idx" ON "TravelAgreement"("counterpartyKind", "counterpartyId", "status");

CREATE UNIQUE INDEX "TravelAgreement_agreementRef_version_key" ON "TravelAgreement"("agreementRef", "version");

CREATE INDEX "SurgicalDirectOffer_procedureId_market_status_idx" ON "SurgicalDirectOffer"("procedureId", "market", "status");

CREATE UNIQUE INDEX "SurgicalDirectOffer_facilityId_practitionerId_procedureId_key" ON "SurgicalDirectOffer"("facilityId", "practitionerId", "procedureId");

CREATE UNIQUE INDEX "SurgicalBookingRequest_caseId_key" ON "SurgicalBookingRequest"("caseId");

CREATE INDEX "SurgicalBookingRequest_facilityId_status_idx" ON "SurgicalBookingRequest"("facilityId", "status");

CREATE INDEX "TravelPackage_procedureId_market_status_idx" ON "TravelPackage"("procedureId", "market", "status");

CREATE INDEX "TravelPackage_agencyId_status_idx" ON "TravelPackage"("agencyId", "status");

CREATE UNIQUE INDEX "TravelPackage_packageRef_version_key" ON "TravelPackage"("packageRef", "version");

CREATE INDEX "TravelInquiry_agencyId_status_idx" ON "TravelInquiry"("agencyId", "status");

CREATE INDEX "TravelInquiry_patientSub_idx" ON "TravelInquiry"("patientSub");

CREATE INDEX "TravelInquiry_surgicalCaseId_idx" ON "TravelInquiry"("surgicalCaseId");

CREATE INDEX "TravelQuotation_agencyId_status_idx" ON "TravelQuotation"("agencyId", "status");

CREATE UNIQUE INDEX "TravelQuotation_inquiryId_revision_key" ON "TravelQuotation"("inquiryId", "revision");

CREATE INDEX "TravelLead_agencyId_status_idx" ON "TravelLead"("agencyId", "status");

CREATE INDEX "TravelLead_agencyId_contactKey_idx" ON "TravelLead"("agencyId", "contactKey");

CREATE INDEX "TravelLeadActivity_agencyId_leadId_idx" ON "TravelLeadActivity"("agencyId", "leadId");

CREATE INDEX "TravelLeadActivity_agencyId_kind_doneAt_idx" ON "TravelLeadActivity"("agencyId", "kind", "doneAt");

CREATE INDEX "TravelSupplier_agencyId_kind_idx" ON "TravelSupplier"("agencyId", "kind");

CREATE INDEX "TravelSupplierContract_agencyId_status_idx" ON "TravelSupplierContract"("agencyId", "status");

CREATE UNIQUE INDEX "TravelSupplierContract_supplierId_version_key" ON "TravelSupplierContract"("supplierId", "version");

CREATE INDEX "TravelTrip_agencyId_status_idx" ON "TravelTrip"("agencyId", "status");

CREATE INDEX "TravelTrip_patientSub_idx" ON "TravelTrip"("patientSub");

CREATE UNIQUE INDEX "TravelTrip_agencyId_reference_key" ON "TravelTrip"("agencyId", "reference");

CREATE INDEX "TravelItineraryItem_tripId_startsAt_idx" ON "TravelItineraryItem"("tripId", "startsAt");

CREATE INDEX "TravelAccommodation_agencyId_tripId_idx" ON "TravelAccommodation"("agencyId", "tripId");

CREATE UNIQUE INDEX "TravelVehicle_agencyId_plate_key" ON "TravelVehicle"("agencyId", "plate");

CREATE INDEX "TravelDriver_agencyId_idx" ON "TravelDriver"("agencyId");

CREATE INDEX "TravelDriver_sub_idx" ON "TravelDriver"("sub");

CREATE INDEX "TravelDispatch_agencyId_startsAt_idx" ON "TravelDispatch"("agencyId", "startsAt");

CREATE INDEX "TravelDispatch_driverId_startsAt_idx" ON "TravelDispatch"("driverId", "startsAt");

CREATE INDEX "TravelDispatch_vehicleId_startsAt_idx" ON "TravelDispatch"("vehicleId", "startsAt");
