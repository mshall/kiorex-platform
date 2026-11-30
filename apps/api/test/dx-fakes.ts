// Fake Kiorly Clinic (providers + slots) and fake Kiorly Lab (tests, prices, slots, order intake) for the diagnostics private stack (e2e/dx/stack.mjs).
// Same contract-faithful fakes the API integration tests use. Ephemeral loopback ports are written to the state file; synthetic data only.
import { writeFileSync } from "node:fs";
import { FakeKiorly } from "./fake-kiorly";
import { FakePartner } from "./fake-partner";

const out = process.argv[2];
const slot = (hours: number) => { const s = new Date(Date.now() + hours * 3600_000); s.setUTCMinutes(0, 0, 0); return { startsAt: s.toISOString(), endsAt: new Date(s.getTime() + 30 * 60_000).toISOString() }; };

async function main() {
  const clinic = await new FakeKiorly().start();
  clinic.providers.push(FakeKiorly.provider({ id: "lst_dx1", clinicianId: "dr_dx1", nameEn: "Dr Synthetic Tele", nameAr: "د. تجريبي" }));
  const t = new Date(Date.now() + 10 * 60_000); // a visit starting in 10 minutes: the telemedicine order is issued for it
  clinic.slots = Array.from({ length: 8 }, (_, i) => { const a = new Date(t.getTime() + i * 60 * 60_000); return { startsAt: a.toISOString(), endsAt: new Date(a.getTime() + 30 * 60_000).toISOString() }; }); // one per run is enough; spare ones keep re-runs on the same stack working
  const lab = await new FakePartner("lab").start();
  lab.labTests = [
    { labId: "lab_1", labName: "Nile Lab", code: "CBC", name: "Complete blood count", nameAr: "صورة دم كاملة", priceMinor: 15000, sampleType: "blood", homeCollection: true },
    { labId: "lab_1", labName: "Nile Lab", code: "TSH", name: "Thyroid stimulating hormone", priceMinor: 20000, sampleType: "blood", homeCollection: true },
    { labId: "lab_2", labName: "Cairo Lab", code: "CBC", name: "Complete blood count", priceMinor: 9000, sampleType: "blood", homeCollection: false },
    { labId: "lab_2", labName: "Cairo Lab", code: "TSH", name: "TSH", priceMinor: 12000, sampleType: "blood", homeCollection: false },
    { labId: "lab_3", labName: "Partial Lab", code: "CBC", name: "Complete blood count", priceMinor: 1000, sampleType: "blood", homeCollection: true },
  ] as typeof lab.labTests;
  lab.slots = [slot(30), slot(31), slot(32), slot(33), slot(34), slot(35)];
  writeFileSync(out, JSON.stringify({ kiorly: clinic.port, lab: lab.port }));
  console.log(`[dx-fakes] clinic :${clinic.port} lab :${lab.port}`);
  setInterval(() => undefined, 1 << 30);
}
void main();
