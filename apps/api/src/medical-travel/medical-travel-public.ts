/** Public façade of the medical travel context (agencies, packages, quotations, agency operations). Other contexts read through MedicalTravelReadService only. */
export { MedicalTravelModule } from './medical-travel.module';
export { MedicalTravelReadService } from './read.service';
export { AGENCY_ROLES, type AgencyRole } from './medical-travel.policy';
