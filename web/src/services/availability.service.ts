import { apiRequest } from './api';
import type { Slot } from '@/types';
import { daysUntilChristmasEve } from '@/utils/season';

// Vários serviços: os horários que comportam a soma das durações.
export function fetchAvailableSlots(serviceIds: string | string[], date: string) {
  const params = new URLSearchParams({ serviceIds: [serviceIds].flat().join(','), date });
  return apiRequest<{ slots: Slot[] }>(`/availability/slots?${params.toString()}`);
}

// Dias com horário livre de hoje até a véspera de Natal, para o serviço de
// referência — o mesmo dado no Início do site e no Painel.
export async function fetchFreeDaysUntilEve(serviceId: string, date = new Date()): Promise<string[]> {
  const from = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const { days } = await fetchAvailableDays([serviceId], from, Math.min(daysUntilChristmasEve(date) + 1, 42));
  return days.filter((d) => d <= `${date.getFullYear()}-12-24`);
}

// Dias com pelo menos um horário livre (yyyy-MM-dd), a partir de `from`.
export function fetchAvailableDays(serviceIds: string[], from: string, days = 21) {
  const params = new URLSearchParams({ serviceIds: serviceIds.join(','), from, days: String(days) });
  return apiRequest<{ days: string[] }>(`/availability/days?${params.toString()}`);
}
