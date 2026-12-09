<script setup lang="ts">
import { useSiteContentStore } from '@/stores/siteContent';
import { assetUrl } from '@/utils/images';
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { gsap, prefersReducedMotion } from '@/lib/motion';
import { applyTiltHover } from '@/composables/useTiltHover';
import { applyScrollReveal } from '@/composables/useScrollReveal';
import { applyPhotoReveal } from '@/composables/useStaggerReveal';
import { useHeroIntro } from '@/composables/useHeroIntro';
import { applySplitHeadingReveal } from '@/composables/useSplitReveal';
import { refreshScroll } from '@/composables/useSmoothScroll';
import { useGsapContext } from '@/composables/useGsapContext';
import { fetchCategories } from '@/services/catalog.service';
import { useSettingsStore } from '@/stores/settings';
import { instagramLink } from '@/services/settings.service';
import type { ServiceCategory } from '@/types';
import { FALLBACK_CATEGORIES } from '@/data/fallback';
import MarqueeRibbon from '@/components/MarqueeRibbon.vue';
import SnowDrift from '@/components/SnowDrift.vue';
import ChristmasLights from '@/components/ChristmasLights.vue';
import { christmasEnabled, daysUntilChristmasEve } from '@/utils/season';
import { fetchFreeDaysUntilEve } from '@/services/availability.service';

useHeroIntro('.hero');

const settings = useSettingsStore();
settings.load();
const site = useSiteContentStore();

const categories = ref<ServiceCategory[]>([]);
const motion = useGsapContext();
let cleanupHovers: Array<() => void> = [];

// Listas (passos, diferenciais): cada item sobe em sequência quando a lista
// chega à tela — título primeiro, depois o texto (a ordem de leitura).
function animateLists() {
  if (prefersReducedMotion()) return;
  gsap.utils.toArray<HTMLElement>('[data-list-reveal]').forEach((list) => {
    gsap.from(list.querySelectorAll(':scope > li'), {
      y: 32,
      opacity: 0,
      duration: 1,
      stagger: 0.09,
      ease: 'premium-out',
      scrollTrigger: { trigger: list, start: 'top 82%', once: true },
    });
  });
}

