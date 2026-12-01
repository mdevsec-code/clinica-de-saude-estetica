// Verificação da temporada de Natal (utils/season.ts). Rodar: node scripts/season.check.ts
import assert from 'node:assert/strict';
import { daysUntilChristmasEve, isChristmasSeason } from '../src/utils/season.ts';

const d = (iso: string) => new Date(`${iso}T12:00:00`);

assert.equal(isChristmasSeason(d('2026-11-30')), false);
assert.equal(isChristmasSeason(d('2026-12-01')), true);
assert.equal(isChristmasSeason(d('2026-12-31')), true);
assert.equal(isChristmasSeason(d('2027-01-06')), true);
assert.equal(isChristmasSeason(d('2027-01-07')), false);

assert.equal(daysUntilChristmasEve(d('2026-12-01')), 23);
assert.equal(daysUntilChristmasEve(d('2026-12-24')), 0);
assert.equal(daysUntilChristmasEve(d('2026-12-28')), 0);

console.log('season: ok');
