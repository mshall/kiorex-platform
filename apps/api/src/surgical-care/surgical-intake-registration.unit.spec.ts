import { missingSurgicalIntakeFields, surgicalIntakeRequiredFields } from './surgical-intake-registration';

describe('surgical intake registration (V4.3 sections 20-22)', () => {
  const full = { nameEn: 'Amira Synthetic', dateOfBirth: new Date('1990-02-01T00:00:00Z'), gender: 'FEMALE' };
  it('requires a name, date of birth and sex by default, in either script', () => {
    expect(missingSurgicalIntakeFields(null)).toEqual(['name', 'dob', 'sex']);
    expect(missingSurgicalIntakeFields(full)).toEqual([]);
    expect(missingSurgicalIntakeFields({ ...full, nameEn: null, nameAr: 'أميرة مصنوعة' })).toEqual([]);
    expect(missingSurgicalIntakeFields({ ...full, dateOfBirth: null })).toEqual(['dob']);
  });
  it('is configurable, can be switched off, and refuses an unknown field', () => {
    expect(surgicalIntakeRequiredFields({ SURGICAL_INTAKE_REQUIRED_FIELDS: '' })).toEqual([]);
    expect(surgicalIntakeRequiredFields({ SURGICAL_INTAKE_REQUIRED_FIELDS: 'name, mobile' })).toEqual(['name', 'mobile']);
    expect(() => surgicalIntakeRequiredFields({ SURGICAL_INTAKE_REQUIRED_FIELDS: 'nme' })).toThrow('unsupported field nme');
  });
});
