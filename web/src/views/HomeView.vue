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
import { christmasEnabled, daysUntilChristmasEve } from '@/utils/season';
import { fetchFreeDaysUntilEve } from '@/services/availability.service';

useHeroIntro('.hero');

const settings = useSettingsStore();
settings.load();

const categories = ref<ServiceCategory[]>([]);
const motion = useGsapContext();
// Listeners de hover (tilt/magnético) não são tweens — o gsap.context não
// os conhece, então saem por aqui.
let cleanupHovers: Array<() => void> = [];
onUnmounted(() => cleanupHovers.forEach((fn) => fn()));

// "Como funciona" e "Diferenciais" entram como listas: cada item sobe em
// sequência quando a lista chega à tela — o título primeiro, depois o
// texto (a ordem de leitura), nunca o bloco inteiro de uma vez.
function animateLists() {
  if (prefersReducedMotion()) return;
  gsap.utils.toArray<HTMLElement>('[data-list-reveal]').forEach((list) => {
    const items = list.querySelectorAll(':scope > li');
    gsap.from(items, {
      y: 32,
      opacity: 0,
      duration: 1,
      stagger: 0.09,
      ease: 'premium-out',
      scrollTrigger: { trigger: list, start: 'top 82%', once: true },
    });
  });
}

// Profundidade nas fotos: a imagem anda um pouco mais devagar que a janela
// que a contém enquanto a página rola (scrub preso ao scroll).
function applyPhotoParallax() {
  if (prefersReducedMotion()) return;

  // O zoom de hover da foto usa a propriedade CSS `scale` (não `transform`)
  // justamente para conviver com este `transform` inline do GSAP.
  gsap.utils.toArray<HTMLElement>('.specialty-card__media').forEach((media) => {
    const photo = media.firstElementChild;
    if (!photo) return;
    gsap.fromTo(
      photo,
      { y: '-8%' },
      { y: '8%', ease: 'none', scrollTrigger: { trigger: media, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });

  const featuredImg = document.querySelector('.featured__photo img');
  if (featuredImg) {
    gsap.fromTo(
      featuredImg,
      { scale: 1.16, yPercent: -5 },
      {
        scale: 1.02,
        yPercent: 5,
        ease: 'none',
        scrollTrigger: { trigger: '.featured', start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  }
}

onMounted(async () => {
  try {
    const { categories: data } = await fetchCategories();
    categories.value = data.length ? data : FALLBACK_CATEGORIES;
  } catch {
    categories.value = FALLBACK_CATEGORIES;
  }
  loadNatalDays();

  // Tudo abaixo depende de conteúdo alimentado pela API (cards de
  // especialidade, o bloco de destaque): só existe no DOM depois que os
  // v-if liberam, então roda depois de um nextTick.
  await nextTick();
  motion.run(() => {
    applyScrollReveal('.home');
    applyPhotoReveal('.specialties', '.specialty-card--photo');
    applySplitHeadingReveal('[data-split]');
    animateLists();
    applyPhotoParallax();
  });
  // Só nos cartões de Especialidades (o resto do site não tem efeito de mouse).
  cleanupHovers = [applyTiltHover('.specialties', '.specialty-card', 4)];
  refreshScroll();
});

// --- Natal: faixa verde-pinheiro com os dias que ainda têm horário livre até
// a véspera (agenda real, /availability/days). O dourado é o da limpeza de
// pele com máscara de ouro, um procedimento da própria clínica.
const site = useSiteContentStore();
const daysToEve = daysUntilChristmasEve();
const showNatal = computed(() => christmasEnabled(site.get('season.natal')) && daysToEve > 0);
const natalPhoto = computed(
  () => assetUrl(categories.value.find((c) => c.slug === 'limpeza-de-pele')?.imageUrl ?? '/services/limpeza-de-pele.jpg'),
);
const natalFreeDays = ref<string[] | null>(null);
// "Ter 1", "Qua 2"… (todos de dezembro, então o mês fica implícito).
const weekdayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const natalDayLabels = computed(() =>
  (natalFreeDays.value ?? []).slice(0, 8).map((iso) => {
    const date = new Date(`${iso}T12:00:00`);
    const weekday = weekdayFormat.format(date).replace('.', '');
    return `${weekday[0].toUpperCase()}${weekday.slice(1)} ${date.getDate()}`;
  }),
);

async function loadNatalDays() {
  // Serviço de referência: o primeiro do destaque (o mais procurado).
  const serviceId = categories.value.find((c) => c.featured)?.services?.[0]?.id ?? categories.value[0]?.services?.[0]?.id;
  if (!showNatal.value || !serviceId) return;
  try {
    natalFreeDays.value = await fetchFreeDaysUntilEve(serviceId);
  } catch {
    natalFreeDays.value = null; // sem a agenda, a faixa mostra só o botão
  }
}

// Harmonização é o carro-chefe confirmado pela própria clínica — ganha uma
// seção de destaque só dela, logo depois do hero.
const featuredCategory = computed(() => categories.value.find((c) => c.featured) ?? null);

const igHref = computed(() => (settings.data?.instagram ? instagramLink(settings.data.instagram) : null));

// Mesmas fotos reais das categorias, reaproveitadas na prévia do Instagram
// em vez de fabricar conteúdo.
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

// Ordem real (é um passo a passo), então lista ordenada de verdade — mas a
// ordem é dita pela posição e pelas palavras, não por "01 / 02 / 03".
const steps = computed(() =>
  [1, 2, 3].map((n) => ({ title: site.get(`home.step${n}Title`), text: site.get(`home.step${n}Text`) })),
);
</script>

<template>
  <div class="home">
    <!-- Hero: o título diz o que é; a frase logo abaixo diz quem, onde e
         como. A foto da Noely ocupa a metade direita da primeira tela. -->
    <section class="hero">
      <div class="container hero__grid">
        <div class="hero__text">
          <h1 class="hero__title">{{ site.get('home.heroTitle') }}</h1>
          <p class="hero__lead" data-hero-fade>{{ site.get('home.heroLead') }}</p>
          <div class="hero__actions" data-hero-fade>
            <RouterLink to="/agendar" class="button button--primary">{{ site.get('home.primaryCta') }}</RouterLink>
            <RouterLink to="/servicos" class="button button--ghost">{{ site.get('home.secondaryCta') }}</RouterLink>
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
          <div class="hero__photo" data-parallax>
            <img :src="assetUrl(site.get('home.heroPhoto'))" :alt="site.get('home.heroCaption')" />
          </div>
          <figcaption class="hero__caption">{{ site.get('home.heroCaption') }}</figcaption>
        </figure>
      </div>
    </section>

    <!-- Natal (1/12 a 6/1): campo verde-pinheiro; a contagem e os dias livres
         vêm da agenda real. Sem a agenda, fica o título, o texto e o botão. -->
    <section v-if="showNatal" class="natal">
      <div class="container natal__grid" data-reveal>
        <div class="natal__text">
          <h2 class="natal__title" data-split>{{ site.get('home.natalTitle') }}</h2>
          <p class="natal__lead">{{ site.get('home.natalText') }}</p>
          <p class="natal__count">
            <strong>{{ daysToEve }}</strong>
            <span>{{ daysToEve === 1 ? 'dia' : 'dias' }} até a véspera de Natal</span>
          </p>
          <div v-if="natalFreeDays" class="natal__days">
            <h3 class="natal__days-title">
              {{ natalFreeDays.length ? 'Dias com horário livre' : 'A agenda até o Natal está cheia' }}
            </h3>
            <ul v-if="natalDayLabels.length" class="natal__day-list">
              <li v-for="label in natalDayLabels" :key="label">
                <RouterLink to="/agendar" class="natal__day">{{ label }}</RouterLink>
              </li>
            </ul>
          </div>
          <RouterLink to="/agendar" class="button button--gold">Escolher meu horário</RouterLink>
        </div>
        <figure class="natal__photo">
          <img :src="natalPhoto" alt="Limpeza de pele com máscara de ouro na clínica" loading="lazy" decoding="async" />
        </figure>
      </div>
    </section>

    <!-- Destaque: o carro-chefe em campo rosé, foto grande à esquerda. -->
    <section v-if="featuredCategory" class="featured">
      <div class="container featured__grid" data-reveal>
        <div class="featured__photo">
          <img v-if="featuredCategory.imageUrl" :src="assetUrl(featuredCategory.imageUrl)" :alt="featuredCategory.name" loading="lazy" decoding="async" />
        </div>
        <div class="featured__text">
          <h2 class="featured__title" data-split>{{ featuredCategory.name }}</h2>
          <p class="featured__description">{{ site.get('home.featuredText') }}</p>
          <RouterLink to="/agendar" class="button button--primary">{{ site.get('home.featuredCta') }}</RouterLink>
        </div>
      </div>
    </section>

    <!-- Sobre: campo escuro, título à esquerda, a frase da clínica em tipo
         grande à direita. -->
    <section class="about">
      <div class="container about__grid" data-reveal>
        <figure class="about__photo">
          <img :src="assetUrl(site.get('home.aboutPhoto'))" alt="Noely Cerqueira no consultório" loading="lazy" decoding="async" />
        </figure>
        <div class="about__text">
          <h2 data-split>{{ site.get('home.aboutTitle') }}</h2>
          <p class="about__statement">{{ site.get('home.aboutText') }}</p>
        </div>
      </div>
    </section>

    <section v-if="categories.length" class="specialties-section">
      <div class="container">
        <div class="specialties__heading">
          <h2 data-split>Especialidades</h2>
          <p class="specialties__lead" data-reveal>{{ site.get('home.specialtiesLead') }}</p>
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
            <span class="specialty-card__name">{{ category.name }}</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <section v-if="site.get('home.showResults') !== 'não'" class="results">
      <div class="container">
        <div class="specialties__heading">
          <h2 data-split>{{ site.get('home.resultsTitle') }}</h2>
          <p class="specialties__lead" data-reveal>{{ site.get('home.resultsLead') }}</p>
        </div>
        <ul class="results__grid">
          <li v-for="item in results" :key="item.src" class="results__item">
            <video v-if="item.video" :src="`${item.src}#t=${item.poster ?? 0.5}`" controls muted playsinline preload="metadata" :aria-label="item.label" />
            <img v-else :src="item.src" :alt="`${item.label}: ${item.note.toLowerCase()}`" loading="lazy" decoding="async" />
            <p class="results__caption"><strong>{{ item.label }}</strong> {{ item.note }}</p>
          </li>
        </ul>
      </div>
    </section>

    <MarqueeRibbon :key="marqueeItems.join('|')" :items="marqueeItems" />

    <section v-if="site.get('home.showSteps') !== 'não'" class="steps">
      <div class="container steps__grid">
        <div class="steps__heading">
          <h2 data-split>Como funciona o agendamento</h2>
          <RouterLink to="/agendar" class="button button--primary steps__cta">Agendar atendimento</RouterLink>
        </div>
        <ol class="steps__list" data-list-reveal>
          <li v-for="step in steps" :key="step.title">
            <h3>{{ step.title }}</h3>
            <p>{{ step.text }}</p>
          </li>
        </ol>
      </div>
    </section>

    <section v-if="site.get('home.showValues') !== 'não'" class="values">
      <div class="container values__grid">
        <h2 data-split>Por que a Noely</h2>
        <ul class="values__list" data-list-reveal>
          <li v-for="item in differentials" :key="item.title">
            <h3>{{ item.title }}</h3>
            <p>{{ item.text }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section v-if="igHref && site.get('home.showInstagram') !== 'não'" class="instagram">
      <div class="container">
        <!-- Sem data-reveal: as configurações (o @ do Instagram) chegam da API
             depois que as entradas da página já foram preparadas — um card
             que nasce oculto ficaria oculto para sempre. -->
        <a :href="igHref" target="_blank" rel="noopener" class="instagram-card">
          <div v-if="igPreviewPhotos.length" class="instagram-card__grid" aria-hidden="true">
            <span
              v-for="(photo, i) in igPreviewPhotos"
              :key="i"
              class="instagram-card__cell"
              :style="{ backgroundImage: `url(${photo})` }"
            />
          </div>
          <div class="instagram-card__text">
            <h2 class="instagram-card__handle">{{ settings.data?.instagram }}</h2>
            <p>{{ site.get('home.instagramText') }}</p>
            <span class="button button--light instagram-card__cta">Seguir no Instagram</span>
          </div>
        </a>
      </div>
    </section>

    <section class="cta-final" data-reveal>
      <div class="container cta-final__inner">
        <h2 data-split>{{ site.get('home.ctaTitle') }}</h2>
        <RouterLink to="/agendar" class="button button--light">Agendar atendimento</RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* Campos de cor chapados, um por seção, sem degradê entre eles — creme
   (--color-bg), rosé claro, marrom escuro, rosé escuro. A troca de campo é
   o que separa as seções; nenhuma linha, sombra ou brilho faz isso. */

/* --- Hero --- */
.hero {
  position: relative;
  overflow: hidden;
  padding-block: var(--space-7) var(--space-9);
  background: var(--color-bg);
}

.hero__grid {
  display: grid;
  gap: var(--space-7);
  align-items: center;
}

.hero__title {
  /* Cabe "Micropigmentação" inteira numa linha em qualquer largura (antes
     quebrava no meio da palavra no computador). */
  font-size: clamp(2.5rem, 3.4vw + 1.1rem, 4.7rem);
  font-weight: 350;
  font-variation-settings: 'SOFT' 80, 'opsz' 144;
  letter-spacing: -0.03em;
  /* splitHeroTitle (useSplitReveal.ts) usa mask:'lines' — o line-height
     precisa deixar caber o acento do "É" e o pé do "ç"/"g". */
  line-height: 1.04;
  overflow-wrap: normal;
  hyphens: manual;
  margin-bottom: var(--space-5);
  perspective: 700px;
  /* Nasce oculto: splitHeroTitle volta a mostrar no instante do split,
     depois da cortina de abertura (ver useHeroIntro). */
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .hero__title {
    opacity: 1;
  }
}

.hero__lead {
  color: var(--color-ink);
  font-size: 1.4rem;
  line-height: 1.5;
  max-width: 34ch;
  margin-bottom: var(--space-6);
}

.hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

/* Fatos: o número/nome em serifada grande, a explicação logo abaixo —
   separados por espaço, sem fio entre eles. */
.hero__facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, auto));
  justify-content: start;
  gap: var(--space-4) var(--space-7);
  margin: var(--space-7) 0 0;
}

.hero__facts dt {
  font-family: var(--font-serif);
  font-size: 2.2rem;
  font-weight: 350;
  line-height: 1;
  color: var(--color-rose-900);
}

.hero__facts dd {
  margin: 6px 0 0;
  font-size: 1.05rem;
  color: var(--color-ink-muted);
}

.hero__photo-wrap {
  position: relative;
  margin: 0;
  justify-self: stretch;
}

/* Deslocamento de profundidade com o cursor (useHeroIntro.ts escreve
   --px/--py via gsap.quickTo) — na propriedade `translate`, que se soma ao
   transform da saída de scroll sem anulá-lo. */
.hero__photo-wrap {
  translate: calc(var(--px, 0) * 1px) calc(var(--py, 0) * 1px);
}

/* A foto em arco ocupa a metade direita da primeira tela: é a pessoa
   por trás da clínica, o maior argumento da página. */
.hero__photo {
  width: 100%;
  max-width: 560px;
  margin-inline: auto;
  aspect-ratio: 4 / 5;
  border-radius: 999px 999px 0 0;
  overflow: hidden;
  background: var(--color-surface-muted);
  /* Mesmo estado inicial da timeline do hero (clip-path) — sem isso a foto
     aparecia pronta por um instante antes de se revelar. */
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
  object-position: 50% 20%;
  display: block;
  /* Respiração lenta da foto: o topo tem vida mesmo com a página parada. */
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

.hero__caption {
  max-width: 560px;
  margin: var(--space-3) auto 0;
  font-size: 1.1rem;
  color: var(--color-ink-muted);
}

/* --- Natal: campo verde-pinheiro, ouro da máscara de ouro --- */
.natal {
  position: relative;
  padding-block: var(--space-9);
  background: var(--color-dusk-900);
  color: #fff;
}

.natal__grid {
  display: grid;
  gap: var(--space-7);
  align-items: center;
}

.natal__title {
  color: #fff;
  margin-bottom: var(--space-4);
}

.natal__lead {
  max-width: 38ch;
  font-size: 1.3rem;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: var(--space-6);
}

/* A contagem é o número grande da faixa: serifada no dourado. */
.natal__count {
  display: flex;
  align-items: baseline;
  gap: var(--space-3);
  margin: 0 0 var(--space-6);
}

.natal__count strong {
  font-family: var(--font-serif);
  font-size: clamp(4rem, 6vw + 1rem, 7rem);
  font-weight: 350;
  line-height: 0.9;
  letter-spacing: -0.03em;
  color: var(--color-gold-500);
}

.natal__count span {
  max-width: 14ch;
  font-size: 1.2rem;
  line-height: 1.35;
  color: var(--color-gold-100);
}

.natal__days {
  margin-bottom: var(--space-6);
}

.natal__days-title {
  font-family: var(--font-body);
  font-size: 1.05rem;
  font-weight: 700;
  color: #fff;
  margin-bottom: var(--space-3);
}

.natal__day-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.natal__day {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch-target-min);
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
  background: var(--color-dusk-700);
  color: var(--color-gold-100);
  font-size: 1.1rem;
  font-weight: 600;
  text-decoration: none;
  transition: background var(--duration-base) var(--ease-premium), color var(--duration-base) var(--ease-premium);
}

.natal__day:hover,
.natal__day:focus-visible {
  background: var(--color-gold-500);
  color: var(--color-dusk-900);
}

.natal__photo {
  margin: 0;
  aspect-ratio: 4 / 5;
  overflow: hidden;
  background: var(--color-dusk-800);
}

.natal__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 40%;
  display: block;
}

/* --- Seções: ritmo comum --- */
.featured,
.about,
.specialties-section,
.steps,
.values,
.instagram,
.cta-final {
  position: relative;
  padding-block: var(--space-9);
}

h2 {
  font-size: var(--text-h2);
}

/* --- Destaque --- */
.featured {
  background: var(--color-rose-100);
  overflow: hidden;
}

.featured__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-7);
  align-items: center;
}

.featured__photo {
  aspect-ratio: 4 / 5;
  overflow: hidden;
  background: var(--color-rose-300);
}

.featured__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.featured__title {
  margin-bottom: var(--space-5);
}

.featured__description {
  font-size: 1.35rem;
  line-height: 1.55;
  color: var(--color-ink);
  max-width: 38ch;
  margin-bottom: var(--space-6);
}

/* --- Sobre --- */
.about {
  background: var(--color-dusk-900);
}

.about__grid {
  display: grid;
  gap: var(--space-5);
}

.about h2 {
  color: #fff;
}

.about__photo {
  margin: 0;
  aspect-ratio: 4 / 5;
  max-width: 420px;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-dusk-800);
}

