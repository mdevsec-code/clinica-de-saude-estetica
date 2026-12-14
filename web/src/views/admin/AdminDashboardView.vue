<script setup lang="ts">
import { useAuthStore } from '@/stores/auth';
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { RouterLink } from 'vue-router';
import { ApiError } from '@/services/api';
import { fetchDashboardStats } from '@/services/admin-dashboard.service';
import { fetchAppointments } from '@/services/admin-appointments.service';
import { gsap, prefersReducedMotion } from '@/lib/motion';
import { refreshScroll } from '@/composables/useSmoothScroll';
import { dayLabel, endOfDay, startOfDay, toLocalDateKey } from '@/utils/calendar';
import type { AdminAppointment, AppointmentStatus, DashboardStats } from '@/types';
import AreaChart from '@/components/admin/AreaChart.vue';
import CategoryBarList from '@/components/admin/CategoryBarList.vue';
import DonutChart from '@/components/admin/DonutChart.vue';
import RadialProgress from '@/components/admin/RadialProgress.vue';
import DayAppointmentList from '@/components/admin/DayAppointmentList.vue';
import AdminDatePicker from '@/components/admin/AdminDatePicker.vue';
import LoadingState from '@/components/LoadingState.vue';
import EmptyState from '@/components/EmptyState.vue';
import { useSiteContentStore } from '@/stores/siteContent';
import { fetchCategories } from '@/services/catalog.service';
import { fetchFreeDaysUntilEve } from '@/services/availability.service';
import { christmasEnabled, daysUntilChristmasEve } from '@/utils/season';

// Recepção não vê receita/gastos/saldo (o servidor manda zerado).
const canSeeMoney = useAuthStore().user?.role === 'ADMIN';
const router = useRouter();
const stats = ref<DashboardStats | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

// Janela do gráfico "Agendamentos por dia" — a pessoa escolhe entre estas
// opções em vez de um período fixo de 14 dias (o resto do painel continua no
// mês corrente, só este gráfico muda de janela).
const CHART_RANGE_OPTIONS = [7, 14, 30, 60, 90] as const;
const chartDays = ref<number>(14);
// Trocar o período do gráfico não deve recarregar o painel inteiro (os KPIs,
// os outros cards) — só o próprio gráfico. Por isso vive num loading
// separado de `loading`, que nunca é tocado aqui: `loading` continua
// reservado ao carregamento inicial (o único caso em que faz sentido trocar
// todo o conteúdo pelo <LoadingState>, ver v-if="loading" no template).
const chartLoading = ref(false);

// Natal: dias com horário livre até a véspera, no topo do painel ao lado de
// "Atendimentos hoje" — o mesmo dado da faixa do site (serviço de referência:
// o primeiro da especialidade em destaque).
const site = useSiteContentStore();
const daysToEve = daysUntilChristmasEve();
const showNatal = computed(() => christmasEnabled(site.get('season.natal')) && daysToEve > 0);
const natalFreeDays = ref<number | null>(null);
async function loadNatal() {
  if (!showNatal.value) return;
  try {
    const { categories } = await fetchCategories();
    const serviceId = (categories.find((c) => c.featured) ?? categories[0])?.services?.[0]?.id;
    if (serviceId) natalFreeDays.value = (await fetchFreeDaysUntilEve(serviceId)).length;
  } catch {
    natalFreeDays.value = null;
  }
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    stats.value = await fetchDashboardStats(chartDays.value);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      router.push({ name: 'admin-login' });
      return;
    }
    error.value = 'Não foi possível carregar o painel. Tente novamente.';
  } finally {
    loading.value = false;
  }
}

async function selectChartRange(days: number) {
  if (chartDays.value === days || chartLoading.value) return;
  chartDays.value = days;
  chartLoading.value = true;
  try {
    stats.value = await fetchDashboardStats(chartDays.value);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      router.push({ name: 'admin-login' });
      return;
    }
    // Falha ao trocar só o período do gráfico não precisa derrubar o painel
    // inteiro pra tela de erro — mantém os dados já carregados na tela.
  } finally {
    chartLoading.value = false;
  }
}

onMounted(() => {
  load();
  loadNatal();
});

// O número grande "Atendimentos hoje" mora no <header>, fora do bloco
// v-else-if="stats" que dispara onContentEnter (o cabeçalho já está no DOM
// mesmo antes de stats carregar, só mostra "–" até lá) — então precisa do
// próprio gatilho de animação, disparado assim que stats deixa de ser nulo
// pela primeira vez. once:true porque só a entrada inicial deve contar; um
// clique no filtro do gráfico não deve fazer esse número "recontar".
watch(
  stats,
  (val) => {
    if (!val || prefersReducedMotion()) return;
    const el = document.querySelector<HTMLElement>('.admin-dashboard__hero-stat-value');
    if (!el) return;
    const counter = { value: 0 };
    gsap.to(counter, {
      value: val.appointmentsToday,
      duration: 1,
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = String(Math.round(counter.value));
      },
    });
  },
  { once: true },
);

// Data por extenso pro subtítulo do hero (ex.: "Terça-feira, 01 de setembro
// de 2026") — reaproveita o mesmo formatador já usado no dia-inspecionado
// abaixo, só que fixo em "hoje" em vez de vir de um input.
const todayLabel = computed(() => dayLabel(new Date()));

// --- Inspecionar um dia específico: campo de data livre (qualquer dia, não
// só os do gráfico acima) que busca os agendamentos reais daquele dia via o
// mesmo endpoint já usado na Agenda — nenhuma lógica nova no backend para
// isso, só reaproveita /appointments?from&to com o range de um único dia. ---
const inspectDateKey = ref(toLocalDateKey(new Date()));
const dayAppointments = ref<AdminAppointment[]>([]);
const dayLoading = ref(false);
const dayLoaded = ref(false);
const dayError = ref<string | null>(null);

async function inspectDay(silent = false) {
  if (!inspectDateKey.value) return;
  if (silent !== true) dayLoading.value = true;
  dayError.value = null;
  try {
    const reference = new Date(`${inspectDateKey.value}T12:00:00`);
    const { appointments } = await fetchAppointments({
      from: startOfDay(reference).toISOString(),
      to: endOfDay(reference).toISOString(),
    });
    dayAppointments.value = appointments.sort((a, b) => a.startAt.localeCompare(b.startAt));
    dayLoaded.value = true;
  } catch {
    dayError.value = 'Não foi possível carregar os agendamentos deste dia.';
  } finally {
    dayLoading.value = false;
  }
}

const inspectDayTitle = computed(() => dayLabel(new Date(`${inspectDateKey.value}T12:00:00`)));
const inspectDaySummary = computed(() => {
  const counts: Record<AppointmentStatus, number> = { CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0, NO_SHOW: 0 };
  for (const appt of dayAppointments.value) counts[appt.status]++;
  return counts;
});

// Os cards de KPI (data-reveal) só existem no DOM depois que `stats` resolve
// e o <Transition mode="out-in"> troca LoadingState pelo conteúdo real — um
// nextTick() logo após `loading.value = false` (como em HomeView/ContactView)
// NÃO basta aqui: com mode="out-in", a inserção real do bloco de conteúdo só
// acontece depois que a transição de SAÍDA do LoadingState termina (a
// própria mecânica do modo out-in), o que só é resolvido bem depois do
// nextTick. @after-enter do Transition dispara exatamente quando o elemento
// que entrou (LoadingState, EmptyState OU o conteúdo real) já está no DOM.
//
// Reveal SEM scroll de propósito (ao contrário de applyScrollReveal, usado
// no site público): um dashboard não é uma página de marketing — a pessoa
// espera ver os próprios KPIs completos assim que a tela carrega, não
// precisar rolar pra "revelar" cards que já deviam estar visíveis. Com
// scrollTrigger, os cards das linhas de baixo (fora do viewport inicial, ou
// calculados errado por causa da transição de troca de aba ainda
// assentando) ficavam presos em opacity:0 até um scroll manual disparar o
// recálculo — lido como "os cards vão aparecendo conforme desce a página".
// @after-enter do <Transition> às vezes dispara mais de uma vez pra essa
// mesma entrada de conteúdo (ex.: reentradas rápidas durante a resolução
// inicial de `stats`) — sem essa trava, cada disparo extra reiniciava a
// contagem dos números do zero (visível como "o número chega no valor
// final e recomeça"). A entrada em si (fade+stagger dos cards) é barata o
// bastante pra rodar de novo sem mal nenhum, mas a contagem precisa
// acontecer só uma vez de verdade.
let countUpPlayed = false;

