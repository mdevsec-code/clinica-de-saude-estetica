import { z } from 'zod';

// Celular brasileiro: DDD + 9 + 8 dígitos (com ou sem o 55 na frente).
// Aceitava 10 a 15 dígitos e um número com um dígito faltando entrou no
// cadastro — o lembrete de uma paciente foi parar no WhatsApp de outra.
export function normalizeBrMobile(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) digits = digits.slice(2);
  return /^[1-9]{2}9\d{8}$/.test(digits) ? digits : null;
}

export const brMobileSchema = z.preprocess(
  (v) => (typeof v === 'string' ? (normalizeBrMobile(v) ?? v.replace(/\D/g, '')) : v),
  z.string().regex(/^[1-9]{2}9\d{8}$/, 'Informe o celular com DDD e o 9 na frente (11 números), ex.: 71 98765-4321.'),
);