.about__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 30%;
  display: block;
}

.about__text {
  display: grid;
  gap: var(--space-5);
  align-content: center;
}

/* --- Resultados --- */
.results {
  position: relative;
  padding-block: var(--space-9);
}

.results__grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4) var(--space-3);
}

@media (min-width: 900px) {
  .results__grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}

.results__item {
  margin: 0;
}

.results__item img,
.results__item video {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: cover;
  border-radius: var(--radius-md);
  background: var(--color-rose-100);
}

.results__caption {
  margin: var(--space-2) 0 0;
  font-size: max(1rem, 13px);
  color: var(--color-ink-muted);
}

.results__caption strong {
  display: block;
  color: var(--color-ink);
}

.about__statement {
  color: rgba(255, 255, 255, 0.88);
  max-width: 44ch;
  font-family: var(--font-serif);
  font-size: clamp(1.35rem, 0.9vw + 1rem, 2.1rem);
  font-weight: 300;
  font-variation-settings: 'SOFT' 100;
  line-height: 1.35;
  text-wrap: pretty;
}

/* --- Especialidades --- */
.specialties-section {
  background: var(--color-surface-muted);
}

.specialties__heading {
  display: grid;
  gap: var(--space-4);
  margin-bottom: var(--space-7);
}

.specialties__heading h2 {
  margin: 0;
}