function onContentEnter() {
  const cards = document.querySelectorAll<HTMLElement>('.admin-dashboard .kpi-card');
  if (!cards.length) return;

  if (prefersReducedMotion()) {
    cards.forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
  } else {
    gsap.fromTo(
      cards,
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.6, stagger: 0.06, ease: 'premium-out' },
    );
    if (!countUpPlayed) {
      countUpPlayed = true;
      animateCountUps();
    }
  }
  refreshScroll();
}

function formatCurrency(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Números "subindo" do zero até o valor real (em vez de só aparecerem
// prontos) — mesmo efeito clássico de dashboard premium, aplicado a todo
// [data-count] dentro do painel (ver atributo nos <span class="kpi-card__
// value"> do template). Genérico de propósito: não faz um tween por campo
// nomeado, lê o alvo/formato de cada elemento via atributo, então funciona
// pra qualquer KPI novo que ganhar data-count no futuro sem precisar tocar
// aqui. Gated atrás do mesmo prefers-reduced-motion do resto do reveal —
// sem animação, o valor formatado que já está no template (via {{ }}) é o
// que fica, então não precisa de um "else" aqui.
// data-counted (checado dentro do forEach abaixo) trava cada elemento pra
// contar só uma vez na vida dele, e o estado do contador vive preso ao
// próprio elemento (não recriado a cada chamada) — puramente defensivo
// contra qualquer cenário futuro de onContentEnter disparando mais de uma
// vez; sem essa trava, um segundo disparo reiniciaria a contagem do zero.
const countState = new WeakMap<HTMLElement, { value: number }>();

function animateCountUps() {
  const targets = document.querySelectorAll<HTMLElement>('.admin-dashboard [data-count]');
  targets.forEach((el) => {
    // Trava no próprio nó do DOM (não numa variável do componente): mais
    // à prova de qualquer cenário de dupla montagem/disparo repetido do
    // reveal (ex.: prefetch de outras abas do painel) — mesmo que a função
    // inteira rode de novo, cada elemento só conta uma vez na vida dele.
    if (el.dataset.counted) return;
    el.dataset.counted = 'true';

    const target = Number(el.dataset.count);
    if (Number.isNaN(target)) return;
    const isCurrency = 'countCurrency' in el.dataset;
    let counter = countState.get(el);
    if (!counter) {
      counter = { value: 0 };
      countState.set(el, counter);
    }
    gsap.killTweensOf(counter);
    counter.value = 0;
    gsap.to(counter, {
      value: target,
      duration: 1.3,
      delay: 0.15,
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = isCurrency ? formatCurrency(Math.round(counter!.value)) : String(Math.round(counter!.value));
      },
    });
  });
}

const chartData = computed(() => {
  if (!stats.value) return [];
  return stats.value.appointmentsPerDay.map((d) => ({
    label: `${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`,
    value: d.count,
  }));
});

const STATUS_META: Record<AppointmentStatus, { label: string; color: string }> = {
  CONFIRMED: { label: 'Confirmados', color: 'var(--color-rose-700)' },
  COMPLETED: { label: 'Concluídos', color: 'var(--color-success)' },
  CANCELLED: { label: 'Cancelados', color: 'var(--color-ink-soft)' },
  NO_SHOW: { label: 'Não compareceu', color: 'var(--color-danger)' },
};
const STATUS_ORDER: AppointmentStatus[] = ['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

const statusHover = ref<string | null>(null);
// Referência estável: um array novo a cada render refazia a animação de entrada da rosca.
const statusDonutData = computed(() => statusRows.value.map((r) => ({ label: r.label, value: r.count, color: r.color })));
const statusTotal = computed(() => statusRows.value.reduce((n, r) => n + r.count, 0));
const statusRows = computed(() => {
  if (!stats.value) return [];
  const byStatus = new Map(stats.value.appointmentStatusBreakdown.map((s) => [s.status, s.count]));
  return STATUS_ORDER.map((status) => ({ status, count: byStatus.get(status) ?? 0, ...STATUS_META[status] }));
});

// Variação vs. mês anterior: a seta sempre aponta na direção real do número
// (subiu/desceu); a cor é que muda de sentido conforme a métrica — receita
// subindo é bom (verde), gasto subindo é ruim (vermelho) — para não mandar
// uma leitura errada só porque os dois usam a mesma seta para cima.
const revenueTrend = computed(() => {
  const pct = stats.value?.revenueChangePct;
  if (pct == null) return null;
  return { pct, good: pct >= 0 };
});
const expensesTrend = computed(() => {
  const pct = stats.value?.expensesChangePct;
  if (pct == null) return null;
  return { pct, good: pct <= 0 };
});

const maxServiceCount = computed(() => Math.max(1, ...(stats.value?.topServices.map((s) => s.count) ?? [])));

const revenueVsExpenses = computed(() => {
  if (!stats.value) return null;
  const max = Math.max(1, stats.value.revenueThisMonthCents, stats.value.expensesThisMonthCents);
  return {
    revenuePct: (stats.value.revenueThisMonthCents / max) * 100,
    expensesPct: (stats.value.expensesThisMonthCents / max) * 100,
  };
});

function formatUpcoming(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Bahia' });
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bahia' });
  return `${date} · ${time}`;
}

const scheduledBalance = computed(() => (stats.value ? stats.value.scheduledRevenueCents - stats.value.expensesThisMonthCents : 0));

// "Hoje, 14:30" / "Amanhã, 09:00" / "qui., 04/12 · 10:00".
function formatNextTime(iso: string) {
  const d = new Date(iso);
  const key = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: 'America/Bahia' });
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bahia' });
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  if (key(d) === key(today)) return `Hoje, ${time}`;
  if (key(d) === key(tomorrow)) return `Amanhã, ${time}`;
  const date = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Bahia' });
  return `${date} · ${time}`;
}
</script>