// Profundidade: a foto anda um pouco mais devagar que a janela que a contém.
function applyPhotoParallax() {
  if (prefersReducedMotion()) return;
  gsap.utils.toArray<HTMLElement>('[data-depth]').forEach((frame) => {
    const img = frame.querySelector('img');
    if (!img) return;
    gsap.fromTo(
      img,
      { yPercent: -6, scale: 1.12 },
      { yPercent: 6, scale: 1.04, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });
}

onMounted(async () => {
  try {
    const { categories: data } = await fetchCategories();
    categories.value = data.length ? data : FALLBACK_CATEGORIES;
  } catch {
    categories.value = FALLBACK_CATEGORIES;
  }
  loadNatalDays();

  // Depende de conteúdo da API (cards, destaque): só existe depois dos v-if.
  await nextTick();
  motion.run(() => {
    applyScrollReveal('.home');
    applyPhotoReveal('.specialties', '.specialty-card--photo');
    applySplitHeadingReveal('[data-split]');
    animateLists();
    applyPhotoParallax();
  });
  cleanupHovers = [applyTiltHover('.specialties', '.specialty-card', 4)];
  refreshScroll();
});

// --- Natal --------------------------------------------------------------
// Na temporada o topo vira noite (verde-pinheiro, luzinhas, neve acumulada) e
// entra a seção do calendário de dezembro com os dias livres reais.
const daysToEve = daysUntilChristmasEve();
const natal = computed(() => christmasEnabled(site.get('season.natal')));
const showNatalBand = computed(() => natal.value && daysToEve > 0);
const natalPhoto = computed(
  () => assetUrl(categories.value.find((c) => c.slug === 'limpeza-de-pele')?.imageUrl ?? '/services/limpeza-de-pele.jpg'),
);
const natalFreeDays = ref<string[] | null>(null);

async function loadNatalDays() {
  // Serviço de referência: o primeiro do destaque (o mais procurado).
  const serviceId = categories.value.find((c) => c.featured)?.services?.[0]?.id ?? categories.value[0]?.services?.[0]?.id;
  if (!showNatalBand.value || !serviceId) return;
  try {
    natalFreeDays.value = await fetchFreeDaysUntilEve(serviceId);
  } catch {
    natalFreeDays.value = null; // sem a agenda, o calendário fica sem marcação
  }
}

// Contagem regressiva até a véspera (24/12, 00h), atualizada a cada 30 s.
const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 30_000);
onUnmounted(() => {
  clearInterval(tick);
  cleanupHovers.forEach((fn) => fn());
});
const countdown = computed(() => {
  const eve = new Date(new Date(now.value).getFullYear(), 11, 24).getTime();
  const ms = Math.max(0, eve - now.value);
  return [
    { value: Math.floor(ms / 86_400_000), label: 'dias' },
    { value: Math.floor(ms / 3_600_000) % 24, label: 'horas' },
    { value: Math.floor(ms / 60_000) % 60, label: 'minutos' },
  ];
});

// Calendário de dezembro: semanas de domingo a sábado; cada dia sabe se já
// passou, se tem horário livre (agenda real), ou se é véspera/Natal.
const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const december = computed(() => {
  const today = new Date(now.value);
  const year = today.getFullYear();
  const free = new Set(natalFreeDays.value ?? []);
  const lead = new Date(year, 11, 1).getDay();
  const cells: Array<{ day: number; iso: string; past: boolean; free: boolean; special: string | null } | null> = Array(lead).fill(null);
  for (let day = 1; day <= 31; day++) {
    const iso = `${year}-12-${String(day).padStart(2, '0')}`;
    const past = today.getMonth() === 11 && day < today.getDate();
    cells.push({ day, iso, past, free: free.has(iso), special: day === 24 ? 'Véspera' : day === 25 ? 'Natal' : null });
  }
  return cells;
});
const nextFreeLabel = computed(() => {
  const first = natalFreeDays.value?.[0];
  if (!first) return null;
  const date = new Date(`${first}T12:00:00`);
  const isToday = first === new Date(now.value).toISOString().slice(0, 10);
  if (isToday) return 'hoje';
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric' }).format(date);
});

// --- Conteúdo -------------------------------------------------------------
const featuredCategory = computed(() => categories.value.find((c) => c.featured) ?? null);
const igHref = computed(() => (settings.data?.instagram ? instagramLink(settings.data.instagram) : null));
const igPreviewPhotos = computed(() =>
  categories.value
    .map((c) => assetUrl(c.imageUrl))
    .filter((url): url is string => !!url)
    .slice(0, 6),
);

// Resultados reais da clínica (fotos e vídeos autorizados pelas clientes).
const results = [
  { src: '/results/preenchimento-labial-1.jpg', label: 'Preenchimento labial', note: 'Antes e depois' },
  { src: '/results/toxina-botulinica.jpg', label: 'Toxina botulínica (botox)', note: 'Antes e depois' },
  { src: '/results/harmonizacao-facial.mp4', label: 'Harmonização facial', note: 'Vídeo do procedimento', video: true, poster: 7 },
  { src: '/results/preenchimento-labial-2.jpg', label: 'Preenchimento labial', note: 'Antes e depois' },
  { src: '/results/harmonizacao-corporal.mp4', label: 'Harmonização corporal', note: 'Vídeo do procedimento', video: true, poster: 3 },
] as { src: string; label: string; note: string; video?: boolean; poster?: number }[];

const marqueeItems = computed(() =>
  site
    .get('home.marquee')
    .split('\n')
    .map((w) => w.trim())
    .filter(Boolean),
);
const differentials = computed(() =>
  [1, 2, 3].map((n) => ({ title: site.get(`home.why${n}Title`), text: site.get(`home.why${n}Text`) })),
);
// Passo a passo real: lista ordenada, ordem dita pela posição e pelas palavras.
const steps = computed(() =>
  [1, 2, 3].map((n) => ({ title: site.get(`home.step${n}Title`), text: site.get(`home.step${n}Text`) })),
);
</script>

<template>
  <div class="home" :class="{ 'home--natal': natal }">
    <!-- Topo. Na temporada vira noite: verde-pinheiro, luzinhas douradas ao
         fundo, a foto da Noely no arco com fio dourado desenhado em volta, um
         cartão com o próximo dia livre e neve acumulada na borda de baixo. -->
    <section class="hero" :class="{ 'hero--night': natal }">
      <ChristmasLights v-if="natal" />
      <div class="container hero__grid">
        <div class="hero__text">
          <h1 class="hero__title">{{ site.get('home.heroTitle') }}</h1>
          <p class="hero__lead" data-hero-fade>{{ site.get('home.heroLead') }}</p>
          <div class="hero__actions" data-hero-fade>
            <RouterLink to="/agendar" class="button" :class="natal ? 'button--gold' : 'button--primary'">
              {{ site.get('home.primaryCta') }}
            </RouterLink>
            <RouterLink to="/servicos" class="button" :class="natal ? 'button--night' : 'button--ghost'">
              {{ site.get('home.secondaryCta') }}
            </RouterLink>
          </div>
          <dl class="hero__facts" data-hero-fade>
            <div v-if="categories.length">
              <dt>{{ categories.length }}</dt>
              <dd>especialidades</dd>
            </div>
            <div>
              <dt>{{ site.get('home.fact2Title') }}</dt>
              <dd>{{ site.get('home.fact2Text') }}</dd>
            </div>
            <div>
              <dt>{{ site.get('home.fact3Title') }}</dt>
              <dd>{{ site.get('home.fact3Text') }}</dd>
            </div>
          </dl>
        </div>

        <figure class="hero__photo-wrap">
          <div class="hero__frame">
          <div class="hero__arch-bg" aria-hidden="true" />
          <div class="hero__photo" data-parallax>
            <img :src="assetUrl(site.get('home.heroPhoto'))" :alt="site.get('home.heroCaption')" />
          </div>
          <svg class="hero__arch-line" viewBox="0 0 400 500" preserveAspectRatio="none" aria-hidden="true">
            <path d="M6 500 V200 A194 194 0 0 1 394 200 V500" />
          </svg>
          </div>
          <div v-if="showNatalBand" class="hero__badge">
            <span class="hero__badge-title">Agenda de dezembro aberta</span>
            <span class="hero__badge-text">
              {{ nextFreeLabel ? `Próximo horário livre: ${nextFreeLabel}` : 'Garanta seu horário antes do Natal' }}
            </span>
          </div>
          <figcaption class="hero__caption">{{ site.get('home.heroCaption') }}</figcaption>
        </figure>
      </div>
      <SnowDrift v-if="natal" :ground="showNatalBand ? 'var(--color-bg)' : 'var(--color-rose-100)'" />
    </section>

    <!-- Natal: contagem regressiva ao vivo e o calendário de dezembro com os
         dias que ainda têm horário (agenda real). -->
    <section v-if="showNatalBand" class="natal">
      <div class="container natal__grid">
        <div class="natal__text" data-reveal>
          <h2 class="natal__title" data-split>{{ site.get('home.natalTitle') }}</h2>
          <p class="natal__lead">{{ site.get('home.natalText') }}</p>
          <div class="natal__countdown" role="timer" aria-label="Tempo até a véspera de Natal">
            <div v-for="unit in countdown" :key="unit.label" class="natal__unit">
              <strong>{{ String(unit.value).padStart(2, '0') }}</strong>
              <span>{{ unit.label }}</span>
            </div>
          </div>
          <p class="natal__count-note">até a véspera de Natal</p>
          <RouterLink to="/agendar" class="button button--primary">Escolher meu horário</RouterLink>
        </div>

        <div class="natal__calendar-wrap" data-reveal>
          <figure class="natal__photo" data-depth>
            <img :src="natalPhoto" alt="Limpeza de pele com máscara de ouro na clínica" loading="lazy" decoding="async" />
          </figure>
          <div class="calendar">
            <div class="calendar__head">
              <h3>Dezembro</h3>
              <span class="calendar__legend"><i class="calendar__dot" aria-hidden="true" /> com horário livre</span>
            </div>
            <ol class="calendar__grid">
              <li v-for="(w, i) in WEEKDAYS" :key="`w${i}`" class="calendar__weekday" aria-hidden="true">{{ w }}</li>
              <template v-for="(cell, i) in december" :key="i">
                <li v-if="!cell" class="calendar__empty" aria-hidden="true" />
                <li v-else>
                  <RouterLink
                    v-if="cell.free && !cell.past"
                    to="/agendar"
                    class="calendar__day calendar__day--free"
                    :class="{ 'calendar__day--special': cell.special }"
                    :aria-label="`${cell.day} de dezembro, com horário livre`"
                  >
                    {{ cell.day }}
                  </RouterLink>
                  <span
                    v-else
                    class="calendar__day"
                    :class="{ 'calendar__day--past': cell.past, 'calendar__day--special': cell.special }"
                    :title="cell.special ?? undefined"
                  >
                    {{ cell.day }}
                  </span>
                </li>
              </template>
            </ol>
            <p v-if="natalFreeDays && !natalFreeDays.length" class="calendar__full">
              A agenda até a véspera está cheia — chame a clínica no WhatsApp para encaixes.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Destaque: o carro-chefe em campo rosé, foto grande com moldura
         dourada deslocada. -->
    <section v-if="featuredCategory" class="featured">
      <div class="container featured__grid" data-reveal>
        <figure class="featured__photo" data-depth>
          <img v-if="featuredCategory.imageUrl" :src="assetUrl(featuredCategory.imageUrl)" :alt="featuredCategory.name" loading="lazy" decoding="async" />
        </figure>
        <div class="featured__text">
          <h2 class="featured__title" data-split>{{ featuredCategory.name }}</h2>
          <p class="featured__description">{{ site.get('home.featuredText') }}</p>
          <p class="featured__meta">{{ featuredCategory.services.length }} procedimentos nesta especialidade</p>
          <RouterLink to="/agendar" class="button button--primary">{{ site.get('home.featuredCta') }}</RouterLink>
        </div>
      </div>
    </section>

    <!-- Sobre: campo escuro, retrato e a frase da clínica em serifada grande. -->
    <section class="about">
      <ChristmasLights v-if="natal" />
      <div class="container about__grid" data-reveal>
        <figure class="about__photo" data-depth>
          <img :src="assetUrl(site.get('home.aboutPhoto'))" alt="Noely Cerqueira no consultório" loading="lazy" decoding="async" />
        </figure>
        <div class="about__text">
          <h2 data-split>{{ site.get('home.aboutTitle') }}</h2>
          <blockquote class="about__statement">{{ site.get('home.aboutText') }}</blockquote>
          <p class="about__signature">Noely Cerqueira</p>
        </div>
      </div>
    </section>

    <section v-if="categories.length" class="specialties-section">
      <div class="container">
        <div class="section-head">
          <h2 data-split>Especialidades</h2>
          <p class="section-head__lead" data-reveal>{{ site.get('home.specialtiesLead') }}</p>
        </div>
        <div class="specialties">
          <RouterLink
            v-for="category in categories"
            :key="category.id"
            to="/servicos"
            class="specialty-card"
            :class="{ 'specialty-card--featured': category.featured, 'specialty-card--photo': category.imageUrl }"
          >
            <span v-if="category.imageUrl" class="specialty-card__media" aria-hidden="true">
              <span class="specialty-card__photo" :style="{ backgroundImage: `url(${assetUrl(category.imageUrl)})` }" />
            </span>
            <span v-if="category.imageUrl" class="specialty-card__scrim" aria-hidden="true" />
            <span class="specialty-card__body">
              <span class="specialty-card__name">{{ category.name }}</span>
              <span class="specialty-card__count">
                {{ category.services.length }} {{ category.services.length === 1 ? 'procedimento' : 'procedimentos' }}
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </span>
            </span>
          </RouterLink>
        </div>
      </div>
    </section>

    <section v-if="site.get('home.showResults') !== 'não'" class="results">
      <div class="container">
        <div class="section-head">
          <h2 data-split>{{ site.get('home.resultsTitle') }}</h2>
          <p class="section-head__lead" data-reveal>{{ site.get('home.resultsLead') }}</p>
        </div>
        <ul class="results__grid">
          <li v-for="item in results" :key="item.src" class="results__item" data-reveal>
            <div class="results__frame">
              <video v-if="item.video" :src="`${item.src}#t=${item.poster ?? 0.5}`" controls muted playsinline preload="metadata" :aria-label="item.label" />
              <img v-else :src="item.src" :alt="`${item.label}: ${item.note.toLowerCase()}`" loading="lazy" decoding="async" />
            </div>
            <p class="results__caption"><strong>{{ item.label }}</strong> {{ item.note }}</p>
          </li>
        </ul>
      </div>
    </section>

    <MarqueeRibbon :key="marqueeItems.join('|')" :items="marqueeItems" />

    <section v-if="site.get('home.showSteps') !== 'não'" class="steps">
      <div class="container">
        <div class="section-head section-head--action">
          <h2 data-split>Como funciona o agendamento</h2>
          <RouterLink to="/agendar" class="button button--primary">Agendar atendimento</RouterLink>
        </div>
        <ol class="steps__list" data-list-reveal>
          <li v-for="step in steps" :key="step.title" class="steps__item">
            <span class="steps__marker" aria-hidden="true" />
            <h3>{{ step.title }}</h3>
            <p>{{ step.text }}</p>
          </li>
        </ol>
      </div>
    </section>

    <section v-if="site.get('home.showValues') !== 'não'" class="values">
      <div class="container">
        <div class="section-head">
          <h2 data-split>Por que a Noely</h2>
        </div>
        <ul class="values__list" data-list-reveal>
          <li v-for="item in differentials" :key="item.title" class="values__item">
            <h3>{{ item.title }}</h3>
            <p>{{ item.text }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section v-if="igHref && site.get('home.showInstagram') !== 'não'" class="instagram">
      <div class="container">
        <!-- Sem data-reveal: o @ chega da API depois que as entradas foram
             preparadas — um card que nasce oculto ficaria oculto para sempre. -->
        <a :href="igHref" target="_blank" rel="noopener" class="instagram-card">
          <div v-if="igPreviewPhotos.length" class="instagram-card__grid" aria-hidden="true">
            <span v-for="(photo, i) in igPreviewPhotos" :key="i" class="instagram-card__cell" :style="{ backgroundImage: `url(${photo})` }" />
          </div>
          <div class="instagram-card__text">
            <h2 class="instagram-card__handle">{{ settings.data?.instagram }}</h2>
            <p>{{ site.get('home.instagramText') }}</p>
            <span class="button button--light">Seguir no Instagram</span>
          </div>
        </a>
      </div>
    </section>

    <section class="cta-final" :class="{ 'cta-final--night': natal }" data-reveal>
      <ChristmasLights v-if="natal" />
      <div class="container cta-final__inner">
        <div>
          <h2 data-split>{{ natal ? 'Boas festas, com a sua melhor versão' : site.get('home.ctaTitle') }}</h2>
          <p v-if="natal" class="cta-final__note">A equipe da Clínica Noely Cerqueira deseja a você um Natal lindo.</p>
        </div>
        <RouterLink to="/agendar" class="button" :class="natal ? 'button--gold' : 'button--light'">Agendar atendimento</RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* Escala de espaço da página: uma só, usada por todas as seções.
   --section-y: entre seções (72px no celular → 152px no desktop largo).
   --head-gap: do título da seção ao conteúdo. */
.home {
  --section-y: clamp(72px, 7vw + 40px, 152px);
  --head-gap: clamp(32px, 2vw + 24px, 56px);
}

h2 {
  font-size: var(--text-h2);
}

section {
  position: relative;
}

/* ========== Topo ========== */
.hero {
  /* Só horizontal: a neve acumulada (SnowDrift) passa 3px para baixo. */
  overflow-x: clip;
  padding-block: clamp(32px, 3vw + 16px, 64px) var(--section-y);
  background: var(--color-bg);
}

/* Noite de Natal: pinheiro com um brilho vinho no alto à direita (atrás da
   foto) — o único degradê, para dar profundidade de céu. */
.hero--night {
  background:
    radial-gradient(60% 70% at 78% 30%, rgba(111, 58, 65, 0.55) 0%, rgba(111, 58, 65, 0) 70%),
    var(--color-dusk-900);
  color: #fff;
  padding-bottom: calc(var(--section-y) + 40px);
}

.hero__grid {
  position: relative;
  z-index: 3;
  display: grid;
  gap: var(--space-8);
  align-items: center;
}

.hero__title {
  font-size: clamp(2.5rem, 3.4vw + 1.1rem, 4.9rem);
  font-weight: 350;
  font-variation-settings: 'SOFT' 80, 'opsz' 144;
  letter-spacing: -0.03em;
  line-height: 1.04;
  overflow-wrap: normal;
  hyphens: manual;
  margin-bottom: var(--space-5);
  perspective: 700px;
  /* Nasce oculto: splitHeroTitle mostra no instante do split (useHeroIntro). */
  opacity: 0;
}

.hero--night .hero__title {
  color: #fff;
}

@media (prefers-reduced-motion: reduce) {
  .hero__title {
    opacity: 1;
  }
}

.hero__lead {
  font-size: 1.4rem;
  line-height: 1.55;
  max-width: 34ch;
  margin-bottom: var(--space-6);
}

.hero--night .hero__lead {
  color: rgba(255, 255, 255, 0.86);
}

.hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

/* Fatos: número/nome em serifada, explicação embaixo; separados por espaço
   e, na noite, por um fio dourado à esquerda de cada um. */
.hero__facts {
  display: grid;
  grid-template-columns: repeat(3, auto);
  justify-content: start;
  /* Palavras inteiras ("especialidades", "Camaçari"): a coluna se ajusta. */
  overflow-wrap: normal;
  gap: var(--space-4) clamp(var(--space-4), 2.5vw, var(--space-7));
  margin: var(--space-7) 0 0;
}

.hero__facts dt {
  font-family: var(--font-serif);
  /* Encolhe com a coluna do hero (iPad em pé): palavra inteira, nunca quebrada. */
  font-size: clamp(1.5rem, 2.4vw + 0.4rem, 2.2rem);
  font-weight: 350;
  line-height: 1;
  color: var(--color-rose-900);
}

.hero__facts dd {
  margin: 6px 0 0;
  font-size: 1.05rem;
  color: var(--color-ink-muted);
}

.hero--night .hero__facts > div {
  padding-left: var(--space-4);
  border-left: 1px solid rgba(199, 157, 79, 0.45);
}

.hero--night .hero__facts dt {
  color: var(--color-gold-500);
}

.hero--night .hero__facts dd {
  color: rgba(255, 255, 255, 0.72);
}

/* Foto em arco: fundo rosé deslocado atrás, a foto, o fio dourado desenhado
   em volta (drawSVG em useHeroIntro) e o cartão flutuante. */
.hero__photo-wrap {
  position: relative;
  margin: 0 auto;
  width: min(100% - 48px, 440px);
  translate: calc(var(--px, 0) * 1px) calc(var(--py, 0) * 1px);
}

.hero__frame {
  position: relative;
}

/* Arco de fundo deslocado para a direita e para baixo da foto. */
.hero__arch-bg {
  position: absolute;
  inset: 32px -24px 0 32px;
  border-radius: 999px 999px 0 0;
  background: var(--color-rose-100);
}

/* Na noite o fio dourado já emoldura; o fundo deslocado aparecia como um
   retângulo escuro quando a foto sobe com a profundidade. */
.hero--night .hero__arch-bg {
  display: none;
}

.hero__photo {
  position: relative;
  aspect-ratio: 4 / 5;
  border-radius: 999px 999px 0 0;
  overflow: hidden;
  background: var(--color-surface-muted);
  clip-path: inset(100% 0% 0% 0%);
}

@media (prefers-reduced-motion: reduce) {
  .hero__photo {
    clip-path: none;
  }
}

.hero__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 18%;
  display: block;
  animation: hero-breathe 14s ease-in-out infinite alternate;
}

@keyframes hero-breathe {
  from { transform: scale(1); }
  to { transform: scale(1.06) translateY(-1.5%); }
}

@media (prefers-reduced-motion: reduce) {
  .hero__photo img {
    animation: none;
  }
}

/* O fio dourado acompanha o arco por fora, com 12px de folga. */
.hero__arch-line {
  position: absolute;
  inset: -12px -12px 0 -12px;
  width: calc(100% + 24px);
  height: calc(100% + 12px);
  overflow: visible;
  pointer-events: none;
}

.hero__arch-line path {
  fill: none;
  stroke: var(--color-gold-500);
  stroke-width: 1.4;
  vector-effect: non-scaling-stroke;
}

.hero__badge {
  position: absolute;
  z-index: 2;
  left: -24px;
  bottom: 72px;
  display: grid;
  gap: 2px;
  max-width: 240px;
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.96);
  color: var(--color-ink);
  box-shadow: var(--shadow-float);
}

