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

// Flocos de neve dos cantos de cima: cristal de 6 braços (a geada em galhos
// parecia teia de aranha). Cada braço tem o eixo, três pares de ramos a 60°
// que encurtam em direção à ponta e uma pequena ponta em "V"; no centro, um
// hexágono. Desenhado uma vez, centrado em (0,0) com braço de 100 unidades.
function snowflakePath() {
  const arm: Array<[number, number, number, number]> = [[0, 0, 0, -100]];
  for (const [t, len] of [[0.32, 30], [0.56, 24], [0.78, 15]] as const) {
    const y = -100 * t;
    for (const side of [1, -1]) {
      const a = (side * 60 * Math.PI) / 180; // 60° para fora do eixo
      arm.push([0, y, Math.sin(a) * len, y - Math.cos(a) * len]);
    }
  }
  arm.push([0, -100, 6, -92], [0, -100, -6, -92]); // ponta em "V"
  let d = '';
  for (let k = 0; k < 6; k++) {
    const r = (k * Math.PI) / 3;
    const rot = (x: number, y: number) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
    for (const [x1, y1, x2, y2] of arm) {
      const [a, b] = rot(x1, y1);
      const [c, e] = rot(x2, y2);
      d += `M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${e.toFixed(1)}`;
    }
  }
  // Hexágono central.
  const hex = Array.from({ length: 6 }, (_, k) => {
    const a = (k * Math.PI) / 3 + Math.PI / 6;
    return `${(Math.cos(a) * 14).toFixed(1)} ${(Math.sin(a) * 14).toFixed(1)}`;
  });
  return `${d}M${hex.join('L')}Z`;
}
const snowflake = snowflakePath();
// Composição do canto (em % da caixa): um floco grande saindo pelo canto e
// dois menores ao lado. `spin`: segundos por volta (giro bem lento).
const cornerFlakes = [
  { x: 22, y: 22, size: 78, spin: 90 },
  { x: 74, y: 18, size: 26, spin: -70 },
  { x: 20, y: 76, size: 22, spin: 80 },
];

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
      <defs>
        <!-- Neve de verdade tem sombra fria (azul-lilás) e topo quase branco. -->
        <linearGradient id="snow-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#eef1f7" />
          <stop offset="1" stop-color="#d9dfeb" />
        </linearGradient>
        <linearGradient id="snow-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fbfcfe" />
          <stop offset="0.55" stop-color="#eef1f7" />
          <stop offset="1" stop-color="#e3e8f1" />
        </linearGradient>
        <linearGradient id="snow-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="0.35" stop-color="#fbfcff" />
          <stop offset="1" stop-color="#eef2f8" />
        </linearGradient>
      </defs>
      <!-- fundo: montes distantes, em sombra -->
      <path
        class="ground__back"
        d="M0 44 C 46 36 84 30 132 34 C 182 38 206 48 258 47 C 316 46 348 28 410 26 C 470 24 500 40 556 44 C 610 48 650 38 704 33 C 760 28 800 30 852 40 C 900 49 940 46 990 34 C 1040 22 1090 22 1140 32 C 1190 42 1222 48 1272 44 C 1330 39 1380 28 1440 31 L1440 100 L0 100 Z"
      />
      <!-- meio -->
      <path
        class="ground__mid"
        d="M0 60 C 52 52 96 50 150 55 C 206 60 236 66 292 62 C 350 58 384 48 444 49 C 506 50 538 63 598 64 C 656 65 690 54 748 50 C 806 46 846 56 902 61 C 958 66 1000 62 1052 55 C 1106 48 1150 49 1206 56 C 1262 63 1300 62 1352 55 C 1392 50 1418 50 1440 51 L1440 100 L0 100 Z"
      />
      <!-- frente: neve fresca, ondulada, com a borda de cima iluminada -->
      <path
        class="ground__front"
        d="M0 74 C 40 70 70 66 110 69 C 150 72 170 80 215 78 C 260 76 290 66 340 67 C 395 68 420 79 470 80 C 520 81 560 70 615 70 C 670 70 700 78 750 77 C 805 76 840 64 900 65 C 960 66 985 77 1040 78 C 1095 79 1130 69 1185 68 C 1240 67 1270 76 1320 75 C 1370 74 1400 68 1440 70 L1440 100 L0 100 Z"
      />
      <path
        class="ground__rim"
        d="M0 74 C 40 70 70 66 110 69 C 150 72 170 80 215 78 C 260 76 290 66 340 67 C 395 68 420 79 470 80 C 520 81 560 70 615 70 C 670 70 700 78 750 77 C 805 76 840 64 900 65 C 960 66 985 77 1040 78 C 1095 79 1130 69 1185 68 C 1240 67 1270 76 1320 75 C 1370 74 1400 68 1440 70"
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
      viewBox="0 0 240 180"
      preserveAspectRatio="none"
    >
      <!-- Monte acumulado no canto: sobe pela borda, com tufos arredondados
           no topo (neve fofa) e sombra fria embaixo de cada camada. -->
      <path
        class="ground__back"
        d="M0 8 C 10 2 22 2 30 8 C 38 2 52 4 56 14 C 64 12 72 18 72 28 C 86 40 96 58 116 70 C 140 84 168 94 196 108 C 214 117 228 126 240 132 L240 180 L0 180 Z"
      />
      <path
        class="ground__mid"
        d="M0 34 C 12 28 26 30 32 38 C 42 32 56 36 58 48 C 70 54 80 70 96 82 C 120 98 152 110 186 124 C 206 132 224 140 240 146 L240 180 L0 180 Z"
      />
      <path
        class="ground__front"
        d="M0 60 C 14 54 30 56 36 66 C 46 62 58 66 60 76 C 74 86 88 100 110 110 C 138 122 174 134 240 160 L240 180 L0 180 Z"
      />
      <path class="ground__rim" d="M0 60 C 14 54 30 56 36 66 C 46 62 58 66 60 76 C 74 86 88 100 110 110 C 138 122 174 134 240 160" />
    </svg>
  </div>

  <!-- Flocos de neve nos cantos de cima (no painel só no direito: o
       esquerdo é o menu). -->
  <div
    v-for="side in compact ? ['right'] : ['left', 'right']"
    :key="`frost-${side}`"
    class="frost"
    :class="[`frost--${side}`, { 'frost--compact': compact }]"
    aria-hidden="true"
  >
    <svg
      v-for="(f, i) in cornerFlakes"
      :key="i"
      class="frost__flake"
      viewBox="-110 -110 220 220"
      :style="{ left: `${f.x}%`, top: `${f.y}%`, width: `${f.size}%`, animationDuration: `${Math.abs(f.spin)}s`, animationDirection: f.spin < 0 ? 'reverse' : 'normal' }"
    >
      <path :d="snowflake" class="frost__glow" />
      <path :d="snowflake" class="frost__lines" />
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
  filter: drop-shadow(0 -4px 10px rgba(70, 80, 112, 0.18));
}

