import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Public, read-only facts for other bounded contexts (revenue assurance, analytics). Callers do their own authorization: every method is
 * keyed by agency or by case, never "everything". No supplier rates, internal costs or CRM records are exposed here.
 */
@Injectable()
export class MedicalTravelReadService {
  constructor(private readonly prisma: PrismaService) {}

  /** Marketplace inquiries of one agency: the acquisition facts (origin, time, patient request group). */
  inquiries(agencyId: string, since?: Date) {
    return this.prisma.travelInquiry.findMany({
      where: { agencyId, ...(since ? { createdAt: { gte: since } } : {}) },
      select: { id: true, agencyId: true, origin: true, patientSub: true, procedureId: true, market: true, groupRef: true, status: true, surgicalCaseId: true, practitionerId: true, facilityId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Every agreement version of the agency, so a caller can snapshot the one in force at a moment. */
  agreements(agencyId: string) {
    return this.prisma.travelAgreement.findMany({ where: { agencyId }, orderBy: [{ agreementRef: 'asc' }, { version: 'asc' }] });
  }

  /** What was sold on one surgical case through an agency: inquiry, accepted quotation and trip status. Null for a case with no agency. */
  async caseFacts(surgicalCaseId: string) {
    const inquiry = await this.prisma.travelInquiry.findFirst({ where: { surgicalCaseId } });
    if (!inquiry) return null;
    const [quotation, trip] = await Promise.all([
      this.prisma.travelQuotation.findFirst({ where: { inquiryId: inquiry.id, status: 'ACCEPTED' } }),
      this.prisma.travelTrip.findFirst({ where: { agencyId: inquiry.agencyId, inquiryId: inquiry.id }, select: { id: true, status: true } }),
    ]);
    return { inquiryId: inquiry.id, agencyId: inquiry.agencyId, origin: inquiry.origin, inquiredAt: inquiry.createdAt, quotation, trip };
  }
}