<template>
  <div class="admin-dashboard">
    <!-- Hero: substitui o antigo cabeçalho "ícone + título + linha muda" por
         uma faixa com presença real — o mesmo tratamento de gradiente rosé +
         glow usado no site público (hero__glow/cta-final__glow), mas parado
         (glow em drift bem lento, sem loop chamativo) porque isto é uma
         ferramenta de trabalho, não uma página de marketing. Ela existe FORA
         do <Transition> de loading/erro (assim como o header antigo) e não
         leva data-reveal: precisa estar visível desde o primeiro render, não
         escondida em opacity:0 até o scroll-reveal rodar depois que os dados
         chegarem. O número em destaque (atendimentos de hoje) é a ÚNICA
         coisa que esse bloco existe pra comunicar de cara — todo o resto
         (mês, receita, gastos...) vem depois, na grade de KPIs, como
         detalhe de apoio. -->
    <header class="admin-dashboard__hero">
      <div class="admin-dashboard__hero-intro">
        <div>
          <h1>Painel</h1>
          <p>{{ todayLabel }}</p>
        </div>
      </div>
      <div class="admin-dashboard__hero-stats">
        <div class="admin-dashboard__hero-stat">
          <span class="admin-dashboard__hero-stat-label">Atendimentos hoje</span>
          <span class="admin-dashboard__hero-stat-value" :data-count="stats?.appointmentsToday">{{ stats ? stats.appointmentsToday : '–' }}</span>
          <span class="admin-dashboard__hero-stat-hint">confirmados para hoje</span>
        </div>
        <div v-if="showNatal" class="admin-dashboard__hero-stat admin-dashboard__hero-stat--natal">
          <span class="admin-dashboard__hero-stat-label">Até o Natal</span>
          <span class="admin-dashboard__hero-stat-value">{{ natalFreeDays ?? '–' }}</span>
          <span class="admin-dashboard__hero-stat-hint">
            {{ natalFreeDays === 1 ? 'dia ainda tem' : 'dias ainda têm' }} horário livre, de {{ daysToEve }}
          </span>
        </div>
      </div>
    </header>

    <Transition name="fade-swap" @after-enter="onContentEnter">
    <LoadingState v-if="loading" key="loading" label="Carregando painel…" />
    <EmptyState v-else-if="error" key="error" title="Algo deu errado" :description="error" action-label="Tentar novamente" @action="load" />

    <div v-else-if="stats" key="content">
      <!-- Hoje: o que pede atenção agora. -->
      <div class="today">
        <div class="today__next" data-reveal>
          <span class="today__label">Próximo atendimento</span>
          <template v-if="stats.upcomingAppointments[0]">
            <span class="today__time">{{ formatNextTime(stats.upcomingAppointments[0].startAt) }}</span>
            <span class="today__who">{{ stats.upcomingAppointments[0].customerName }}</span>
            <span class="today__what">{{ stats.upcomingAppointments[0].serviceName }}</span>
          </template>
          <span v-else class="today__who">Nenhum atendimento marcado</span>
        </div>
        <RouterLink :to="{ name: 'admin-agenda' }" class="today__card" :class="{ 'today__card--alert': stats.pendingConfirmations > 0 }" data-reveal>
          <span class="today__label">Confirmações pendentes</span>
          <span class="today__value">{{ stats.pendingConfirmations }}</span>
          <span class="today__hint">
            {{ stats.pendingConfirmations ? 'nos próximos 7 dias, sem o "SIM" no WhatsApp' : 'todas as pacientes dos próximos 7 dias confirmaram' }}
          </span>
        </RouterLink>
        <div class="today__card" data-reveal>
          <span class="today__label">Esta semana</span>
          <span class="today__value">{{ stats.appointmentsThisWeek }}</span>
          <span class="today__hint">
            agendamentos<template v-if="stats.weekChangePct != null">
              · <span :class="stats.weekChangePct >= 0 ? 'trend-up' : 'trend-down'">{{ stats.weekChangePct >= 0 ? '▲' : '▼' }} {{ Math.abs(stats.weekChangePct) }}%</span> vs. a passada</template>
          </span>
        </div>
      </div>

      <h2 class="admin-dashboard__band-title">Este mês</h2>
      <div class="admin-dashboard__kpis">
        <div class="kpi-card kpi-card--fill kpi-card--wine" data-reveal>
          <span class="kpi-card__label">Agendamentos</span>
          <span class="kpi-card__value" :data-count="stats.appointmentsThisMonth">{{ stats.appointmentsThisMonth }}</span>
          <span class="kpi-card__hint">marcados neste mês</span>
        </div>
        <div v-if="canSeeMoney" class="kpi-card kpi-card--fill kpi-card--rose" data-reveal>
          <!-- Agendado no mês (a clínica raramente marca "Concluído"; só
               concluídos deixava o cartão sempre em R$ 0,00). -->
          <span class="kpi-card__label">Receita do mês</span>
          <span class="kpi-card__value" :data-count="stats.scheduledRevenueCents" data-count-currency>{{ formatCurrency(stats.scheduledRevenueCents) }}</span>
          <span class="kpi-card__hint">
            agendado no mês<template v-if="stats.scheduledChangePct != null">
              · {{ stats.scheduledChangePct >= 0 ? '▲' : '▼' }} {{ Math.abs(stats.scheduledChangePct) }}% vs. mês passado</template>
          </span>
          <span v-if="stats.revenueThisMonthCents" class="kpi-card__hint">{{ formatCurrency(stats.revenueThisMonthCents) }} já concluídos</span>
        </div>
        <div v-if="canSeeMoney" class="kpi-card kpi-card--fill kpi-card--gold-fill" data-reveal>
          <span class="kpi-card__label">Gastos do mês</span>
          <span class="kpi-card__value" :data-count="stats.expensesThisMonthCents" data-count-currency>{{ formatCurrency(stats.expensesThisMonthCents) }}</span>
          <span v-if="expensesTrend && stats.expensesThisMonthCents" class="kpi-trend" :class="expensesTrend.good ? 'kpi-trend--good' : 'kpi-trend--bad'">
            <span aria-hidden="true">{{ expensesTrend.pct >= 0 ? '▲' : '▼' }}</span>
            {{ Math.abs(expensesTrend.pct) }}% vs. mês passado
          </span>
          <span v-else class="kpi-card__hint">{{ stats.expensesThisMonthCents ? 'pagos neste mês' : 'nenhum gasto lançado em Financeiro' }}</span>
        </div>
        <div v-if="canSeeMoney" class="kpi-card kpi-card--fill kpi-card--sage" :class="{ 'kpi-card--negative': scheduledBalance < 0 }" data-reveal>
          <span class="kpi-card__label">Saldo do mês</span>
          <span class="kpi-card__value" :data-count="scheduledBalance" data-count-currency>{{ formatCurrency(scheduledBalance) }}</span>
          <span class="kpi-card__hint">receita agendada − gastos</span>
        </div>
      </div>

      <!-- Saúde da clínica: o que está para entrar, quem é nova, quem volta. -->
      <h2 class="admin-dashboard__band-title">Saúde da clínica</h2>
      <div class="admin-dashboard__kpis admin-dashboard__kpis--health" :class="canSeeMoney ? 'admin-dashboard__kpis--3' : 'admin-dashboard__kpis--4'">
        <div v-if="canSeeMoney" class="kpi-card" data-reveal>
          <span class="kpi-card__label">Receita prevista</span>
          <span class="kpi-card__value" :data-count="stats.forecastRevenueCents" data-count-currency>{{ formatCurrency(stats.forecastRevenueCents) }}</span>
          <span class="kpi-card__hint">
            agendado até o fim do mês{{ stats.forecastUnpricedCount ? ` · ${stats.forecastUnpricedCount} sob avaliação` : '' }}
          </span>
        </div>
        <div class="kpi-card" data-reveal>
          <span class="kpi-card__label">Pacientes novas</span>
          <span class="kpi-card__value" :data-count="stats.newCustomersThisMonth">{{ stats.newCustomersThisMonth }}</span>
          <span class="kpi-card__hint">cadastradas neste mês</span>
        </div>
        <div class="kpi-card" data-reveal>
          <span class="kpi-card__label">Taxa de retorno</span>
          <span class="kpi-card__value">{{ stats.returningRatePct != null ? `${stats.returningRatePct}%` : '–' }}</span>
          <span class="kpi-card__hint">das pacientes do mês já tinham vindo antes</span>
        </div>
        <div v-if="canSeeMoney" class="kpi-card kpi-card--gold" data-reveal>
          <span class="kpi-card__label">Ticket médio</span>
          <span class="kpi-card__value" :data-count="stats.scheduledAvgTicketCents" data-count-currency>{{ formatCurrency(stats.scheduledAvgTicketCents) }}</span>
          <span class="kpi-card__hint">por atendimento com valor, no mês</span>
        </div>
        <div class="kpi-card kpi-card--ring" data-reveal>
          <RadialProgress :value="stats.completionRatePct" :size="72" />
          <div class="kpi-card--ring__text">
            <span class="kpi-card__label">Taxa de conclusão</span>
            <span class="kpi-card__hint">
              {{
                !stats.completedCount
                  ? 'marque os atendimentos como "Concluído" na Agenda'
                  : `${stats.noShowRatePct ?? 0}% não compareceram`
              }}
            </span>
          </div>
        </div>
        <!-- Ponto pulsante no canto: a borda vermelha sozinha (tratamento
             anterior) só aparece se a pessoa já estiver olhando pro card —
             o ponto dá um sinal de "isto pede atenção" perceptível mesmo em
             leitura rápida da grade inteira. Estático (sem o pulse) sob
             prefers-reduced-motion, ver bloco de motion no fim do <style>. -->
        <RouterLink :to="{ name: 'admin-inventory' }" class="kpi-card kpi-card--link" :class="{ 'kpi-card--warning': stats.lowStockCount > 0 }" data-reveal>
          <span v-if="stats.lowStockCount > 0" class="kpi-card__alert-dot" aria-hidden="true" />
          <span class="kpi-card__label">Estoque baixo</span>
          <span class="kpi-card__value" :data-count="stats.lowStockCount">{{ stats.lowStockCount }}</span>
          <span class="kpi-card__hint">{{ stats.lowStockCount ? 'itens precisam de reposição' : 'tudo em dia' }}</span>
        </RouterLink>
      </div>

      <!-- admin-card--feature vs. sem modificador: os três cartões de
           análise/ferramenta (gráfico, status, inspecionar dia) recebem mais
           peso visual (fita superior sempre visível, fundo com leve
           gradiente) — os cartões de listagem de apoio (receita x gastos,
           categorias, estoque, próximos, top serviços) ficam mais enxutos
           (menos padding, título menor, fita só no hover, como antes). Isso
           cria hierarquia por TIPO de conteúdo, não só por número. -->
      <div class="admin-dashboard__grid">
        <div class="admin-card admin-card--chart admin-card--feature">
          <div class="admin-card__head">
            <h2>
              Agendamentos — últimos {{ chartDays }} dias
            </h2>
            <div class="chart-range" role="group" aria-label="Período do gráfico">
              <button
                v-for="opt in CHART_RANGE_OPTIONS"
                :key="opt"
                type="button"
                class="chart-range__btn"
                :class="{ 'chart-range__btn--active': chartDays === opt }"
                :disabled="chartLoading"
                @click="selectChartRange(opt)"
              >
                {{ opt }}d
              </button>
            </div>
          </div>
          <AreaChart
            :data="chartData"
            :class="{ 'is-loading': chartLoading }"
            :value-formatter="(v) => `${v} agendamento${v === 1 ? '' : 's'}`"
          />
        </div>

        <div class="admin-card admin-card--feature">
          <h2>
            Status dos agendamentos (mês)
          </h2>
          <div class="status-donut">
            <DonutChart
              :data="statusDonutData"
              center-label="agendamentos"
              :size="176"
              :highlight="statusHover"
              @hover="statusHover = $event"
            />
            <ul class="status-list" @mouseleave="statusHover = null">
              <li
                v-for="row in statusRows"
                :key="row.status"
                class="status-list__row"
                :class="{ 'is-dim': statusHover && statusHover !== row.label }"
                @mouseenter="statusHover = row.label"
              >
                <span class="status-list__dot" :style="{ background: row.color }" />
                <span class="status-list__label">{{ row.label }}</span>
                <span class="status-list__pct">{{ statusTotal ? Math.round((row.count / statusTotal) * 100) : 0 }}%</span>
                <span class="status-list__count">{{ row.count }}</span>
                <span class="status-list__bar"><span :style="{ width: `${statusTotal ? (row.count / statusTotal) * 100 : 0}%`, background: row.color }" /></span>
              </li>
            </ul>
          </div>
        </div>

        <div class="admin-card admin-card--chart admin-card--inspector admin-card--feature">
          <div class="admin-card__head">
            <h2>
              Inspecionar um dia
            </h2>
            <form class="day-inspector__form" @submit.prevent="inspectDay()">
              <AdminDatePicker v-model="inspectDateKey" />
              <button type="submit" class="button button--primary" :disabled="dayLoading">
                {{ dayLoading ? 'Buscando…' : 'Ver dia' }}
              </button>
            </form>
          </div>

          <p v-if="dayError" class="admin-error">{{ dayError }}</p>

          <template v-if="dayLoaded && !dayLoading">
            <div class="day-inspector__summary">
              <span class="day-inspector__title">{{ inspectDayTitle }}</span>
              <span class="day-inspector__total">{{ dayAppointments.length }} agendamento(s)</span>
              <span class="day-inspector__badges">
                <span class="admin-badge admin-badge--confirmed">{{ inspectDaySummary.CONFIRMED }} confirmados</span>
                <span class="admin-badge admin-badge--completed">{{ inspectDaySummary.COMPLETED }} concluídos</span>
                <span class="admin-badge admin-badge--cancelled">{{ inspectDaySummary.CANCELLED }} cancelados</span>
                <span class="admin-badge admin-badge--no_show">{{ inspectDaySummary.NO_SHOW }} faltas</span>
              </span>
            </div>
            <DayAppointmentList :appointments="dayAppointments" @changed="inspectDay(true)" />
          </template>
          <p v-else-if="!dayLoading" class="admin-dashboard__empty-hint">Escolha uma data e clique em "Ver dia" para ver os agendamentos detalhados daquele dia.</p>
        </div>

        <div v-if="canSeeMoney && revenueVsExpenses" class="admin-card admin-card--list">
          <h2>
            Receita x Gastos (mês)
          </h2>
          <div class="rev-exp">
            <div class="rev-exp__row">
              <span class="rev-exp__label">Receita</span>
              <div class="rev-exp__track">
                <div class="rev-exp__fill rev-exp__fill--revenue" :style="{ width: `${revenueVsExpenses.revenuePct}%` }" />
              </div>
              <span class="rev-exp__value">{{ formatCurrency(stats.revenueThisMonthCents) }}</span>
            </div>
            <div class="rev-exp__row">
              <span class="rev-exp__label">Gastos</span>
              <div class="rev-exp__track">
                <div class="rev-exp__fill rev-exp__fill--expenses" :style="{ width: `${revenueVsExpenses.expensesPct}%` }" />
              </div>
              <span class="rev-exp__value">{{ formatCurrency(stats.expensesThisMonthCents) }}</span>
            </div>
          </div>
        </div>

        <!-- Listas em colunas que se encaixam (como mural): na grade, cada linha
             tinha a altura do cartão mais alto e sobravam buracos. -->
        <div class="admin-dashboard__lists">
        <div v-if="canSeeMoney" class="admin-card admin-card--list">
          <h2>
            Gastos por categoria (mês)
          </h2>
          <CategoryBarList v-if="stats.expensesByCategory.length" :data="stats.expensesByCategory" />
          <div v-else class="admin-card__empty">
            <p>Nenhum gasto cadastrado este mês.</p>
          </div>
        </div>

        <div class="admin-card admin-card--list">
          <h2>
            Estoque baixo
          </h2>
          <ul v-if="stats.lowStockItems.length" class="low-stock-list">
            <li v-for="item in stats.lowStockItems" :key="item.id" class="low-stock-list__row">
              <span>{{ item.name }}</span>
              <span class="low-stock-list__qty">{{ item.quantity }} {{ item.unit }} / mín. {{ item.minQuantity }} {{ item.unit }}</span>
            </li>
          </ul>
          <!-- Ícone de check em vez do "caixa vazia" genérico: aqui a ausência
               de itens é uma notícia BOA (nada abaixo do mínimo), não uma
               falta de dado — o ícone deve refletir isso. -->
          <div v-else class="admin-card__empty admin-card__empty--success">
            <p>Nenhum item abaixo do mínimo cadastrado.</p>
          </div>
        </div>

        <div class="admin-card admin-card--list">
          <h2>
            Próximos agendamentos
          </h2>
          <ul v-if="stats.upcomingAppointments.length" class="upcoming-list">
            <li v-for="appt in stats.upcomingAppointments" :key="appt.id" class="upcoming-list__row">
              <span class="upcoming-list__when">{{ formatUpcoming(appt.startAt) }}</span>
              <span class="upcoming-list__info">
                <span class="upcoming-list__name">{{ appt.customerName }}</span>
                <span class="upcoming-list__service">{{ appt.serviceName }}</span>
              </span>
            </li>
          </ul>
          <div v-else class="admin-card__empty">
            <p>Nenhum agendamento confirmado pela frente.</p>
          </div>
        </div>

        <div class="admin-card admin-card--list">
          <h2>
            Lembretes (7 dias)
          </h2>
          <ul v-if="stats.upcomingReminders.length" class="upcoming-list">
            <li
              v-for="reminder in stats.upcomingReminders"
              :key="`${reminder.kind}-${reminder.returnReminderId ?? reminder.customerId}`"
              class="upcoming-list__row upcoming-list__row--clickable"
              @click="router.push({ name: 'admin-patient-detail', params: { id: reminder.customerId } })"
            >
              <span class="upcoming-list__when">{{ reminder.kind === 'BIRTHDAY' ? '🎂' : '🔁' }} {{ formatUpcoming(reminder.date) }}</span>
              <span class="upcoming-list__info">
                <span class="upcoming-list__name">{{ reminder.customerName }}</span>
                <span class="upcoming-list__service">
                  {{ reminder.kind === 'BIRTHDAY' ? 'Aniversário' : `Retorno · ${reminder.serviceName}` }}
                </span>
              </span>
            </li>
          </ul>
          <div v-else class="admin-card__empty admin-card__empty--success">
            <p>Nenhum lembrete de retorno ou aniversário nos próximos 7 dias.</p>
          </div>
        </div>

        <div class="admin-card admin-card--list">
          <h2>
            Serviços mais procurados (mês)
          </h2>
          <ul v-if="stats.topServices.length" class="top-services-list">
            <li v-for="(service, i) in stats.topServices" :key="service.id" class="top-services-list__row">
              <span class="top-services-list__rank">{{ i + 1 }}</span>
              <span class="top-services-list__name">{{ service.name }}</span>
              <div class="top-services-list__track">
                <div class="top-services-list__fill" :style="{ width: `${(service.count / maxServiceCount) * 100}%` }" />
              </div>
              <span class="top-services-list__count">{{ service.count }}</span>
            </li>
          </ul>
          <div v-else class="admin-card__empty">
            <p>Nenhum agendamento cadastrado este mês.</p>
          </div>
        </div>
        </div>
      </div>
    </div>
    </Transition>
  </div>