.specialties__lead {
  color: var(--color-ink);
  font-size: 1.3rem;
  max-width: 40ch;
}

/* Mosaico: o destaque ocupa a coluna da esquerda em duas linhas de altura
   (no celular, a largura toda); grid-auto-flow:dense tampa qualquer vão se
   o número de categorias mudar no painel. */
.specialties {
  display: grid;
  /* minmax(0, …) em todas as grades da página: coluna "1fr" cresce até o
     conteúdo e, com a fonte grande do celular, passava da tela. */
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
  padding: var(--space-4);
  /* Categoria sem foto: campo rosé (no branco parecia foto que não carregou). */
  background: var(--color-rose-100);
  color: var(--color-rose-900);
  overflow: hidden;
}

.specialty-card--photo {
  aspect-ratio: 4 / 5;
  color: #fff;
  background: var(--color-dusk-800);
}

/* Janela da foto: a imagem é mais alta que o card — a sobra é o curso do
   parallax de scroll (applyPhotoParallax). */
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
  /* `scale`, não `transform: scale()`: o parallax (GSAP) é dono do
     transform deste elemento, e as duas propriedades se compõem. */
  transition: scale 0.9s var(--ease-premium);
}

.specialty-card:hover .specialty-card__photo,
.specialty-card:focus-visible .specialty-card__photo {
  scale: 1.06;
}

