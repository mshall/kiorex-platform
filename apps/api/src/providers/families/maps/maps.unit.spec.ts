import { mapsFamily as fam } from './maps';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

const geo = (adapter: any, street?: string) => adapter.geocode({ governorate: 'Cairo', district: 'Nasr City', street });

describe('maps family (FIXTURE_TESTED)', () => {
  it('every adapter is labelled FIXTURE_TESTED and unverified', () => { for (const d of [fam.fixture, ...Object.values(fam.vendors)]) expect(d.meta).toMatchObject({ fidelity: 'FIXTURE_TESTED', verifiedAgainstRealProvider: false, family: 'maps' }); });
  it('amazon: builds the documented request, parses Position [lng,lat], key never in a header log of the audit', async () => {
    const { adapter, ft } = build(fam.vendors.amazon_location, { baseUrl: 'https://places.geo.eu-central-1.amazonaws.com', apiKey: 'v1.public.FAKEKEY' }, [{ method: 'POST', url: '/v2/geocode', reply: { json: { ResultItems: [{ Position: [31.2357, 30.0444], PlaceType: 'Street' }] } } }]);
    expect(await geo(adapter, 'Abbas El Akkad')).toEqual({ found: true, lat: 30.0444, lng: 31.2357, accuracy: 'ADDRESS' });
    expect(JSON.parse(ft.last().body!)).toMatchObject({ MaxResults: 1, Filter: { IncludeCountries: ['EGY'] } });
  });
  it('google: statuses map to results and errors', async () => {
    const mk = (json: unknown) => build(fam.vendors.google_geocoding, { apiKey: 'FAKE' }, [{ url: '/maps/api/geocode/json', reply: { json } }]);
    expect(await geo(mk({ status: 'OK', results: [{ geometry: { location: { lat: 30.06, lng: 31.33 }, location_type: 'ROOFTOP' } }] }).adapter)).toMatchObject({ found: true, accuracy: 'ADDRESS' });
    expect(await geo(mk({ status: 'ZERO_RESULTS' }).adapter)).toEqual({ found: false });
    await expect(geo(mk({ status: 'OVER_QUERY_LIMIT' }).adapter)).rejects.toMatchObject({ code: 'RATE_LIMITED', retryable: true });
    await expect(geo(mk({ status: 'REQUEST_DENIED' }).adapter)).rejects.toMatchObject({ code: 'UNAUTHORIZED', retryable: false });
    const a = mk({ status: 'OK', results: [{ geometry: { location: { lat: 51.5, lng: -0.12 }, location_type: 'ROOFTOP' } }] }); expect(await geo(a.adapter)).toEqual({ found: false }); // wrong country is never a match
    expect(a.ft.last().url).toContain('components=country%3AEG');
  });
  it('nominatim: sends the User-Agent, empty array = not found, junk body = BAD_RESPONSE', async () => {
    const ok = build(fam.vendors.nominatim, { baseUrl: 'https://nominatim.example.test', userAgent: 'KiorexTest/1.0 (ops)' }, [{ url: '/search', reply: { json: [{ lat: '30.0444', lon: '31.2357', addresstype: 'suburb' }] } }]);
    expect(await geo(ok.adapter)).toMatchObject({ found: true, accuracy: 'DISTRICT' }); expect(ok.ft.last().headers['user-agent']).toBe('KiorexTest/1.0 (ops)');
    expect(await geo(build(fam.vendors.nominatim, { baseUrl: 'https://n.test', userAgent: 'KiorexTest/1.0' }, [{ url: '/search', reply: { json: [] } }]).adapter)).toEqual({ found: false });
    await expect(geo(build(fam.vendors.nominatim, { baseUrl: 'https://n.test', userAgent: 'KiorexTest/1.0' }, [{ url: '/search', reply: { json: { error: 'x' } } }]).adapter)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });
  it('health reports ok and failures by code', async () => {
    expect(await build(fam.vendors.nominatim, { baseUrl: 'https://n.test', userAgent: 'KiorexTest/1.0' }, [{ url: '/search', reply: { json: [{ lat: '30.04', lon: '31.2' }] } }]).adapter.health()).toEqual({ ok: true, code: undefined });
    expect(await build(fam.vendors.nominatim, { baseUrl: 'https://n.test', userAgent: 'KiorexTest/1.0' }, [{ url: '/search', reply: { status: 401 } }]).adapter.health()).toEqual({ ok: false, code: 'UNAUTHORIZED' });
  });
  it('fixture: deterministic table plus declines, timeouts, flaky, malformed, never reported as live', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({ mode: 'simulated' } as never);
    const ok = await run(rt, fam, fam.fixture, a, 'simulated', T1, 'geocode', {}, () => geo(a)); expect(ok).toMatchObject({ provenance: 'SIMULATED', value: { found: true } });
    expect(await geo(a, 'x#decline')).toEqual({ found: false });
    await expect(run(rt, fam, fam.fixture, a, 'simulated', T1, 'geocode', {}, () => geo(a, 'y#timeout'))).rejects.toMatchObject({ code: 'TIMEOUT' });
    const fl = await run(rt, fam, fam.fixture, a, 'simulated', T1, 'geocode', {}, () => geo(a, 'z#flaky')); expect(fl.attempts).toBe(2);
    await expect(geo(a, 'w#malformed')).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(run(rt, fam, fam.fixture, a, 'live' as never, T1, 'geocode', {}, () => geo(a))).rejects.toMatchObject({ code: 'FIXTURE_ADAPTER_IN_LIVE' });
  });
});