</template>

<style scoped>
.admin-dashboard__hero {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-5);
  margin-bottom: var(--space-6);
  padding: var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--color-fill-900);
  color: #fff;
  box-shadow: var(--shadow-lg);
}

.admin-dashboard__hero-intro {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

/* Sobrescreve o círculo rosé-sobre-branco de .admin-page-icon (global.css):
   sobre o próprio gradiente rosé do hero ele precisa ser translúcido em vez
   de opaco, senão vira um círculo rosé-claro chapado sem relação com o fundo. */
.admin-dashboard__hero-intro .admin-page-icon {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}

.admin-dashboard__hero-intro h1 {
  color: #fff;
}

.admin-dashboard__hero-intro p {
  color: rgba(255, 255, 255, 0.78);
}

.admin-dashboard__hero-stat {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  text-align: right;
}

.admin-dashboard__hero-stat-label {
  font-size: max(0.78rem, 13px);
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  color: rgba(255, 255, 255, 0.75);
}

.admin-dashboard__hero-stat-value {
  font-family: var(--font-display);
  /* O número mais importante da tela: bem maior que qualquer valor de KPI
     card abaixo (que vai até ~2.6rem no cartão de destaque) — é esse salto
     de escala que sinaliza "olhe aqui primeiro" antes de qualquer outra
     coisa no painel. */
  font-size: clamp(3rem, 12vw, 4.75rem);
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.admin-dashboard__hero-stat-hint {
  font-size: max(0.82rem, 13px);
  color: rgba(255, 255, 255, 0.75);
}

@media (max-width: 600px) {
  .admin-dashboard__hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .admin-dashboard__hero-stat {
    align-items: flex-start;
    text-align: left;
  }
}

.admin-dashboard__kpis {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: var(--space-5);
  margin-bottom: var(--space-7);
}

@media (max-width: 640px) {
  /* Em telas bem estreitas, auto-fill às vezes decide encaixar uma 2ª
     coluna mesmo sem espaço real pra ela (ex.: 358px de container virava
     "268px 66px" — bem abaixo do mínimo de 230px pedido), porque o cálculo
     de quantas trilhas cabem não é feito com o mesmo resultado que a
     distribuição 1fr depois aplica. O card espremido em 66px quebrava o
     texto letra por letra. Trocar só grid-template-columns por 1fr não
     bastou (confirmado testando até com !important direto no elemento —
     o valor computado continuava vindo do auto-fill antigo; parece uma
     peculiaridade real do Chromium ao recalcular auto-fill quando os itens
     do grid têm container-type, ver .kpi-card abaixo). Sair do grid de
     vez com flex em coluna única contorna o problema por completo. */
  .admin-dashboard__kpis {
    display: flex;
    flex-direction: column;
  }
}

.kpi-card {
  /* container-type habilita cqw abaixo: o tamanho da fonte do valor passa a
     reagir à largura REAL do card (quantas colunas o grid auto-fill decidiu
     encaixar), não à largura da viewport — um clamp em vw não sabia se o
     card tinha 4 ou 7 colunas ao lado, então "R$ 50,00" cabia mas
     "-R$ 50,00" (um caractere a mais) já estourava a borda em telas largas
     com muitas colunas, mesmo a viewport sendo grande. */
  container-type: inline-size;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-5) var(--space-6) var(--space-6);
  transition: transform var(--duration-base) var(--ease-premium), box-shadow var(--duration-base) var(--ease-premium), border-color var(--duration-base) var(--ease-premium);
}

.kpi-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-md);
  border-color: var(--color-rose-300);
}

