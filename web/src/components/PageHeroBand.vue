<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted } from 'vue';
import { useScrollReveal } from '@/composables/useScrollReveal';
import { applySplitHeadingReveal } from '@/composables/useSplitReveal';
import { useSiteContentStore } from '@/stores/siteContent';
import { christmasEnabled } from '@/utils/season';
import SnowDrift from '@/components/SnowDrift.vue';
import ChristmasLights from '@/components/ChristmasLights.vue';

// Natal: o topo das páginas internas vira a mesma noite do Início (pinheiro,
// luzinhas, neve acumulada na borda de baixo).
const site = useSiteContentStore();
const natal = computed(() => christmasEnabled(site.get('season.natal')));

// `image`: foto real à direita do título no desktop (abaixo, no celular) —
// fecha a metade da primeira tela que ficaria vazia ao lado do texto.
withDefaults(defineProps<{ eyebrow?: string; title?: string; description?: string; image?: string; imageAlt?: string }>(), {
  eyebrow: undefined,
  title: undefined,
  description: undefined,
  image: undefined,
  imageAlt: '',
});

// Auto-contido de propósito: nenhuma das views que usam este componente
// (Serviços, Agendamento, Contato) chama useScrollReveal — sem isso aqui, o
// header inteiro ficava com opacity:0 para sempre (regra global em
// styles/global.css aplicada ao antigo atributo data-reveal do próprio
// header, que nunca era revelado por ninguém). `body` como container (não
// `.page-hero`, que É o item a revelar — querySelectorAll nunca inclui o
// próprio elemento chamador, só descendentes) e `.page-hero` como item.
useScrollReveal('body', '.page-hero');

let revertSplit: () => void = () => {};

onMounted(async () => {
  await nextTick();
  revertSplit = applySplitHeadingReveal('.page-hero__title');
});

onUnmounted(() => revertSplit());
</script>

<template>
  <header class="page-hero" :class="{ 'page-hero--night': natal }">
    <ChristmasLights v-if="natal" />
    <div class="container page-hero__inner" :class="{ 'page-hero__inner--image': image }">
      <div class="page-hero__text">
        <h1 v-if="title" class="page-hero__title">{{ title }}</h1>
        <p v-if="description" class="page-hero__description">{{ description }}</p>
        <div v-if="$slots.default" class="page-hero__extra">
          <slot />
        </div>
      </div>
      <figure v-if="image" class="page-hero__figure">
        <img :src="image" :alt="imageAlt" />
      </figure>
    </div>
    <SnowDrift v-if="natal" />
  </header>
</template>

<style scoped>
/* Campo rosé claro chapado com o título grande — sem rótulo acima dele
   (a prop `eyebrow` ainda é aceita, mas não é mais exibida: a informação
   vai no próprio título e na descrição) e sem degradê de fundo. */
.page-hero {
  position: relative;
  overflow-x: clip;
  padding-block: var(--space-8) var(--space-7);
  background: var(--color-rose-100);
}

.page-hero__inner {
  position: relative;
  z-index: 3;
}

/* Noite de Natal: pinheiro com brilho vinho atrás da foto, texto claro, e
   espaço embaixo para o chão de neve. */
.page-hero--night {
  background:
    radial-gradient(55% 80% at 80% 35%, rgba(111, 58, 65, 0.55) 0%, rgba(111, 58, 65, 0) 70%),
    var(--color-dusk-900);
  color: #fff;
  padding-bottom: calc(var(--space-7) + clamp(56px, 8vw, 130px));
}

.page-hero--night .page-hero__title {
  color: #fff;
}

.page-hero--night .page-hero__description {
  color: rgba(255, 255, 255, 0.86);
}

/* Passos do agendamento (BookingProgress, no espaço extra do topo) sobre a
   noite: eram texto escuro no fundo escuro. Claro, com o passo atual em ouro. */
.page-hero--night :deep(.progress__step),
.page-hero--night :deep(.progress__compact) {
  color: rgba(255, 255, 255, 0.78);
}

.page-hero--night :deep(.progress__dot) {
  border-color: rgba(255, 255, 255, 0.45);
}

.page-hero--night :deep(.progress__step--active .progress__label) {
  color: #fff;
}

.page-hero--night :deep(.progress__step--active .progress__dot) {
  border-color: var(--color-gold-500);
  background: var(--color-gold-500);
  color: var(--color-dusk-900);
}

.page-hero--night :deep(.progress__step--done .progress__dot) {
  border-color: var(--color-gold-500);
  color: var(--color-gold-500);
}

.page-hero--night :deep(.progress__step:not(:last-child)::after) {
  background: rgba(255, 255, 255, 0.3);
}

.page-hero--night :deep(.progress__bar) {
  background: rgba(255, 255, 255, 0.18);
}

.page-hero--night :deep(.progress__bar-fill) {
  background: var(--color-gold-500);
}

.page-hero__title {
  /* Mínimo menor: "Agende seu horário" passava da largura do celular. */
  font-size: clamp(2.1rem, 5vw + 0.8rem, 5.4rem);
  text-wrap: balance;
  font-weight: 350;
  letter-spacing: -0.03em;
  /* Não a base de 1.1 do h1: SplitText mask:'lines' corta o topo de
     maiúsculas acentuadas se a caixa da linha for apertada demais. */
  line-height: 1.08;
  margin-bottom: var(--space-4);
  overflow-wrap: break-word;
}

.page-hero__description {
  color: var(--color-ink);
  font-size: 1.35rem;
  line-height: 1.5;
  max-width: 44ch;
}

.page-hero__extra {
  margin-top: var(--space-6);
}

/* Só no desktop: no celular a foto empurraria o conteúdo da página (o
   formulário de agendamento, a lista de serviços) para longe da primeira
   tela, e ali o espaço vale mais do que a imagem. */
.page-hero__figure {
  position: relative;
  display: none;
  margin: 0 var(--space-5) var(--space-5) 0;
}

/* Moldura dourada deslocada atrás da foto (a mesma do Início). */
.page-hero__figure::before {
  content: '';
  position: absolute;
  inset: var(--space-5) calc(var(--space-5) * -1) calc(var(--space-5) * -1) var(--space-5);
  border: 1.5px solid var(--color-gold-500);
  border-radius: var(--radius-md);
}

.page-hero__figure img {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  border-radius: var(--radius-md);
}

/* Celular: faixa do título mais baixa — o conteúdo da página (serviços,
   agendamento) aparece já na primeira tela. */
@media (max-width: 600px) {
  .page-hero {
    padding-block: var(--space-6) var(--space-5);
  }

  .page-hero--night {
    padding-bottom: calc(var(--space-5) + 44px);
  }

  .page-hero__description {
    font-size: 1.15rem;
  }
}

@media (min-width: 768px) {
  .page-hero__inner--image {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    align-items: center;
    gap: var(--space-8);
  }

  .page-hero__figure {
    display: block;
    aspect-ratio: 4 / 3;
  }
}
</style>