/* Escurecimento neutro só na faixa de baixo, onde está o nome — a única
   forma de degradê permitida: legibilidade de texto sobre foto. */
.specialty-card__scrim {
  position: absolute;
  inset: 40% 0 0;
  background: linear-gradient(180deg, rgba(20, 12, 10, 0), rgba(20, 12, 10, 0.72));
  pointer-events: none;
}

.specialty-card__name {
  position: relative;
  font-family: var(--font-serif);
  font-size: 1.45rem;
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.01em;
  /* Card estreito no celular: "Micropigmentação" quebrava no meio sem hífen. */
  hyphens: auto;
}

.specialty-card--featured {
  grid-column: 1 / -1;
}

.specialty-card--featured.specialty-card--photo {
  aspect-ratio: 16 / 11;
  /* Largura presa à coluna: com aspect-ratio, quando o texto pedia mais
     altura o navegador alargava o cartão (passava da tela em 320px). Assim
     cresce só a altura. */
  width: 100%;
  min-width: 0;
}

.specialty-card--featured .specialty-card__name {
  font-size: clamp(1.8rem, 2.2vw + 1rem, 2.8rem);
}

/* Celular (2 colunas): com número par de categorias sobra um card sozinho
   na última linha — ele vira faixa larga, como o destaque. */