a.kpi-card {
  color: inherit;
}

.kpi-card--link:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-md);
  border-color: var(--color-rose-500);
}

.kpi-card--accent {
  background: var(--color-fill-900);
  border-color: transparent;
  color: #fff;
}

.kpi-card--accent .kpi-card__label,
.kpi-card--accent .kpi-card__hint {
  color: rgba(255, 255, 255, 0.75);
}

.kpi-card--negative .kpi-card__value {
  color: var(--color-danger);
}

.kpi-card--gold {
  border-color: color-mix(in srgb, var(--color-gold-500) 45%, var(--color-border));
}

.kpi-card--gold:hover {
  border-color: var(--color-gold-500);
}

.kpi-card__icon--gold {
  background: var(--color-gold-100);
  color: var(--color-gold-700);
}

.kpi-card--gold .kpi-card__value {
  color: var(--color-gold-700);
}

/* Aviso de estoque baixo mais presente que só a borda vermelha de antes: um
   fundo levemente tingido (não chapado — continua um cartão de trabalho, não
   um alerta modal) mais o ponto pulsante (ver .kpi-card__alert-dot) juntos
   fazem esse cartão se destacar na leitura rápida da grade, proporcional à
   urgência real de "itens abaixo do mínimo". */
.kpi-card--warning {
  border-color: var(--color-danger);
  background: var(--color-surface);
}

.kpi-card__alert-dot {
  position: absolute;
  top: var(--space-4);
  right: var(--space-4);
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-danger);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-danger) 18%, transparent);
  animation: kpi-alert-pulse 2.2s ease-in-out infinite;
}

@keyframes kpi-alert-pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.35);
    opacity: 0.6;
  }
}

.kpi-card--ring {
  flex-direction: row;
  align-items: center;
  gap: var(--space-4);
  /* O anel + rótulo lado a lado precisam de mais largura que um card comum
     pra "Taxa de conclusão" não quebrar palavra no meio (span 2 colunas do
     grid) — em telas muito estreitas o grid já virou 1 coluna e span:2 não
     faz diferença nenhuma (não existe uma 2ª coluna pra ocupar). */
  grid-column: span 2;
}

.kpi-card--ring__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.kpi-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  margin-bottom: 6px;
  background: var(--color-rose-100);
  color: var(--color-rose-700);
}

.kpi-card__icon--on-accent {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.kpi-card__icon--warning {
  background: #fce4de;
  color: var(--color-danger);
}

.kpi-card__label {
  font-size: max(0.78rem, 13px);
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  color: var(--color-ink-soft);
}

.kpi-card__value {
  font-family: var(--font-display);
  /* cqw = 1% da largura do próprio .kpi-card (container-type acima) — troquei
     de vw pra isso porque um clamp baseado na largura da VIEWPORT não sabe
     quantas colunas o grid auto-fill decidiu encaixar lado a lado; o mesmo
     valor de vw resultava num tamanho grande demais sempre que a tela tinha
     colunas suficientes pra apertar o card, estourando a borda com valores
     de 4+ dígitos como "-R$ 50,00".
     Reduzido em relação à versão anterior (14cqw/2.5rem máx.) de propósito:
     agora que "hoje" ganhou destaque próprio no hero, os cards comuns podem
     ceder espaço de escala pros cartões --accent/--gold abaixo, criando uma
     segunda camada de hierarquia dentro da própria grade. */
  font-size: clamp(1.3rem, 11cqw, 2.05rem);
  font-weight: 600;
  color: var(--color-rose-900);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.kpi-card--accent .kpi-card__value,
.kpi-card--gold .kpi-card__value {
  /* Os dois "segundos números mais importantes" da tela (receita do mês e
     ticket médio) — maiores que os cards comuns, mas claramente menores que
     o número do hero, mantendo os três níveis de leitura distintos. */
  font-size: clamp(1.6rem, 15cqw, 2.6rem);
}

.kpi-card--accent .kpi-card__value {
  color: #fff;
}

.kpi-card__hint {
  font-size: max(0.78rem, 13px);
  color: var(--color-ink-muted);
}

.admin-dashboard__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: var(--space-5);
}

@media (min-width: 1100px) {
  .admin-dashboard__grid {
    grid-template-columns: repeat(3, 1fr);
  }

  .admin-card--chart {
    grid-column: span 2;
  }
}

.admin-card {
  position: relative;
  overflow: hidden;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-5);
  transition: transform var(--duration-base) var(--ease-premium), box-shadow var(--duration-base) var(--ease-premium), border-color var(--duration-base) var(--ease-premium);
}