.hero__badge-title {
  font-family: var(--font-serif);
  font-size: 1.3rem;
  line-height: 1.2;
  color: var(--color-rose-900);
}

.hero__badge-text {
  font-size: max(0.95rem, 13px);
  color: var(--color-ink-muted);
}

.hero__caption {
  margin: var(--space-3) 0 0;
  font-size: 1.05rem;
  color: var(--color-ink-muted);
  text-align: right;
}

.hero--night .hero__caption {
  color: rgba(255, 255, 255, 0.62);
}

/* ========== Natal: contagem e calendário ========== */
.natal {
  padding-block: var(--section-y);
  background: var(--color-bg);
}

.natal__grid {
  display: grid;
  gap: var(--space-8);
  align-items: center;
}

.natal__title {
  margin-bottom: var(--space-4);
}

.natal__lead {
  max-width: 40ch;
  font-size: 1.3rem;
  line-height: 1.55;
  margin-bottom: var(--space-6);
}

/* Contagem: três blocos vinho com números em serifada dourada. */
.natal__countdown {
  display: flex;
  gap: var(--space-3);
}

.natal__unit {
  display: grid;
  justify-items: center;
  min-width: 92px;
  padding: var(--space-4) var(--space-3) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-dusk-900);
  color: #fff;
}