@media (max-width: 899px) {
  .specialty-card:last-child:nth-child(even):not(.specialty-card--featured) {
    grid-column: 1 / -1;
    aspect-ratio: 16 / 9;
  }
}

/* --- Como funciona --- */
.steps {
  background: var(--color-bg);
}

.steps__grid {
  display: grid;
  gap: var(--space-7);
}

.steps__heading h2 {
  margin-bottom: var(--space-5);
}

.steps__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-6);
}

.steps__list h3,
.values__list h3 {
  font-family: var(--font-serif);
  font-size: 1.9rem;
  font-weight: 400;
  letter-spacing: -0.01em;
  line-height: 1.15;
  margin-bottom: var(--space-2);
}

.steps__list p,
.values__list p {
  font-size: 1.2rem;
  line-height: 1.55;
  color: var(--color-ink);
  max-width: 42ch;
}

/* --- Diferenciais --- */
.values {
  background: var(--color-surface);
}

.values__grid {
  display: grid;
  gap: var(--space-6);
}

.values__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-6);
}

/* --- Instagram --- */
.instagram {
  background: var(--color-bg);
  padding-top: 0;
}

.instagram-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-6);
  align-items: center;
  padding: var(--space-6);
  background: var(--color-rose-900);
  color: #fff;
}