.admin-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: transparent;
  opacity: 0;
  transition: opacity var(--duration-base) var(--ease-premium);
}

.admin-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-md);
  border-color: var(--color-rose-300);
}

.admin-card:hover::before {
  opacity: 1;
}

/* Cartões de análise/ferramenta (gráfico de agendamentos, status do mês,
   inspecionar um dia): fita superior sempre visível (não só no :hover) e um
   fundo com gradiente bem sutil pra se diferenciar dos cartões de listagem
   de apoio abaixo — o objetivo é que o olho pouse nestes primeiro. */
.admin-card--feature {
  padding-block: var(--space-6);
  background: var(--color-surface);
}

.admin-card--feature::before {
  opacity: 1;
}

.admin-card--feature h2 {
  font-size: 1.15rem;
}

/* Cartões de listagem de apoio (receita x gastos, categorias, estoque,
   próximos, top serviços): mais enxutos — menos padding, título menor — pra
   não competir em peso visual com os --feature acima. */
.admin-card--list {
  padding: var(--space-4) var(--space-5);
}

.admin-card--list h2 {
  font-size: max(0.95rem, 13px);
}

.admin-card h2 {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 1.05rem;
  margin-bottom: var(--space-4);
}

.admin-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.admin-card__head h2 {
  margin-bottom: 0;
}

.chart-range {
  display: flex;
  gap: 2px;
  background: var(--color-surface-muted);
  border-radius: var(--radius-pill);
  padding: 3px;
  margin-bottom: var(--space-4);
}

.chart-range__btn {
  background: none;
  border: none;
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  font-size: max(0.75rem, 13px);
  font-weight: 700;
  color: var(--color-ink-muted);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard), color var(--duration-fast) var(--ease-standard);
}

.chart-range__btn:hover {
  color: var(--color-rose-700);
}

.chart-range__btn--active {
  background: var(--color-fill-900);
  color: #fff;
}

.chart-range__btn:disabled {
  cursor: default;
  opacity: 0.55;
}

/* Gráfico durante a troca de período (ver chartLoading em selectChartRange):
   o resto do painel continua 100% interativo, só o próprio gráfico esmaece
   até o novo período chegar — nada de derrubar a tela inteira pro spinner
   de carregamento por causa de um clique num filtro. */
.admin-card--chart :deep(.is-loading) {
  opacity: 0.4;
  transition: opacity var(--duration-fast) var(--ease-standard);
  pointer-events: none;
}

.admin-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--color-rose-100);
  color: var(--color-rose-700);
}

.admin-dashboard__empty-hint {
  color: var(--color-ink-soft);
  font-size: max(0.9rem, 13px);
}

/* Estado vazio "com desenho" pros cartões de listagem sem dado — troca uma
   única linha de texto apagado por um ícone centralizado + texto, do jeito
   que os componentes LoadingState/EmptyState compartilhados já fazem em
   outras telas (aqui em miniatura, dentro do próprio cartão, porque não faz
   sentido puxar o componente cheio — que ocupa a tela toda — pra um bloco
   pequeno dentro de um card). */
.admin-card__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding-block: var(--space-5);
  text-align: center;
  color: var(--color-ink-soft);
  font-size: max(0.88rem, 13px);
}

.admin-card__empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--color-surface-muted);
  color: var(--color-ink-soft);
}

.admin-card__empty-icon--success {
  background: color-mix(in srgb, var(--color-success) 14%, transparent);
  color: var(--color-success);
}

/* Empilhado (anel em cima, lista embaixo) em vez de lado a lado: um anel
   grande o bastante pra ler bem (ver pedido de aumentar os KPIs) ao lado de
   rótulos como "Não compareceu" simplesmente não cabia na largura de um card
   do grid sem cortar texto (overflow:hidden do .admin-card) ou quebrar
   palavra no meio — de pé, a lista usa a largura INTEIRA do card (2 colunas)
   em vez de dividir espaço com o anel. */
.status-donut {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
}

.status-list {
  /* Coluna única, não grade 2x2: o card "Status" é 1 de 3 colunas dentro do
     .container de 1120px do site (~340px de largura real) — dividir isso ao
     meio pra caber 2 status lado a lado deixava cada rótulo mais apertado
     ainda do que a versão anterior (lado a lado com o anel) que eu tinha
     acabado de corrigir. Em coluna única, cada rótulo usa a largura CHEIA do
     card e cabe numa linha só. */
  width: 100%;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.status-list__row {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: 10px;
  row-gap: 6px;
  min-width: 0;
  transition: opacity var(--duration-fast) var(--ease-standard);
}

.status-list__row.is-dim {
  opacity: 0.4;
}

.status-list__pct {
  font-size: max(0.8rem, 13px);
  font-weight: 700;
  color: var(--color-ink-muted);
  font-variant-numeric: tabular-nums;
}

.status-list__bar {
  grid-column: 2 / -1;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-muted);
  overflow: hidden;
}

.status-list__bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  transition: width 0.6s var(--ease-premium);
}

.status-list__dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-list__label {
  /* min-width:0 é o que falta pra um item flex:1 aceitar encolher/quebrar
     linha abaixo da largura natural do próprio texto — sem isso, "Não
     compareceu" simplesmente ultrapassava a borda do card (cortado pelo
     overflow:hidden do .admin-card) em vez de quebrar linha, toda vez que o
     anel do donut (aumentado a pedido) deixava menos espaço sobrando pra
     lista ao lado dele. */
  flex: 1;
  min-width: 0;
  font-size: 1rem;
  color: var(--color-ink);
}

.status-list__count {
  flex-shrink: 0;
  font-family: var(--font-display);
  font-size: 1.3rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-ink);
}

.low-stock-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.low-stock-list__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: max(0.9rem, 13px);
}

.low-stock-list__qty {
  color: var(--color-danger);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.kpi-trend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
  font-size: max(0.72rem, 13px);
  font-weight: 700;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
}

.kpi-trend--good {
  background: rgba(79, 122, 92, 0.12);
  color: var(--color-success);
}

.kpi-trend--bad {
  background: rgba(164, 69, 63, 0.12);
  color: var(--color-danger);
}

.kpi-trend--on-accent {
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
}

.upcoming-list,
.top-services-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.upcoming-list__row {
  display: flex;
  align-items: baseline;
  gap: var(--space-3);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--color-border);
}

.upcoming-list__row--clickable {
  cursor: pointer;
  border-radius: var(--radius-sm);
  transition: background var(--duration-fast) var(--ease-standard);
}

.upcoming-list__row--clickable:hover {
  background: var(--color-surface-muted);
}

.upcoming-list__row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.upcoming-list__when {
  flex-shrink: 0;
  font-size: max(0.78rem, 13px);
  font-weight: 700;
  color: var(--color-rose-700);
  min-width: 82px;
}

.upcoming-list__info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.upcoming-list__name {
  font-weight: 700;
  color: var(--color-ink);
  font-size: max(0.9rem, 13px);
}

.upcoming-list__service {
  font-size: max(0.8rem, 13px);
  color: var(--color-ink-muted);
}