.natal__unit strong {
  font-family: var(--font-serif);
  font-size: clamp(2.4rem, 2vw + 1.6rem, 3.4rem);
  font-weight: 350;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--color-gold-500);
}

.natal__unit span {
  margin-top: 6px;
  font-size: max(0.9rem, 13px);
  color: rgba(255, 255, 255, 0.78);
}

.natal__count-note {
  margin: var(--space-3) 0 var(--space-6);
  color: var(--color-ink-muted);
  font-size: 1.05rem;
}

/* Calendário num cartão branco, com a foto da máscara de ouro atrás,
   saindo pelo canto (profundidade). */
.natal__calendar-wrap {
  position: relative;
}

.natal__photo {
  position: absolute;
  top: -24px;
  right: 0;
  width: 46%;
  aspect-ratio: 3 / 4;
  margin: 0;
  overflow: hidden;
  border-radius: var(--radius-md);
}

.natal__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.calendar {
  position: relative;
  width: min(100%, 440px);
  margin-top: 96px;
  padding: var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-float);
}

.calendar__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.calendar__head h3 {
  font-family: var(--font-serif);
  font-size: 1.8rem;
  font-weight: 400;
  color: var(--color-rose-900);
}

.calendar__legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: max(0.9rem, 13px);
  color: var(--color-ink-muted);
}