.instagram-card__grid {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
}

.instagram-card__cell {
  aspect-ratio: 1;
  background-size: cover;
  background-position: center;
  transition: scale var(--duration-slow) var(--ease-premium);
}

.instagram-card:hover .instagram-card__cell {
  scale: 1.04;
}

.instagram-card__handle {
  color: #fff;
  font-size: var(--text-h2);
  margin-bottom: var(--space-3);
}

.instagram-card__text p {
  font-size: 1.2rem;
  color: rgba(255, 255, 255, 0.86);
  margin-bottom: var(--space-5);
  max-width: 36ch;
}

/* --- CTA final: rosé escuro chapado; o rodapé continua no mesmo campo. --- */
.cta-final {
  background: var(--color-rose-900);
  color: #fff;
}

.cta-final__inner {
  display: grid;
  gap: var(--space-6);
  justify-items: start;
}

.cta-final h2 {
  color: #fff;
  font-size: var(--text-h1);
  max-width: 14ch;
}

/* Celular: seções mais próximas — com 96px em cima e embaixo de cada uma,
   a rolagem tinha trechos inteiros de tela vazia entre os campos de cor. */
@media (max-width: 699px) {
  .hero {
    padding-bottom: var(--space-7);
  }

  .natal,
  .featured,
  .about,
  .specialties-section,
  .results,
  .steps,
  .values,
  .instagram,
  .cta-final {
    padding-block: var(--space-8);
  }

  .natal__photo {
    aspect-ratio: 4 / 3;
  }
}

