import { Module } from '@nestjs/common';
import { AddressModule } from './address/address-public';
import { HomeCareModule } from './homecare/homecare-public';
import { AiGatewayModule, AssistantModule } from './ai-gateway/ai-gateway-public';
import { AuthModule } from './auth/auth-public';
import { BookingModule } from './booking/booking-public';
import { CatalogModule } from './catalog/catalog-public';
import { ControlPlaneModule } from './control-plane/control-plane-public';
import { EngagementModule } from './engagement/engagement-public';
import { HealthModule } from './health/health.module';
import { CampaignsModule, ReferralModule, RewardsModule, LifecycleModule, IntegrationsModule, GrowthModule, AttributionModelsModule, ExperimentsModule, SponsoredPromotionsModule, FraudModule, SeoAutomationModule, AutomationModule, RecommendationsModule, CohortsModule, MarketOnboardingModule } from './growth/growth-public';
import { CorporateModule } from './growth/corporate-public';
import { LoyaltyModule } from './growth/loyalty-public';
import { PaymentSignalsModule } from './growth/payment-signals-public';
import { PublicSiteModule } from './public-site/public-site-public';
import { WidgetModule } from './widget/widget-public';
import { AnalyticsModule } from './analytics/analytics-public';
import { MarketModule } from './market/market-public';
import { KiorlyMarketsModule } from './kiorly-markets/kiorly-markets-public';
import { PolicyModule } from './policy/policy-public';
import { MessagingModule } from './messaging/messaging-public';
import { ChannelConfigModule } from './channel-config/channel-config-public';
import { ProvidersModule } from './providers/providers-public';
import { KiorlyModule } from './kiorly/kiorly-public';
import { OpsModule } from './ops/ops.module';
import { CommsModule } from './comms/comms-public';
import { OnboardingImportModule } from './onboarding-import/onboarding-import-public';
import { PartnersModule } from './partners/partners-public';
import { PartnerOnboardingModule } from './partner-onboarding/partner-onboarding-public';
import { ProviderApplicationsModule } from './provider-applications/provider-applications-public';
import { ProviderOpsModule } from './provider-ops/provider-ops-public';
import { ProviderProvisioningModule } from './provider-provisioning/provider-provisioning-public';
import { PartnerLeadsModule } from './partner-leads/partner-leads-public';
import { LeadsModule } from './leads/leads-public';
import { SitePlansModule } from './site-plans/site-plans-public';
import { SeoSettingsModule } from './seo-settings/seo-settings-public';
import { ReferenceCatalogueModule } from './reference-catalogue/reference-catalogue-public';
import { OutboxModule } from './outbox/outbox-public';
import { LabModule } from './lab/lab-public';
import { ImagingModule } from './imaging/imaging-public';
import { DentalCareModule } from './dental-care/dental-care-public';
import { VerticalsModule } from './verticals/verticals-public';
import { DiagnosticsModule } from './diagnostics/diagnostics-public';
import { PharmacyModule } from './pharmacy/pharmacy-public';
import { ChannelsModule } from './channels/channels-public';
import { WaitlistModule } from './waitlist/waitlist-public';
import { RecordsModule } from './records/records-public';
import { RxRelayModule } from './rx-relay/rx-relay-public';
import { PassportModule } from './passport/passport-public';
import { PatientModule } from './patient/patient-public';
import { PayModule } from './pay/pay-public';
import { PatientPayModule } from './patient-pay/patient-pay-public';
import { CommissionsModule } from './commissions/commissions-public';
import { FinanceDocumentsModule } from './finance-documents/finance-documents-public';
import { TelemedicineModule } from './telemedicine/telemedicine-public';
import { PrismaModule } from './prisma/prisma.module';
import { TrustModule } from './trust/trust-public';
import { OnboardingKpisModule } from './onboarding-kpis/onboarding-kpis-public';
import { ProviderSuccessModule } from './provider-success/provider-success-public';
import { FeedbackModule } from './feedback/feedback-public';
import { ApplicantPortalModule } from './applicant-portal/applicant-portal-public';
import { ReliabilityModule } from './reliability/reliability-public';
import { WebhooksModule } from './webhooks/webhooks.module';

/** Modular monolith: order matters for APP_GUARD (auth before flag guard). Modules reach each other only via *-public.ts. */
@Module({
  imports: [PrismaModule, OutboxModule, MessagingModule, ChannelConfigModule, ProvidersModule, MarketModule, KiorlyMarketsModule, PolicyModule, AnalyticsModule, AuthModule, ControlPlaneModule, KiorlyModule, PatientModule, AddressModule, CatalogModule, EngagementModule, PayModule, PatientPayModule, CommissionsModule, FinanceDocumentsModule, BookingModule, TrustModule, FeedbackModule, ApplicantPortalModule, ReliabilityModule, AiGatewayModule, WebhooksModule, OpsModule, CommsModule, OnboardingImportModule, PartnerOnboardingModule, ProviderApplicationsModule, ProviderOpsModule, ProviderProvisioningModule, PartnerLeadsModule, LeadsModule, SitePlansModule, SeoSettingsModule, ReferenceCatalogueModule, RecordsModule, RxRelayModule, PassportModule, WaitlistModule, ChannelsModule, PharmacyModule, LabModule, ImagingModule, DentalCareModule, VerticalsModule, DiagnosticsModule, PartnersModule, TelemedicineModule, HomeCareModule, GrowthModule, CampaignsModule, ReferralModule, RewardsModule, LifecycleModule, IntegrationsModule, AttributionModelsModule, ExperimentsModule, SponsoredPromotionsModule, FraudModule, SeoAutomationModule, AutomationModule, RecommendationsModule, CohortsModule, MarketOnboardingModule, CorporateModule, LoyaltyModule, PaymentSignalsModule, AssistantModule, PublicSiteModule, WidgetModule, OnboardingKpisModule, ProviderSuccessModule, HealthModule],
})
export class AppModule {}