.calendar__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-gold-500);
}

.calendar__grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.calendar__weekday {
  text-align: center;
  font-size: max(0.85rem, 13px);
  font-weight: 700;
  color: var(--color-ink-soft);
  padding-bottom: var(--space-2);
}

.calendar__day {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 50%;
  font-size: max(1rem, 13px);
  font-variant-numeric: tabular-nums;
  color: var(--color-ink);
  text-decoration: none;
}

.calendar__day--past {
  color: var(--color-ink-soft);
  opacity: 0.55;
}

.calendar__day--free {
  background: var(--color-gold-100);
  color: var(--color-dusk-900);
  font-weight: 700;
  transition: background var(--duration-base) var(--ease-premium), color var(--duration-base) var(--ease-premium), scale var(--duration-fast) var(--ease-standard);
}

.calendar__day--free:hover,
.calendar__day--free:focus-visible {
  background: var(--color-gold-500);
  scale: 1.08;
}

/* Véspera e Natal: anel vinho. */
.calendar__day--special {
  box-shadow: inset 0 0 0 1.5px var(--color-rose-700);
}

.calendar__full {
  margin: var(--space-4) 0 0;
  font-size: 1.05rem;
  color: var(--color-ink-muted);
}

/* ========== Destaque ========== */
.featured {
  padding-block: var(--section-y);
  background: var(--color-rose-100);
  overflow: hidden;
}