@media (max-width: 520px) {
  /* Celular: título grande, "Micropigmentação" ocupando a largura. */
  .hero__title {
    font-size: min(10.6vw, 3rem);
  }

  .hero__facts {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .hero__facts dt {
    font-size: 1.5rem;
  }

  .hero__facts dd {
    font-size: max(0.9rem, 13px);
  }
}

/* Celulares bem estreitos (320px): "Camaçari" não cabia na terceira coluna. */
@media (max-width: 380px) {
  .hero__facts dt {
    font-size: 1.2rem;
  }

  .hero__facts dd {
    font-size: max(0.82rem, 13px);
  }
}

@media (min-width: 700px) {
  .steps__list,
  .values__list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-6);
  }
}

@media (min-width: 900px) {
  .hero {
    padding-block: var(--space-6) var(--space-9);
  }

  .hero__grid {
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    gap: var(--space-7);
  }

  /* A foto encosta na margem direita (centrada na coluna, a página ficava
     176px à esquerda e 320px à direita a 1440px). */
  .hero__photo,
  .hero__caption {
    margin-inline: auto 0;
  }

  .natal__grid {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: var(--space-9);
  }

  .featured__grid {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: var(--space-9);
  }

  .about__grid {
    grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
    align-items: center;
    gap: var(--space-8);
  }

  .specialties__heading {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: end;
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

  .steps__grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .steps__heading {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: var(--space-6);
  }

  .steps__heading h2 {
    margin-bottom: 0;
    max-width: 14ch;
  }

  /* Título numa linha, os três diferenciais lado a lado abaixo dele, na
     largura toda — ao lado do título eles ficavam espremidos. */
  .values__list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-7);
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