.ground__svg {
  display: block;
  width: 100%;
  height: 100%;
}

.ground__back {
  fill: url(#snow-back);
}

.ground__mid {
  fill: url(#snow-mid);
  filter: drop-shadow(0 -1px 2px rgba(120, 132, 168, 0.18));
}

.ground__front {
  fill: url(#snow-front);
  filter: drop-shadow(0 -1px 3px rgba(120, 132, 168, 0.22));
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
  width: clamp(110px, 15vw, 280px);
  height: clamp(70px, 7.5vw + 34px, 170px);
  filter: drop-shadow(0 -3px 8px rgba(70, 80, 112, 0.2));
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
  opacity: 0.92;
}

/* Cada floco centrado no seu ponto; gira devagar (sem giro com "reduzir movimento"). */
.frost__flake {
  position: absolute;
  aspect-ratio: 1;
  translate: -50% -50%;
  overflow: visible;
  animation: flake-spin 90s linear infinite;
}

@keyframes flake-spin {
  to {
    rotate: 360deg;
  }
}

@media (prefers-reduced-motion: reduce) {
  .frost__flake {
    animation: none;
  }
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

.frost__glow,
.frost__lines {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Halo dourado claro por baixo (aparece no creme e no escuro), cristal
   branco por cima. Traço em unidades do desenho: engrossa com o floco. */
.frost__glow {
  stroke: rgba(214, 178, 112, 0.55);
  stroke-width: 11;
}

.frost__lines {
  stroke: #ffffff;
  stroke-width: 5;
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
