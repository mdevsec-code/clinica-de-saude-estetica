// Rodar: npx ts-node --transpile-only src/modules/whatsapp/slot-guard.check.ts
import assert from 'node:assert/strict';
import { unverifiedTimes, type CheckedTimes } from './slot-guard';

const today = '2026-12-23'; // quarta-feira
const open = ['08:00', '12:00', '13:00', '18:00'];
const none: CheckedTimes = new Map();
const checked: CheckedTimes = new Map([
  ['2026-12-23', new Set(['15:00'])],
  ['2026-12-24', new Set(['09:00', '13:30'])],
]);
const bad = (text: string, c = checked) => unverifiedTimes(text, c, open, today);

// O caso relatado: 13:30 de memória, sem consultar, ou bloqueado hoje e livre amanhã.
assert.deepEqual(bad('Tenho 13:30 hoje, pode ser?', none), ['13:30']);
assert.deepEqual(bad('Tenho às 13h30, pode ser?', none), ['13:30']);
assert.deepEqual(bad('Hoje tenho 13:30 e 15:00.'), ['13:30']);
assert.deepEqual(bad('Tenho 13:30 hoje.'), ['13:30']);
assert.deepEqual(bad('Quarta-feira, 23/12, às 13:30. Posso confirmar?'), ['13:30']);
assert.deepEqual(bad('Tenho às 9h ou 14 horas amanhã'), ['14:00']);

// O que tem que passar.
assert.deepEqual(bad('Hoje tenho 15h. Amanhã, 09:00 ou 13:30.'), []);
assert.deepEqual(bad('Hoje não há mais vaga, mas na quinta-feira tenho 13:30.'), []);
assert.deepEqual(bad('Dia 24 às 13h30 está livre.'), []);
assert.deepEqual(bad('Funcionamos de segunda a sexta, das 8h às 18h.', none), []);
assert.deepEqual(bad('Das 08:00 às 12:00 e das 13:00 às 18:00.', none), []);
assert.deepEqual(bad('Custa R$ 75,00 e dura 1h30 (90 min). Nascimento em 10/05/1990?', none), []);
assert.deepEqual(bad('Estes são os nossos procedimentos:\n1- Limpeza — R$ 120,00 (60 min)', none), []);
console.log('slot-guard: ok');
