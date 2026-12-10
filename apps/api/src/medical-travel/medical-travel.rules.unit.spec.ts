import { componentProblems, dependentsOf, normalizeContact, packagePrice, publicComponent, type PackageComponent } from './medical-travel.rules';

const surgery: PackageComponent = { componentId: 's', kind: 'PROCEDURE', description: 'x', responsibleKind: 'FACILITY', responsibleRef: 'f1', inclusion: 'INCLUDED', unitPriceMinor: 100, taxMinor: 10, internalCostMinor: 60, supplierRef: 'secret' };

describe('medical travel rules', () => {
  it('prices included lines only, less the discount', () => {
    expect(packagePrice([surgery, { ...surgery, componentId: 'o', inclusion: 'OPTIONAL' }], 5)).toBe(105);
  });
  it('travel services need the agency or its supplier, and a procedure is required', () => {
    expect(componentProblems([{ ...surgery, componentId: 'c', kind: 'TRANSPORT' }], 'a1')).toEqual(['PROCEDURE_COMPONENT_REQUIRED', 'TRAVEL_NEEDS_AGENCY:c']);
  });
  it('never publishes cost or supplier identity', () => {
    expect(JSON.stringify(publicComponent(surgery))).not.toMatch(/secret|internalCost|60/);
  });
  it('matches phone numbers written differently and follows dependency chains', () => {
    expect(normalizeContact('+20 100-000-0000')).toBe(normalizeContact('201000000000'));
    expect(dependentsOf([{ id: 'a', dependsOn: [] }, { id: 'b', dependsOn: ['a'] }, { id: 'c', dependsOn: ['b'] }], 'a').sort()).toEqual(['b', 'c']);
  });
});
