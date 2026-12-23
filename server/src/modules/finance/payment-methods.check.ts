// Rodar: npx ts-node --transpile-only src/modules/finance/payment-methods.check.ts
import assert from 'node:assert/strict';
import { splitCents } from './payment-methods';

assert.deepEqual(splitCents(0, [15000, 5000]), [0, 0]); // tudo quitado
assert.deepEqual(splitCents(5000, [15000, 5000]), [3750, 1250]); // parte em Pix, parte em troca
assert.deepEqual(splitCents(100, [1, 1, 1]), [33, 33, 34]); // a soma bate exata
assert.deepEqual(splitCents(0, [0]), [0]);
console.log('payment-methods: ok');
