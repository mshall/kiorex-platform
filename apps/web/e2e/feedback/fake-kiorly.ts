// The apps/api test FakeKiorly on a fixed port for the feedback e2e stack: two SYNTHETIC listings and free times, nothing else. Never a real Kiorly.
import { createServer } from 'node:http';
import { FakeKiorly } from '../../../api/test/fake-kiorly';

const port = Number(process.argv[2] ?? 4753);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test double's handler is private; this runner only wires it to a fixed port
const k = new FakeKiorly() as any;
const day = (h: number) => { const s = new Date(Date.now() + h * 3600_000); s.setUTCMinutes(0, 0, 0); return { startsAt: s.toISOString(), endsAt: new Date(s.getTime() + 30 * 60_000).toISOString() }; };
k.reset?.();
k.slots = [day(26), day(27), day(50), day(51), day(74)];
k.providers = [
  FakeKiorly.provider({ id: 'lst_e2e_sara', nameEn: 'Dr Sara Hassan', nameAr: 'د. سارة حسن', specialty: 'dermatology', fee: 450 }),
  FakeKiorly.provider({ id: 'lst_e2e_omar', clinicId: 'cl_2', clinicianId: 'dr_2', nameEn: 'Dr Omar Fathy', nameAr: 'د. عمر فتحي', specialty: 'dermatology', fee: 350, gender: 'MALE' }),
];
k.server = createServer((req, res) => void k.handle(req, res));
k.server.listen(port, '127.0.0.1', () => process.stdout.write(`[fake-kiorly] :${port}\n`));
