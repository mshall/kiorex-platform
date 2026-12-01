import { amazonGeocodeBody, parseAmazonGeocode } from '../../../common/providers/vendors/maps-amazon';
import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type HealthResult, type ProviderPort } from '../../core/types';

/** Maps and geocoding port. Coordinates are rounded to 5 decimals; a result outside Egypt's bounding box is reported as NOT FOUND (a wrong-country match must never place a clinic). */
export interface GeocodeInput { governorate: string; district: string; street?: string }
export interface GeocodeResult { found: boolean; lat?: number; lng?: number; accuracy?: 'ADDRESS' | 'DISTRICT' }
export interface MapsPort extends ProviderPort { geocode(i: GeocodeInput): Promise<GeocodeResult> }

const inEgypt = (lat: number, lng: number) => lat >= 21.9 && lat <= 31.8 && lng >= 24.6 && lng <= 37;
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
export const finish = (lat: unknown, lng: unknown, accuracy: 'ADDRESS' | 'DISTRICT'): GeocodeResult => {
  const a = Number(lat); const b = Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) && inEgypt(a, b) ? { found: true, lat: r5(a), lng: r5(b), accuracy } : { found: false };
};
const text = (i: GeocodeInput) => [i.street, i.district, i.governorate].filter(Boolean).join(', ');
const health = (p: MapsPort) => async (): Promise<HealthResult> => { try { const r = await p.geocode({ governorate: 'Cairo', district: 'Nasr City' }); return { ok: r.found, code: r.found ? undefined : 'NO_RESULT' }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code ?? 'ERROR' }; } };

const fixtureAdapter: AdapterDef<MapsPort> = {
  meta: adapterMeta('maps', 'fixture', 'Deterministic geocoder fixture', 'fixture', 'Static table of Egyptian governorates; scenarios via #decline #timeout #flaky #down #malformed in the street field'),
  build: () => {
    const gate = new ScenarioGate(); const table: Record<string, [number, number]> = { cairo: [30.0444, 31.2357], giza: [30.0131, 31.2089], alexandria: [31.2001, 29.9187] };
    const p: MapsPort = {
      async geocode(i) {
        const sc = scenarioOf(i.street, i.district); gate.enter(sc, text(i));
        if (sc === 'decline') return { found: false };
        const c = table[i.governorate.trim().toLowerCase()]; return c ? finish(c[0], c[1], i.street ? 'ADDRESS' : 'DISTRICT') : { found: false };
      },
      health: async () => ({ ok: true }),
    }; return p;
  },
};

const amazon: AdapterDef<MapsPort> = {
  meta: adapterMeta('maps', 'amazon_location', 'Amazon Location Service Places v2', 'vendor', 'POST /v2/geocode { QueryText, Filter } with an API key; ResultItems[].Position [lng,lat] (Amazon Location developer guide)'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl });
    const p: MapsPort = { async geocode(i) { const r = await call({ method: 'POST', path: '/v2/geocode', query: { key: c.values.apiKey }, json: amazonGeocodeBody(i) }); const g = parseAmazonGeocode(r.json); return g ? finish(g.lat, g.lng, g.accuracy) : { found: false }; }, health: async () => ({ ok: true }) };
    p.health = health(p); return p;
  },
};

const google: AdapterDef<MapsPort> = {
  meta: adapterMeta('maps', 'google_geocoding', 'Google Geocoding API', 'vendor', 'GET /maps/api/geocode/json?address&components=country:EG&key; HTTP 200 with a status field (OK, ZERO_RESULTS, OVER_QUERY_LIMIT, REQUEST_DENIED)'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl || 'https://maps.googleapis.com' });
    const p: MapsPort = {
      async geocode(i) {
        const r = await call({ path: '/maps/api/geocode/json', query: { address: text(i), components: 'country:EG', key: c.values.apiKey } });
        const st = String(r.json?.status ?? '');
        if (st === 'ZERO_RESULTS') return { found: false };
        if (st === 'OVER_QUERY_LIMIT' || st === 'UNKNOWN_ERROR') throw new ProviderCallError('RATE_LIMITED', true, 200);
        if (st === 'REQUEST_DENIED') throw new ProviderCallError('UNAUTHORIZED', false, 200);
        if (st !== 'OK') throw new ProviderCallError('BAD_RESPONSE', false, 200);
        const g = r.json.results?.[0]?.geometry; const t = String(g?.location_type ?? '');
        return finish(g?.location?.lat, g?.location?.lng, t === 'ROOFTOP' || t === 'RANGE_INTERPOLATED' ? 'ADDRESS' : 'DISTRICT');
      }, health: async () => ({ ok: true }),
    }; p.health = health(p); return p;
  },
};

const nominatim: AdapterDef<MapsPort> = {
  meta: adapterMeta('maps', 'nominatim', 'OpenStreetMap Nominatim', 'vendor', 'GET /search?format=jsonv2&q&countrycodes=eg&limit=1 with a descriptive User-Agent (Nominatim usage policy); empty array = no result'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ 'user-agent': c.values.userAgent }) });
    const p: MapsPort = {
      async geocode(i) {
        const r = await call({ path: '/search', query: { format: 'jsonv2', q: text(i), countrycodes: 'eg', limit: '1' } });
        if (!Array.isArray(r.json)) throw new ProviderCallError('BAD_RESPONSE', false, r.status);
        const x = r.json[0]; if (!x) return { found: false };
        return finish(x.lat, x.lon, /^(road|house|building|residential|amenity|shop)$/.test(String(x.addresstype ?? x.category ?? '')) ? 'ADDRESS' : 'DISTRICT');
      }, health: async () => ({ ok: true }),
    }; p.health = health(p); return p;
  },
};

export const mapsFamily: FamilyDef<MapsPort> = {
  family: 'maps', channel: 'maps', label: 'Maps and geocoding', fixture: fixtureAdapter,
  vendors: { amazon_location: amazon, google_geocoding: google, nominatim },
  readOnly: ['geocode', 'health'],
  probe: (p) => p.geocode({ governorate: 'Cairo', district: 'Nasr City' }),
};
