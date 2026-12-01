<script setup lang="ts">
// Chão de neve fixo na base da tela: fica parado enquanto a página rola, como
// se a neve que cai se acumulasse ali. Três camadas de montes com a borda de
// cima iluminada, sombra suave para destacar do creme, e brilhos de cristal.
// Abaixo da barra de agendamento (z 30) e do botão do WhatsApp (z 50); os
// flocos (canvas, z 30) caem na frente dele. `compact`: versão baixa do painel.
import { onMounted, onUnmounted } from 'vue';

const props = defineProps<{ compact?: boolean }>();

// O conteúdo ganha um respiro no fim do tamanho do chão (global.css), para o
// último bloco da página não ficar escondido atrás dele.
onMounted(() => {
  document.documentElement.classList.add('has-snow-ground');
  document.documentElement.classList.toggle('has-snow-ground--compact', !!props.compact);
});
onUnmounted(() => document.documentElement.classList.remove('has-snow-ground', 'has-snow-ground--compact'));

// Geada dos cantos de cima: galhos de gelo saindo do canto (0,0) em leque,
// cada um com ramos curtos alternados. Gerada uma vez, em coordenadas de um
// quadrado 200×200 (o canto direito é o mesmo desenho espelhado).
function frostPath() {
  const branches = [
    { a: 6, len: 150 },
    { a: 20, len: 118 },
    { a: 34, len: 168 },
    { a: 47, len: 104 },
    { a: 60, len: 158 },
    { a: 73, len: 112 },
    { a: 85, len: 140 },
  ];
  let d = '';
  for (const { a, len } of branches) {
    const rad = (a * Math.PI) / 180;
    const ex = Math.cos(rad) * len;
    const ey = Math.sin(rad) * len;
    d += `M0 0L${ex.toFixed(1)} ${ey.toFixed(1)}`;
    // Ramos: a cada 18% do galho, um par em "V" que encurta na ponta.
    for (let t = 0.22; t < 0.95; t += 0.18) {
      const px = Math.cos(rad) * len * t;
      const py = Math.sin(rad) * len * t;
      const twig = len * 0.16 * (1 - t * 0.7);
      for (const side of [1, -1]) {
        const ta = rad + side * 0.6;
        d += `M${px.toFixed(1)} ${py.toFixed(1)}L${(px + Math.cos(ta) * twig).toFixed(1)} ${(py + Math.sin(ta) * twig).toFixed(1)}`;
      }
    }
  }
  return d;
}
const frost = frostPath();

// Montes de neve mais altos nos dois cantos de baixo (neve acumulada subindo
// pela borda da tela), por cima do chão.
const sparkles = [
  { x: 4, y: 58, d: 0.2 },
  { x: 13, y: 40, d: 2.1 },
  { x: 22, y: 64, d: 1.2 },
  { x: 33, y: 46, d: 3.1 },
  { x: 44, y: 60, d: 0.7 },
  { x: 52, y: 38, d: 2.6 },
  { x: 61, y: 62, d: 1.6 },
  { x: 70, y: 44, d: 3.5 },
  { x: 79, y: 58, d: 0.9 },
  { x: 88, y: 42, d: 2.3 },
  { x: 96, y: 60, d: 1.4 },
];
</script>

<template>
  <div class="ground" :class="{ 'ground--compact': compact }" aria-hidden="true">
    <svg class="ground__svg" viewBox="0 0 1440 100" preserveAspectRatio="none">
      <!-- fundo: sombra da neve -->
      <path
        class="ground__back"
        d="M0 46 C 80 30 150 34 230 44 C 320 55 380 26 470 24 C 570 22 620 50 720 48 C 820 46 870 22 980 22 C 1090 22 1140 50 1240 46 C 1330 42 1390 28 1440 32 L1440 100 L0 100 Z"
      />
      <!-- meio -->
      <path
        class="ground__mid"
        d="M0 62 C 110 48 190 58 290 54 C 400 50 450 68 560 63 C 670 58 730 42 840 46 C 960 50 1010 68 1120 62 C 1240 56 1330 50 1440 54 L1440 100 L0 100 Z"
      />
      <!-- frente: neve fresca, com a borda de cima iluminada -->
      <path
        class="ground__front"
        d="M0 76 C 130 66 220 80 350 74 C 470 68 560 84 690 78 C 820 72 910 64 1040 70 C 1160 76 1280 68 1440 72 L1440 100 L0 100 Z"
      />
      <path
        class="ground__rim"
        d="M0 76 C 130 66 220 80 350 74 C 470 68 560 84 690 78 C 820 72 910 64 1040 70 C 1160 76 1280 68 1440 72"
      />
    </svg>
    <span
      v-for="(s, i) in sparkles"
      :key="i"
      class="ground__sparkle"
      :style="{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.d}s` }"
    />

    <!-- Montes dos cantos: mesmo desenho, o direito espelhado. -->
    <svg
      v-for="side in ['left', 'right']"
      :key="side"
      class="ground__pile"
      :class="`ground__pile--${side}`"
      viewBox="0 0 220 160"
      preserveAspectRatio="none"
    >
      <path class="ground__back" d="M0 18 C 40 14 70 34 98 62 C 130 94 170 112 220 124 L220 160 L0 160 Z" />
      <path class="ground__mid" d="M0 44 C 34 40 62 58 90 82 C 120 108 160 124 220 134 L220 160 L0 160 Z" />
      <path class="ground__front" d="M0 70 C 30 68 56 82 84 100 C 116 120 156 134 220 142 L220 160 L0 160 Z" />
      <path class="ground__rim" d="M0 70 C 30 68 56 82 84 100 C 116 120 156 134 220 142" />
    </svg>
  </div>

  <!-- Geada nos cantos de cima. -->
  <div
    v-for="side in ['left', 'right']"
    :key="`frost-${side}`"
    class="frost"
    :class="[`frost--${side}`, { 'frost--compact': compact }]"
    aria-hidden="true"
  >
    <svg viewBox="0 0 200 200" class="frost__svg">
      <path :d="frost" class="frost__glow" />
      <path :d="frost" class="frost__lines" />
    </svg>
  </div>
