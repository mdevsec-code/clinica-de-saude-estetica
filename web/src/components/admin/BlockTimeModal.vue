<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import AdminModal from './AdminModal.vue';
import AdminDatePicker from './AdminDatePicker.vue';
import { createBlockedTime, deleteBlockedTime, fetchBlockedTimes } from '@/services/admin-appointments.service';
import { ApiError } from '@/services/api';
import { toLocalDateKey } from '@/utils/calendar';
import type { AdminBlockedTime } from '@/types';

// initialStart/initialEnd: vêm do atalho da linha do tempo (horário vazio).
const props = defineProps<{ initialDate?: string; initialStart?: string; initialEnd?: string }>();
// unblocked: a agenda recarrega, mas a janela continua aberta.
const emit = defineEmits<{ close: []; created: []; unblocked: [] }>();

// --- Bloqueios ativos: todos os feitos no painel, de agora em diante, com
// "Desbloquear" em cada um (antes o desbloqueio só existia dentro do dia, na
// lista da Agenda, e não dava para achar). Os do Google Agenda saem lá no Google.
const activeBlocks = ref<AdminBlockedTime[] | null>(null);
const unblockingId = ref<string | null>(null);
const unblockError = ref<string | null>(null);

async function loadActiveBlocks() {
  try {
    const { blockedTimes } = await fetchBlockedTimes({ from: new Date().toISOString() });
    activeBlocks.value = blockedTimes
      .filter((b) => b.source === 'MANUAL' && new Date(b.endAt) > new Date())
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  } catch {
    activeBlocks.value = [];
  }
}
onMounted(loadActiveBlocks);

async function unblock(block: AdminBlockedTime) {
  unblockingId.value = block.id;
  unblockError.value = null;
  try {
    await deleteBlockedTime(block.id);
    activeBlocks.value = activeBlocks.value?.filter((b) => b.id !== block.id) ?? null;
    emit('unblocked');
  } catch (err) {
    unblockError.value = err instanceof ApiError ? err.message : 'Não foi possível desbloquear.';
  } finally {
    unblockingId.value = null;
  }
}

const dateFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Bahia' });
const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bahia' });
// "qui., 04/12 · 12:00–13:00" ou, dia inteiro, "qua., 24/12 até qui., 25/12".
function describeBlock(b: AdminBlockedTime) {
  const start = new Date(b.startAt);
  const end = new Date(b.endAt);
  const wholeDays = timeFmt.format(start) === '00:00' && timeFmt.format(end) === '00:00';
  if (wholeDays) {
    const last = new Date(end.getTime() - 1);
    const a = dateFmt.format(start);
    const z = dateFmt.format(last);
    return a === z ? `${a} · dia inteiro` : `${a} até ${z}`;
  }
  return `${dateFmt.format(start)} · ${timeFmt.format(start)}–${timeFmt.format(end)}`;
}

const TZ_OFFSET = '-03:00'; // America/Bahia, sem horário de verão.

const todayKey = toLocalDateKey(new Date());
const startDate = ref(props.initialDate && props.initialDate >= todayKey ? props.initialDate : todayKey);
const endDate = ref(startDate.value);
const allDay = ref(false);
const startTime = ref(props.initialStart ?? '12:00');
const endTime = ref(props.initialEnd ?? '13:00');
const reason = ref('');
const submitting = ref(false);
const submitError = ref<string | null>(null);

// Dia inteiro: da meia-noite do primeiro dia à meia-noite depois do último
// (cobre férias e folgas de vários dias de uma vez).
function nextDay(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return toLocalDateKey(new Date(y, m - 1, d + 1));
}

const range = computed(() =>
  allDay.value
    ? { startAt: `${startDate.value}T00:00:00${TZ_OFFSET}`, endAt: `${nextDay(endDate.value < startDate.value ? startDate.value : endDate.value)}T00:00:00${TZ_OFFSET}` }
    : { startAt: `${startDate.value}T${startTime.value}:00${TZ_OFFSET}`, endAt: `${startDate.value}T${endTime.value}:00${TZ_OFFSET}` },
);

const invalid = computed(() => !allDay.value && (!startTime.value || !endTime.value || endTime.value <= startTime.value));

