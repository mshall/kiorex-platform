import { Injectable } from '@nestjs/common';
import { ImagingBookRequest, ImagingFacilityFacts, ImagingPort, ImagingPortError, ImagingServiceFacts } from './imaging.port';

const FUTURE = new Date(Date.now() + 400 * 86400_000).toISOString();

/**
 * Mocked kiorly-radiology adapter. SYNTHETIC data only (no real centre, patient or licence number), in memory, no network. Tests mutate `state` (switches, outages, refusals)
 * to exercise the marketplace; the demo seed uses the defaults. It mimics the real product's contract: the centre re-verifies the referral digest and refuses a booking whose
 * switches are off, and `book` is idempotent on `sourceRef`.
 */
@Injectable()
export class MockImagingAdapter implements ImagingPort {
  state = MockImagingAdapter.fresh();
  static fresh() {
    const facilities: ImagingFacilityFacts[] = [
      { facilityId: 'mock-rad-1', name: 'Mock Nile Imaging Centre', nameAr: 'مركز النيل التجريبي للأشعة', governorate: 'Cairo', area: 'Nasr City', licenceNo: 'MOCK-FAC-001', licenceValidUntil: FUTURE, radiationLicenceNo: 'MOCK-RAD-001', radiationLicenceValidUntil: FUTURE, modalities: ['XR', 'US', 'CT', 'MR'] },
      { facilityId: 'mock-rad-2', name: 'Mock Delta Ultrasound Clinic', nameAr: 'عيادة الدلتا التجريبية للموجات فوق الصوتية', governorate: 'Dakahlia', area: 'Mansoura', licenceNo: 'MOCK-FAC-002', licenceValidUntil: FUTURE, modalities: ['US'] },
    ];
    const on = { organization: true, branch: true, department: true, service: true };
    const services: ImagingServiceFacts[] = [
      { serviceId: 'mock-svc-xr', facilityId: 'mock-rad-1', modality: 'XR', code: 'XR-CHEST', nameEn: 'Chest X-ray (PA)', nameAr: 'أشعة سينية على الصدر', priceMinor: 40000, currency: 'EGP', switches: { ...on } },
      { serviceId: 'mock-svc-ct', facilityId: 'mock-rad-1', modality: 'CT', code: 'CT-HEAD', nameEn: 'CT head', nameAr: 'أشعة مقطعية على الرأس', priceMinor: 220000, currency: 'EGP', switches: { ...on } },
      { serviceId: 'mock-svc-us', facilityId: 'mock-rad-1', modality: 'US', code: 'US-ABD', nameEn: 'Abdominal ultrasound', nameAr: 'موجات فوق صوتية على البطن', priceMinor: 60000, currency: 'EGP', switches: { ...on } },
      { serviceId: 'mock-svc-us2', facilityId: 'mock-rad-2', modality: 'US', code: 'US-OB', nameEn: 'Obstetric ultrasound', nameAr: 'موجات فوق صوتية للحمل', priceMinor: 50000, currency: 'EGP', switches: { ...on } },
    ];
    return { facilities, services, bookings: new Map<string, { bookingRef: string; req: ImagingBookRequest; cancelled: boolean }>(), relayed: [] as Record<string, unknown>[], outage: false, refuseBook: null as string | null, sent: 0 };
  }
  reset() { this.state = MockImagingAdapter.fresh(); }
  private guard() { if (this.state.outage) throw new ImagingPortError('CENTRE_UNREACHABLE', true); }

  async facilities() { this.guard(); return this.state.facilities.map((f) => ({ ...f })); }
  async services(facilityId: string) { this.guard(); return this.state.services.filter((s) => s.facilityId === facilityId).map((s) => ({ ...s, switches: { ...s.switches } })); }
  async slots(facilityId: string, serviceId: string, from: string, to: string) {
    this.guard();
    if (!this.state.services.some((s) => s.facilityId === facilityId && s.serviceId === serviceId)) throw new ImagingPortError('SERVICE_NOT_FOUND');
    const out: { startsAt: string; endsAt: string }[] = [];
    const f = new Date(from); const t = new Date(to);
    for (let d = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate(), 9)); d < t && out.length < 40; d = new Date(d.getTime() + 30 * 60_000)) {
      if (d < f) continue;
      if (d.getUTCHours() >= 15) { d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 8, 30)); continue; }
      out.push({ startsAt: d.toISOString(), endsAt: new Date(d.getTime() + 30 * 60_000).toISOString() });
    }
    return out;
  }
  async book(req: ImagingBookRequest) {
    this.guard();
    const have = this.state.bookings.get(req.sourceRef);
    if (have) return { bookingRef: have.bookingRef, status: 'CONFIRMED' as const, created: false };
    if (this.state.refuseBook) throw new ImagingPortError(this.state.refuseBook);
    const svc = this.state.services.find((s) => s.facilityId === req.facilityId && s.serviceId === req.serviceId);
    if (!svc) throw new ImagingPortError('SERVICE_NOT_FOUND');
    if (Object.values(svc.switches).some((v) => !v)) throw new ImagingPortError('MARKETPLACE_SWITCH_OFF'); // the centre applies its own switches too
    if (!req.referral?.referralId || !/^[a-f0-9]{64}$/.test(req.referral.digestSha256)) throw new ImagingPortError('REFERRAL_REQUIRED');
    const bookingRef = `mock-rb-${this.state.bookings.size + 1}`;
    this.state.bookings.set(req.sourceRef, { bookingRef, req, cancelled: false });
    this.state.sent++;
    return { bookingRef, status: 'CONFIRMED' as const, created: true };
  }
  async cancel(sourceRef: string) {
    this.guard();
    const b = this.state.bookings.get(sourceRef);
    if (b) b.cancelled = true;
    return { status: 'CANCELLED' as const };
  }
  async relayReferralEvent(envelope: Record<string, unknown>) {
    this.guard();
    const dup = this.state.relayed.some((e) => e.eventId === envelope.eventId);
    if (!dup) this.state.relayed.push(envelope);
    return { duplicate: dup };
  }
}