.featured__grid {
  display: grid;
  gap: var(--space-8);
  align-items: center;
}

/* Moldura dourada deslocada atrás da foto. */
.featured__photo {
  position: relative;
  margin: 0 var(--space-5) var(--space-5) 0;
  aspect-ratio: 4 / 5;
}

.featured__photo::before {
  content: '';
  position: absolute;
  inset: var(--space-5) calc(var(--space-5) * -1) calc(var(--space-5) * -1) var(--space-5);
  border: 1.5px solid var(--color-gold-500);
  border-radius: var(--radius-md);
}

.featured__photo img {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  border-radius: var(--radius-md);
}

.featured__photo {
  overflow: visible;
}

.featured__photo img {
  clip-path: inset(0 round var(--radius-md));
}

.featured__title {
  margin-bottom: var(--space-5);
}

.featured__description {
  font-size: 1.35rem;
  line-height: 1.55;
  max-width: 38ch;
  margin-bottom: var(--space-4);
}

.featured__meta {
  font-size: 1.05rem;
  color: var(--color-rose-700);
  font-weight: 600;
  margin-bottom: var(--space-6);
}

/* ========== Sobre ========== */
.about {
  padding-block: var(--section-y);
  background: var(--color-dusk-900);
  color: #fff;
  overflow: hidden;
}