async function onSubmit() {
  if (invalid.value) return;
  submitting.value = true;
  submitError.value = null;
  try {
    await createBlockedTime({ ...range.value, reason: reason.value.trim() || undefined });
    emit('created');
  } catch (err) {
    submitError.value = err instanceof ApiError ? err.message : 'Não foi possível bloquear o horário.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AdminModal title="Bloquear ou desbloquear horário" @close="emit('close')">
    <section class="active-blocks" aria-labelledby="active-blocks-title">
      <h3 id="active-blocks-title" class="active-blocks__title">Bloqueios ativos</h3>
      <p v-if="activeBlocks === null" class="active-blocks__empty">Carregando…</p>
      <p v-else-if="!activeBlocks.length" class="active-blocks__empty">Nenhum horário bloqueado daqui para frente.</p>
      <ul v-else class="active-blocks__list">
        <li v-for="block in activeBlocks" :key="block.id" class="active-blocks__item">
          <span class="active-blocks__when">{{ describeBlock(block) }}</span>
          <span v-if="block.reason" class="active-blocks__reason">{{ block.reason }}</span>
          <button
            type="button"
            class="button button--ghost active-blocks__unblock"
            :disabled="unblockingId === block.id"
            @click="unblock(block)"
          >
            {{ unblockingId === block.id ? 'Desbloqueando…' : 'Desbloquear' }}
          </button>
        </li>
      </ul>
      <p v-if="unblockError" class="admin-error">{{ unblockError }}</p>
    </section>

    <h3 class="active-blocks__title">Novo bloqueio</h3>
    <form class="block-form" @submit.prevent="onSubmit">
      <p class="block-form__hint">O período some dos horários do site. Atendimentos já marcados nele continuam valendo.</p>

      <label class="admin-field">
        {{ allDay ? 'De' : 'Dia' }}
        <AdminDatePicker v-model="startDate" :min="todayKey" />
      </label>

      <label class="block-form__toggle">
        <input v-model="allDay" type="checkbox" />
        Dia inteiro (ou vários dias)
      </label>

      <label v-if="allDay" class="admin-field">
        Até
        <AdminDatePicker v-model="endDate" :min="startDate" />
      </label>

      <div v-else class="block-form__times">
        <label class="admin-field">
          Das
          <input v-model="startTime" type="time" step="300" required />
        </label>
        <label class="admin-field">
          Até
          <input v-model="endTime" type="time" step="300" required />
        </label>
      </div>
      <p v-if="invalid && startTime && endTime" class="admin-error">O fim precisa ser depois do início.</p>

      <label class="admin-field">
        Motivo (opcional)
        <input v-model="reason" type="text" maxlength="200" placeholder="Almoço, curso, folga…" />
      </label>

      <p v-if="submitError" class="admin-error">{{ submitError }}</p>
      <button type="submit" class="button button--primary" :disabled="submitting || invalid">
        {{ submitting ? 'Bloqueando…' : 'Bloquear horário' }}
      </button>
    </form>
  </AdminModal>
</template>

<style scoped>
.active-blocks {
  margin-bottom: var(--space-6);
}

.active-blocks__title {
  font-family: var(--font-body);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--color-rose-900);
  margin-bottom: var(--space-3);
}

.active-blocks__empty {
  color: var(--color-ink-muted);
  font-size: max(1rem, 13px);
}

.active-blocks__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
  max-height: 260px;
  overflow-y: auto;
}

.active-blocks__item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
}

.active-blocks__when {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-transform: capitalize;
}

.active-blocks__reason {
  grid-column: 1;
  color: var(--color-ink-muted);
  font-size: max(0.95rem, 13px);
}

.active-blocks__unblock {
  grid-column: 2;
  grid-row: 1 / span 2;
  min-height: 40px;
  padding: 0 var(--space-4);
  font-size: max(1rem, 13px);
}

.block-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.block-form__hint {
  margin: 0;
  font-size: max(0.9rem, 13px);
  color: var(--color-ink-muted);
}

.block-form__toggle {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: max(0.9rem, 13px);
  font-weight: 600;
  cursor: pointer;
}

.block-form__toggle input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-rose-700);
}

.block-form__times {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
}

.admin-error {
  margin: 0;
  color: var(--color-danger);
  font-size: max(0.85rem, 13px);
}
</style>
