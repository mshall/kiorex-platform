import { buildLexicon, filterComment, normaliseForMatch, SEED_LEXICON } from './review-filter';

/**
 * Patient feedback engine: the comment filter. Lexicon-based (no AI), Arabic (MSA, Egyptian, Gulf), Arabizi/Franco-Arabic and English, with obfuscation normalised.
 * Personal data is stripped (published), offensive language and health details are held for ops (PENDING_MODERATION). Fair comments are never held.
 */
const lex = buildLexicon(SEED_LEXICON, []);
const held = (t: string) => filterComment(t, lex).outcome === 'HOLD';

describe('review filter: offensive language (held for moderation)', () => {
  it.each([
    ['EN plain', 'The doctor is a fucking joke'],
    ['EN leet', 'what a sh1t service'],
    ['EN symbols', 'f.u.c.k this place'],
    ['EN spaced', 'the nurse was a b i t c h'],
    ['EN repeated letters', 'fuuuuuck the reception'],
    ['EN asterisk mask', 'what a f*cking mess'],
    ['EN slur', 'the receptionist is a retard'],
    ['AR MSA', 'الطبيب حقير ووقح'],
    ['AR Egyptian', 'الدكتور ده عرص'],
    ['AR Egyptian 2', 'يا ابن الكلب'],
    ['AR Gulf', 'الموظف خكري'],
    ['AR diacritics', 'شَرْمُوطَة'],
    ['AR tatweel', 'شرمـــوطة'],
    ['AR elongated', 'خوووول'],
    ['AR spaced', 'ك س م ك'],
    ['Arabizi', 'el doctor da 5awal'],
    ['Arabizi digits', 'ya ibn el a7ba'],
    ['Arabizi 2', 'kosomak ya doctor'],
    ['Threat', 'I will kill you next time'],
    ['Threat AR', 'هقتلك لو شفتك'],
  ])('%s is held', (_n, text) => { expect(held(text)).toBe(true); });

  it('the outcome names categories only, never the matched words', () => {
    const r = filterComment('fuck this', lex);
    expect(r.categories).toContain('PROFANITY');
    expect(JSON.stringify({ ...r, text: undefined })).not.toMatch(/fuck/);
  });
});

describe('review filter: fair comments are published as written', () => {
  it.each([
    ['Scunthorpe EN', 'The class was assessed by an assistant in Essex'],
    ['short word', 'as good as it gets, the cocktail of vitamins was fine'],
    ['negative but fair', 'Waited 2 hours, the reception was rude and the price too high'],
    ['AR fair', 'الانتظار كان طويل جدا والاستقبال غير منظم لكن الدكتور ممتاز'],
    ['AR positive', 'دكتور محترم جدا وشرح كل حاجة بالتفصيل'],
    ['Arabizi fair', 'el doctor kan mo7taram gedan w shara7 kol 7aga'],
    ['Gulf fair', 'الدكتور وايد زين والعيادة نظيفة'],
    ['look-alike digits in prices', 'paid 350 EGP, worth it'],
  ])('%s', (_n, text) => {
    const r = filterComment(text, lex);
    expect(r.outcome).toBe('PUBLISH');
    expect(r.text).toBe(text);
  });
});

describe('review filter: personal data is stripped, comment still published', () => {
  it('phone numbers (EN and Arabic digits), emails and national IDs', () => {
    const r = filterComment('Call me on 01012345678 or ٠١١٢٣٤٥٦٧٨٩, mail a.b@x.com, ID 29001011234567', lex);
    expect(r.outcome).toBe('PUBLISH');
    expect(r.text).not.toMatch(/0101|١١٢|@x\.com|2900101/);
    expect(r.stripped.sort()).toEqual(['EMAIL', 'NATIONAL_ID', 'PHONE']);
  });
  it('health details are held so a person cannot be linked to a condition', () => {
    expect(held('They treated my HIV discreetly')).toBe(true);
    expect(held('شخصني بالسرطان')).toBe(true);
    expect(filterComment('شخصني بالسرطان', lex).categories).toContain('HEALTH_DETAIL');
  });
});

describe('review filter: the lexicon is configuration', () => {
  it('ops can add a term and switch a built-in one off', () => {
    expect(held('the doctor is a muppet')).toBe(false);
    const custom = buildLexicon(SEED_LEXICON, [{ term: 'muppet', lang: 'EN', category: 'PROFANITY', active: true }, { term: 'retard', lang: 'EN', category: 'SLUR', active: false }]);
    expect(filterComment('the doctor is a muppet', custom).outcome).toBe('HOLD');
    expect(filterComment('the receptionist is a retard', custom).outcome).toBe('PUBLISH');
  });
  it('normalises obfuscation the same way for terms and text', () => {
    expect(normaliseForMatch('Ｆ＿Ｕ＿Ｃ＿Ｋ')).toEqual(normaliseForMatch('fuck'));
    expect(normaliseForMatch('ﻛﻠﺐ')).toEqual(normaliseForMatch('كلب'));
  });
});
