import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRsvpInput,
  calculateConfirmedCount,
  calculateSpotsRemaining,
  MAX_INVITED_PEOPLE,
  CARD_VISUALS,
} from './partyLogic';

test('validateRsvpInput validates required name and guest bounds', () => {
  const empty = validateRsvpInput({ name: ' ', attending: true, guests: 1 });
  assert.equal(empty.valid, false);

  const tooMany = validateRsvpInput({ name: 'Luisa', attending: true, guests: 3 });
  assert.equal(tooMany.valid, false);

  const yes = validateRsvpInput({ name: '  Sofía Pérez  ', attending: true, guests: 1 });
  assert.equal(yes.valid, true);
  if (yes.valid) {
    assert.equal(yes.sanitized.name, 'Sofía Pérez');
    assert.equal(yes.sanitized.attending, true);
    assert.equal(yes.sanitized.guests, 1);
  }

  const no = validateRsvpInput({ name: 'Mateo', attending: false });
  assert.equal(no.valid, true);
  if (no.valid) {
    assert.equal(no.sanitized.attending, false);
    assert.equal(no.sanitized.guests, 0);
  }
});

test('15-guest capacity calculations count only attending guests', () => {
  const records = [
    { id: '1', name: 'Ana', attending: true, guests: 1, note: '', createdAt: '' },
    { id: '2', name: 'Carlos', attending: true, guests: 2, note: '', createdAt: '' },
    { id: '3', name: 'Elena', attending: false, guests: 0, note: '', createdAt: '' },
  ];
  assert.equal(MAX_INVITED_PEOPLE, 15);
  assert.equal(calculateConfirmedCount(records), 3);
  assert.equal(calculateSpotsRemaining(records), 12);
});

test('visual frames cover all Cali video symbols', () => {
  assert.equal(CARD_VISUALS.length, 5);
});