.top-services-list__row {
  display: grid;
  grid-template-columns: 20px 1fr auto;
  align-items: center;
  gap: var(--space-3);
}

.top-services-list__rank {
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--color-rose-300);
  font-size: 1.1rem;
}

.top-services-list__name {
  font-size: max(0.85rem, 13px);
  font-weight: 600;
  color: var(--color-ink);
  grid-column: 2;
  grid-row: 1;
}

.top-services-list__track {
  grid-column: 2;
  grid-row: 2;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-muted);
  overflow: hidden;
}

.top-services-list__fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--color-rose-700);
  min-width: 6px;
  transition: width 0.6s var(--ease-premium);
}

.top-services-list__count {
  grid-column: 3;
  grid-row: 1 / span 2;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--color-ink);
  font-size: 0.85rem;
}

.top-services-list__row {
  row-gap: 4px;
}

.admin-card--inspector {
  display: flex;
  flex-direction: column;
}

.day-inspector__form {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}


.admin-error {
  color: var(--color-danger);
  font-size: max(0.85rem, 13px);
  margin-bottom: var(--space-3);
}

.day-inspector__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  padding-bottom: var(--space-4);
  margin-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.day-inspector__title {
  font-weight: 700;
  color: var(--color-ink);
  /* Sem text-transform:capitalize: dayLabel() (calendar.ts) já devolve a
     string corretamente capitalizada em português — um capitalize aqui
     forçaria também o "de" a maiúscula ("01 De Setembro De 2026", errado). */
}

.day-inspector__total {
  font-size: max(0.85rem, 13px);
  color: var(--color-ink-muted);
}

.day-inspector__badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-left: auto;
}

.admin-badge {
  font-size: max(0.7rem, 13px);
  font-weight: 700;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-muted);
  color: var(--color-ink-muted);
}

.admin-badge--confirmed {
  background: var(--color-rose-100);
  color: var(--color-rose-700);
}

.admin-badge--completed {
  background: #e4ede6;
  color: var(--color-success);
}

.admin-badge--cancelled {
  background: var(--color-surface-muted);
  color: var(--color-ink-soft);
}

.admin-badge--no_show {
  background: #f3e2df;
  color: var(--color-danger);
}

.rev-exp {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-block: var(--space-2);
}

.rev-exp__row {
  display: grid;
  grid-template-columns: 56px 1fr auto;
  align-items: center;
  gap: var(--space-3);
}

.rev-exp__label {
  font-size: max(0.82rem, 13px);
  font-weight: 600;
  color: var(--color-ink-muted);
}

.rev-exp__track {
  height: 14px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-muted);
  overflow: hidden;
}

.rev-exp__fill {
  height: 100%;
  border-radius: var(--radius-pill);
  min-width: 14px;
  transition: width 0.7s var(--ease-premium);
}

.rev-exp__fill--revenue {
  background: var(--color-success);
}

.rev-exp__fill--expenses {
  background: var(--color-danger);
}

.rev-exp__value {
  font-size: max(0.85rem, 13px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--color-ink);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .kpi-card__alert-dot {
    animation: none;
  }
}

/* --- Acabamento premium (regras de tela de aplicativo) ---
   Declarado por último de propósito: sobrepõe o visual antigo mantendo
   todas as classes, das quais dependem as animações de entrada e a
   contagem dos números (script acima).
   - Sem "hero": o topo é uma linha de título (substantivo + data) e o
     número que responde a pergunta da tela — quantos atendimentos hoje —
     à direita, em tipo grande, sem faixa colorida nem brilho.
   - KPIs são tipografia: um contêiner único dividido por linhas finas,
     rótulo em caixa normal acima do valor, valor em tinta; sem ícone em
     círculo e sem cartão de fundo colorido. Cor só onde é dado (estoque
     em falta, saldo negativo). */
.admin-dashboard__hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-5);
  min-height: 0;
  padding: 0 0 var(--space-6);
  margin-bottom: 0;
  background: none;
  color: var(--color-ink);
  border: none;
  border-radius: 0;
  overflow: visible;
}

.admin-dashboard__hero h1 {
  color: var(--color-rose-900);
  font-size: 2.1rem;
}

.admin-dashboard__hero p {
  color: var(--color-ink-muted);
  font-size: 1.05rem;
}

.admin-dashboard__hero-stat {
  align-items: flex-end;
  text-align: right;
}

.admin-dashboard__hero-stat-label,
.admin-dashboard__hero-stat-hint {
  color: var(--color-ink-muted);
  text-transform: none;
  letter-spacing: 0;
  font-size: max(0.95rem, 13px);
  font-weight: 600;
}

.admin-dashboard__hero-stat-hint {
  font-weight: 400;
}

.admin-dashboard__hero-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-5) var(--space-7);
  min-width: 0;
  max-width: 100%;
}

/* "dias ainda têm horário livre, de 10" numa linha só empurrava o número para fora da tela. */
.admin-dashboard__hero-stat-hint {
  max-width: 20ch;
}

/* Celular: "Hoje" e "Até o Natal" lado a lado (empilhados ocupavam meia tela). */
@media (max-width: 699px) {
  .admin-dashboard__hero-stats {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: var(--space-4);
    width: 100%;
  }

  .admin-dashboard__hero-stat {
    align-items: flex-start;
    text-align: left;
  }
}

.admin-dashboard__hero-stat--natal .admin-dashboard__hero-stat-value {
  color: var(--color-gold-700);
}

.admin-dashboard__hero-stat-value {
  color: var(--color-rose-900);
  font-size: 2.6rem;
  font-weight: 400;
  line-height: 1.1;
  text-shadow: none;
}

.admin-dashboard__kpis {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-4);
}

/* ---- Tipografia única dos indicadores ----
   Serifada só em títulos; todo NÚMERO em Manrope (--font-display) com
   algarismos tabulares, peso 700. O tamanho acompanha a largura do cartão
   (container query): "R$ 3.600,00" cortava em cartão estreito. */
.kpi-card,
.today__card,
.today__next {
  container-type: inline-size;
}

.kpi-card__value,
.kpi-card--fill .kpi-card__value,
.kpi-card--fill.kpi-card--negative .kpi-card__value,
.today__value,
.today__time,
.admin-dashboard__hero-stat-value {
  font-family: var(--font-display);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 1.1;
  white-space: nowrap;
}

.kpi-card__value,
.kpi-card--fill .kpi-card__value,
.kpi-card--fill.kpi-card--negative .kpi-card__value,
.today__value {
  font-size: clamp(1.3rem, 13cqi, 2.4rem);
  margin: 6px 0 4px;
}

.today__time {
  font-size: clamp(1.4rem, 9cqi, 2.4rem);
}

/* Valores em reais têm 12+ caracteres ("R$ 12.390,00"): com 13cqi passavam da borda do cartão. */
.kpi-card .kpi-card__value[data-count-currency] {
  font-size: clamp(1.1rem, 9.5cqi, 2.4rem);
}

.kpi-card__label,
.today__label {
  font-size: max(0.95rem, 13px);
  font-weight: 600;
}

.kpi-card__hint,
.today__hint {
  font-size: max(0.92rem, 13px);
  line-height: 1.4;
}

/* Espaço interno igual em todos os cartões, e mesma altura na linha. */
.kpi-card,
.today__card,
.today__next {
  padding: var(--space-5);
}

/* Saúde da clínica: quantos couberem por linha (recepção vê menos cartões). */
/* Colunas fixas para as linhas fecharem cheias: 6 cartões (com valores) em
   3 colunas, 4 cartões (recepção) em 4; no celular, 2 por linha. */