.about__grid {
  position: relative;
  z-index: 1;
  display: grid;
  gap: var(--space-7);
  align-items: center;
}

.about h2 {
  color: #fff;
  margin-bottom: var(--space-5);
}

.about__photo {
  margin: 0;
  aspect-ratio: 4 / 5;
  max-width: 440px;
  overflow: hidden;
  border-radius: 999px 999px var(--radius-md) var(--radius-md);
  background: var(--color-dusk-800);
}

.about__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 30%;
  display: block;
}

.about__statement {
  position: relative;
  margin: 0;
  max-width: 30ch;
  font-family: var(--font-serif);
  font-size: clamp(1.5rem, 1.1vw + 1.1rem, 2.3rem);
  font-weight: 300;
  font-variation-settings: 'SOFT' 100;
  line-height: 1.35;
  color: rgba(255, 255, 255, 0.92);
  text-wrap: pretty;
}

/* Aspas de abertura grandes em dourado. */
.about__statement::before {
  content: '“';
  display: block;
  height: 0.55em;
  font-size: 3.2em;
  line-height: 1;
  color: var(--color-gold-500);
}

.about__signature {
  margin-top: var(--space-5);
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 1.4rem;
  color: var(--color-gold-500);
}

/* ========== Cabeçalho de seção (comum) ========== */
.section-head {
  display: grid;
  gap: var(--space-4);
  margin-bottom: var(--head-gap);
}

.section-head h2 {
  margin: 0;
}

.section-head__lead {
  font-size: 1.3rem;
  max-width: 40ch;
}

/* ========== Especialidades ========== */
.specialties-section {
  padding-block: var(--section-y);
  background: var(--color-surface-muted);
}

.specialties {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-flow: dense;
  gap: var(--space-3);
}

.specialty-card {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  min-height: 180px;
  padding: var(--space-5);
  border-radius: var(--radius-md);
  /* Categoria sem foto: campo rosé (no branco parecia foto que não carregou). */
  background: var(--color-rose-100);
  color: var(--color-rose-900);
  overflow: hidden;
  text-decoration: none;
}

.specialty-card--photo {
  aspect-ratio: 4 / 5;
  color: #fff;
  background: var(--color-dusk-800);
}

.specialty-card__media {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.specialty-card__photo {
  position: absolute;
  inset: -12% 0;
  background-size: cover;
  background-position: center;
  transition: scale 0.9s var(--ease-premium);
}

.specialty-card:hover .specialty-card__photo,
.specialty-card:focus-visible .specialty-card__photo {
  scale: 1.07;
}

/* Escurecimento neutro só embaixo, onde está o texto. */
.specialty-card__scrim {
  position: absolute;
  inset: 35% 0 0;
  background: linear-gradient(180deg, rgba(20, 12, 10, 0), rgba(20, 12, 10, 0.78));
  pointer-events: none;
}

.specialty-card__body {
  position: relative;
  display: grid;
  gap: 6px;
}

.specialty-card__name {
  font-family: var(--font-serif);
  font-size: 1.45rem;
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.01em;
  hyphens: auto;
}

/* Quantos procedimentos + seta que avança no hover. */
.specialty-card__count {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: max(0.95rem, 13px);
  font-weight: 600;
  opacity: 0.85;
}

.specialty-card__count svg {
  transition: translate var(--duration-base) var(--ease-premium);
}

.specialty-card:hover .specialty-card__count svg {
  translate: 4px 0;
}

.specialty-card--photo .specialty-card__count {
  color: var(--color-gold-100);
}

.specialty-card--featured {
  grid-column: 1 / -1;
}

.specialty-card--featured.specialty-card--photo {
  aspect-ratio: 16 / 11;
  width: 100%;
  min-width: 0;
}

.specialty-card--featured .specialty-card__name {
  font-size: clamp(1.8rem, 2.2vw + 1rem, 2.8rem);
}

@media (max-width: 767px) {
  .specialty-card:last-child:nth-child(even):not(.specialty-card--featured) {
    grid-column: 1 / -1;
    aspect-ratio: 16 / 9;
  }
}

/* ========== Resultados ========== */
.results {
  padding-block: var(--section-y);
  background: var(--color-bg);
}

.results__grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-6) var(--space-4);
}

/* Moldura: passe-partout branco com fio dourado, como foto emoldurada. */
.results__frame {
  padding: 8px;
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px rgba(199, 157, 79, 0.35);
}

.results__frame img,
.results__frame video {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: cover;
  border-radius: calc(var(--radius-md) - 6px);
  background: var(--color-rose-100);
}

.results__caption {
  margin: var(--space-3) 0 0;
  font-size: max(1rem, 13px);
  color: var(--color-ink-muted);
}

.results__caption strong {
  display: block;
  color: var(--color-ink);
}

/* ========== Como funciona: linha do tempo ========== */
.steps {
  padding-block: var(--section-y);
  background: var(--color-bg);
}