</template>

<style scoped>
.ground {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: var(--snow-ground-h, 64px);
  z-index: 29;
  pointer-events: none;
  /* Sombra rosada suave acima dos montes: destaca a neve do creme. */
  filter: drop-shadow(0 -3px 8px rgba(111, 61, 67, 0.16));
}

.ground__svg {
  display: block;
  width: 100%;
  height: 100%;
}

.ground__back {
  fill: #eadcd8;
}

.ground__mid {
  fill: #f7efec;
}

.ground__front {
  fill: #fffdfc;
}

.ground__rim {
  fill: none;
  stroke: #ffffff;
  stroke-width: 2.5;
  vector-effect: non-scaling-stroke;
  opacity: 0.9;
}

/* Montes dos cantos: sobem da base, por cima do chão. */
.ground__pile {
  position: absolute;
  bottom: 0;
  width: clamp(96px, 13vw, 240px);
  height: clamp(64px, 7vw + 30px, 150px);
}

.ground__pile--left {
  left: 0;
}

.ground__pile--right {
  right: 0;
  transform: scaleX(-1);
}

.ground--compact .ground__pile {
  width: clamp(70px, 7vw, 120px);
  height: 56px;
}

/* Geada: galhos de gelo finos nos cantos de cima, que se apagam em direção
   ao centro (máscara radial). Acima do cabeçalho, mas translúcida e sem
   receber clique — o logo e o menu continuam visíveis e clicáveis. */
.frost {
  position: fixed;
  top: 0;
  width: clamp(88px, 9vw + 40px, 200px);
  aspect-ratio: 1;
  z-index: 41;
  pointer-events: none;
  opacity: 0.85;
  -webkit-mask-image: radial-gradient(circle at 0 0, #000 0%, #000 35%, transparent 72%);
  mask-image: radial-gradient(circle at 0 0, #000 0%, #000 35%, transparent 72%);
}

.frost--left {
  left: 0;
}

.frost--right {
  right: 0;
  transform: scaleX(-1);
}

.frost--compact {
  width: clamp(64px, 5vw + 30px, 120px);
  opacity: 0.6;
}

.frost__svg {
  display: block;
  width: 100%;
  height: 100%;
}

.frost__glow,
.frost__lines {
  fill: none;
  stroke-linecap: round;
}

/* Halo dourado claro por baixo (aparece no creme), traço branco por cima. */
.frost__glow {
  stroke: rgba(214, 178, 112, 0.45);
  stroke-width: 3.2;
}

.frost__lines {
  stroke: #ffffff;
  stroke-width: 1.3;
}

.ground__sparkle {
  position: absolute;
  width: 8px;
  height: 8px;
  background: #fff;
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
  filter: drop-shadow(0 0 3px rgba(199, 157, 79, 0.95));
  opacity: 0;
  animation: glint 4.2s ease-in-out infinite;
}

.ground--compact .ground__sparkle {
  width: 6px;
  height: 6px;
}

@keyframes glint {
  0%,
  100% {
    opacity: 0;
    transform: scale(0.4) rotate(0deg);
  }
  45% {
    opacity: 1;
    transform: scale(1) rotate(45deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ground__sparkle {
    animation: none;
    opacity: 0.6;
  }
}
</style>