.admin-dashboard__kpis--health {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (min-width: 900px) {
  .admin-dashboard__kpis--3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .admin-dashboard__kpis--4 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.admin-dashboard__band-title {
  margin: var(--space-7) 0 var(--space-4);
  font-family: var(--font-serif);
  font-size: 1.5rem;
  font-weight: 400;
  color: var(--color-rose-900);
}

/* ---- Hoje: próximo atendimento em destaque + dois cartões de ação ---- */
.today {
  display: grid;
  gap: var(--space-4);
  grid-template-columns: minmax(0, 1.4fr) repeat(2, minmax(0, 1fr));
}

.today__next,
.today__card {
  position: relative;
  display: grid;
  align-content: start;
  gap: 4px;
  padding: var(--space-5) var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  color: var(--color-ink);
  text-decoration: none;
}

/* O próximo atendimento é o destaque: campo escuro (pinheiro no Natal). */
.today__next {
  background: var(--color-dusk-900);
  color: #fff;
}

.today__label {
  font-size: max(0.95rem, 13px);
  font-weight: 600;
  color: var(--color-ink-muted);
}

.today__next .today__label {
  color: var(--color-gold-500);
}

.today__time {
  color: #fff;
}

.today__who {
  font-size: 1.25rem;
  font-weight: 700;
}

.today__what {
  font-size: max(1rem, 13px);
  color: rgba(255, 255, 255, 0.75);
}

.today__value {
  color: var(--color-rose-900);
}

.today__hint {
  font-size: max(0.95rem, 13px);
  color: var(--color-ink-muted);
}

.today__card--alert .today__value {
  color: var(--color-danger);
}

a.today__card {
  transition: translate var(--duration-base) var(--ease-premium), box-shadow var(--duration-base) var(--ease-premium);
}

a.today__card:hover {
  translate: 0 -2px;
  box-shadow: var(--shadow-md);
}

.trend-up {
  color: var(--color-success);
  font-weight: 700;
}

.trend-down {
  color: var(--color-danger);
  font-weight: 700;
}

@media (max-width: 899px) {
  .today {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .today__next {
    grid-column: 1 / -1;
  }
}

/* Cartões brancos com sombra suave; os quatro números do mês vêm em blocos
   coloridos (vinho, rosé, dourado, sálvia), como num dashboard. */
.kpi-card,
.kpi-card--gold,
.kpi-card--warning,
.kpi-card--negative {
  background: var(--color-surface);
  color: var(--color-ink);
  border: none;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
  padding: var(--space-5);
  min-height: 0;
}

.kpi-card::before,
.kpi-card::after {
  display: none;
}

.kpi-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.kpi-card__label {
  color: var(--color-ink-muted);
  font-size: max(0.9rem, 13px);
  font-weight: 600;
}

.kpi-card__value {
  color: var(--color-ink);
  font-size: 1.9rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  margin-top: 4px;
}

.kpi-card--negative .kpi-card__value,
.kpi-card--warning .kpi-card__value {
  color: var(--color-danger);
}

.kpi-card__hint {
  color: var(--color-ink-muted);
  font-size: max(0.85rem, 13px);
}

.kpi-card--fill {
  overflow: hidden;
  color: #fff;
  min-height: 140px;
}

/* (O brilho redondo no canto saiu: cor chapada e o número grande bastam.) */

.kpi-card--wine { background: var(--fill-wine); }
.kpi-card--rose { background: var(--fill-rose); }
.kpi-card--gold-fill { background: var(--fill-gold); }
.kpi-card--sage { background: var(--fill-sage); }

.kpi-card--fill .kpi-card__label,
.kpi-card--fill .kpi-card__hint,
.kpi-card--fill .kpi-trend {
  color: rgba(255, 255, 255, 0.85);
  background: none;
}

.kpi-card--fill .kpi-card__value,
.kpi-card--fill.kpi-card--negative .kpi-card__value {
  color: #fff;
  font-size: clamp(1.9rem, 1.4vw + 1.2rem, 2.6rem);
  letter-spacing: -0.02em;
}

/* Dourado é claro: texto escuro para ler bem. */
.kpi-card--gold-fill,
.kpi-card--gold-fill .kpi-card__value {
  color: #3a2a17;
}

.kpi-card--gold-fill .kpi-card__label,
.kpi-card--gold-fill .kpi-card__hint,
.kpi-card--gold-fill .kpi-trend {
  color: rgba(58, 42, 23, 0.78);
}

.kpi-card--gold-fill .kpi-card__value {
  color: #3a2a17;
}

.kpi-card--gold .kpi-card__value {
  color: var(--color-gold-700);
}

/* Cartões de gráfico e listas: brancos, sem borda, sombra suave. */
.admin-card::before {
  display: none;
}

.admin-card,
.admin-card--feature,
.admin-card--chart {
  background: var(--color-surface);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

:root[data-theme='dark'] .admin-card,
:root[data-theme='dark'] .kpi-card:not(.kpi-card--fill) {
  border: 1px solid var(--color-border);
}

.admin-card:hover {
  transform: none;
  box-shadow: var(--shadow-sm);
}

.admin-card--feature h2,
.admin-card h2 {
  color: var(--color-ink);
}

/* --- Cartões de lista do Painel: título numa faixa colorida (como o
   cabeçalho de tabela da referência), um tom por cartão. --- */
.admin-dashboard__grid {
  align-items: start;
}

.admin-card--list {
  padding: 0 0 var(--space-4);
  overflow: hidden;
}

.admin-card--list > h2 {
  margin: 0 0 var(--space-4);
  padding: var(--space-3) var(--space-5);
  font-size: max(0.95rem, 13px);
  color: #fff;
  background: var(--fill-wine);
}

.admin-card--list:nth-child(4n + 2 of .admin-card--list) > h2 { background: var(--fill-rose); }
.admin-card--list:nth-child(4n + 3 of .admin-card--list) > h2 { background: var(--fill-gold); color: #3a2a17; }
.admin-card--list:nth-child(4n + 4 of .admin-card--list) > h2 { background: var(--fill-sage); }

.admin-card--list > :not(h2) {
  margin-inline: var(--space-5);
}

.admin-dashboard__lists {
  grid-column: 1 / -1;
  columns: 3 280px;
  column-gap: var(--space-5);
}

.admin-dashboard__lists > .admin-card {
  break-inside: avoid;
  margin-bottom: var(--space-5);
}

/* Horário/data como etiqueta. */
.upcoming-list__when {
  align-self: center;
  min-width: 96px;
  text-align: center;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--color-rose-100);
  color: var(--color-rose-900);
  font-size: max(0.75rem, 13px);
  white-space: nowrap;
}

.upcoming-list__row {
  align-items: center;
}

.upcoming-list__row--clickable {
  border-radius: 0;
}

/* Posição no ranking em círculo colorido; barra no rosé da marca. */
.top-services-list__rank {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--fill-wine);
  color: #fff;
  font-size: max(0.8rem, 13px);
}

.top-services-list__row:nth-child(2) .top-services-list__rank { background: var(--fill-rose); }
.top-services-list__row:nth-child(3) .top-services-list__rank { background: var(--fill-gold); color: #3a2a17; }
.top-services-list__row:nth-child(n + 4) .top-services-list__rank { background: var(--color-surface-muted); color: var(--color-ink-muted); }

.top-services-list__row {
  grid-template-columns: 26px 1fr auto;
}

.top-services-list__fill {
  background: var(--fill-rose);
}

.rev-exp__fill--revenue {
  background: var(--fill-sage);
}

.rev-exp__fill--expenses {
  background: var(--fill-wine);
}

/* Estoque baixo: quantidade numa etiqueta vermelha. */
.low-stock-list__qty {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--color-danger-bg);
  color: var(--color-danger-ink);
  font-size: max(0.78rem, 13px);
}

/* Celular: dois blocos por linha (um embaixo do outro rolava demais). */
@media (max-width: 640px) {
  .admin-dashboard__kpis {
    display: grid;
    gap: var(--space-3);
  }

  .kpi-card,
  .kpi-card--fill {
    min-height: 0;
    padding: var(--space-4);
  }

  .kpi-card__value,
  .kpi-card--fill .kpi-card__value {
    font-size: 1.35rem;
  }
  /* Anel em cima do texto: lado a lado a "Taxa de conclusão" quebrava letra a letra. */
  .kpi-card--ring {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 900px) {
  .admin-dashboard__kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .admin-dashboard__kpis > :last-child {
    grid-column: span 2;
  }
}

/* No celular o título e o número de hoje empilham, alinhados à esquerda
   (o align-items: flex-end acima é para a linha única do desktop). */
@media (max-width: 600px) {
  .admin-dashboard__hero {
    align-items: flex-start;
  }

  .admin-dashboard__hero-stat {
    align-items: flex-start;
    text-align: left;
  }
}
</style>