.section-head--action {
  justify-items: start;
}

.steps__list {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-7);
}

/* Fio dourado que liga os passos (vertical no celular). */
.steps__list::before {
  content: '';
  position: absolute;
  left: 7px;
  top: 8px;
  bottom: 8px;
  width: 1px;
  background: linear-gradient(180deg, var(--color-gold-500), rgba(199, 157, 79, 0.15));
}

.steps__item {
  position: relative;
  padding-left: var(--space-7);
}

.steps__marker {
  position: absolute;
  left: 0;
  top: 6px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--color-bg);
  box-shadow: inset 0 0 0 2px var(--color-gold-500);
}

.steps__item h3,
.values__item h3 {
  font-family: var(--font-serif);
  font-size: 1.9rem;
  font-weight: 400;
  letter-spacing: -0.01em;
  line-height: 1.15;
  margin-bottom: var(--space-2);
}

.steps__item p,
.values__item p {
  font-size: 1.2rem;
  line-height: 1.55;
  max-width: 40ch;
}

/* ========== Diferenciais ========== */
.values {
  padding-block: var(--section-y);
  background: var(--color-surface);
}

.values__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-6);
}

.values__item {
  padding: var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--color-bg);
}

.values__item h3 {
  color: var(--color-rose-900);
}

/* ========== Instagram ========== */
.instagram {
  padding-block: 0 var(--section-y);
  background: var(--color-surface);
}

.instagram-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-6);
  align-items: center;
  padding: var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--color-rose-900);
  color: #fff;
  text-decoration: none;
}

.instagram-card__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  border-radius: var(--radius-md);
  overflow: hidden;
}

.instagram-card__cell {
  aspect-ratio: 1;
  background-size: cover;
  background-position: center;
  transition: scale var(--duration-slow) var(--ease-premium);
}

.instagram-card:hover .instagram-card__cell {
  scale: 1.05;
}

.instagram-card__handle {
  color: #fff;
  margin-bottom: var(--space-3);
}

.instagram-card__text p {
  font-size: 1.2rem;
  color: rgba(255, 255, 255, 0.86);
  margin-bottom: var(--space-5);
  max-width: 36ch;
}

/* ========== Fechamento ========== */
.cta-final {
  padding-block: var(--section-y);
  background: var(--color-rose-900);
  color: #fff;
  overflow: hidden;
}

.cta-final--night {
  background: var(--color-dusk-900);
}

.cta-final__inner {
  position: relative;
  z-index: 1;
  display: grid;
  gap: var(--space-6);
  justify-items: start;
}

.cta-final h2 {
  color: #fff;
  font-size: var(--text-h1);
  max-width: 16ch;
}

.cta-final__note {
  margin-top: var(--space-4);
  font-size: 1.25rem;
  color: var(--color-gold-100);
}

/* ========== Celular ========== */
@media (max-width: 520px) {
  .hero__title {
    font-size: min(10.6vw, 3rem);
  }

  .hero__facts {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .hero--night .hero__facts > div {
    padding-left: var(--space-3);
  }

  .hero__facts dt {
    font-size: 1.5rem;
  }

  .hero__facts dd {
    font-size: max(0.9rem, 13px);
  }

  .hero__badge {
    bottom: 64px;
    max-width: 200px;
    padding: var(--space-3) var(--space-4);
  }

  .natal__unit {
    min-width: 0;
    flex: 1;
  }

  .calendar {
    padding: var(--space-5) var(--space-4);
  }
}

@media (max-width: 380px) {
  .hero__facts dt {
    font-size: 1.2rem;
  }
}

/* ========== Tablet e acima ========== */
@media (min-width: 700px) {
  .steps__list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-6);
  }

  /* Fio horizontal no tablet/desktop, passando pelos marcadores. */
  .steps__list::before {
    left: 8px;
    right: 8px;
    top: 7px;
    bottom: auto;
    width: auto;
    height: 1px;
    background: linear-gradient(90deg, var(--color-gold-500), rgba(199, 157, 79, 0.15));
  }

  .steps__item {
    padding: var(--space-7) 0 0;
  }

  .steps__marker {
    top: 0;
  }

  .values__list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .results__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* ========== Tablet (iPad em pé) e desktop ========== */
@media (min-width: 768px) {
  .hero__grid {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    gap: var(--space-9);
  }

  .hero__photo-wrap {
    margin: 0 0 0 auto;
  }

  .natal__grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-9);
  }

  .featured__grid {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: var(--space-9);
  }

  .about__grid {
    grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
    gap: var(--space-9);
  }

  .section-head {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: end;
  }

  .section-head--action {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .specialties {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .specialty-card--featured {
    grid-column: span 1;
    grid-row: span 2;
  }

  .specialty-card--featured.specialty-card--photo {
    aspect-ratio: auto;
  }

  .specialty-card--photo {
    aspect-ratio: 5 / 4;
  }

  .results__grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }

  .instagram-card {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: var(--space-8);
    padding: var(--space-7);
  }

  .cta-final__inner {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
  }
}
</style>
