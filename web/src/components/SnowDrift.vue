<script setup lang="ts">
// Neve acumulada: montes em três camadas na borda de uma seção. A camada da
// frente tem a cor do chão (`ground`, a cor da seção seguinte), então a neve
// "vira" o chão da próxima parte da página, sem emenda. Brilhos de cristal
// piscam devagar sobre os montes. `flip` vira de cabeça para baixo (neve
// pousada no topo de um bloco, como o rodapé).
withDefaults(defineProps<{ ground?: string; flip?: boolean }>(), { ground: 'var(--color-bg)', flip: false });

// Posições fixas (em % da largura / altura do SVG) — não mudam a cada visita.
const sparkles = [
  { x: 7, y: 62, d: 0 },
  { x: 16, y: 48, d: 1.4 },
  { x: 29, y: 66, d: 2.6 },
  { x: 41, y: 52, d: 0.8 },
  { x: 55, y: 60, d: 2.1 },
  { x: 63, y: 44, d: 3.3 },
  { x: 74, y: 58, d: 1.1 },
  { x: 86, y: 50, d: 2.9 },
  { x: 94, y: 63, d: 0.4 },
];
</script>

<template>
  <div class="drift" :class="{ 'drift--flip': flip }" aria-hidden="true">
    <svg viewBox="0 0 1440 140" preserveAspectRatio="none" class="drift__svg">
      <!-- fundo: montes altos, num tom de sombra da neve -->
      <path
        class="drift__back"
        d="M0 70 C 90 40 170 38 260 58 C 340 76 400 40 500 34 C 610 28 660 70 760 66 C 860 62 900 30 1010 30 C 1120 30 1160 66 1260 60 C 1340 55 1390 40 1440 46 L1440 140 L0 140 Z"
      />
      <!-- meio: neve clara -->
      <path
        class="drift__mid"
        d="M0 92 C 120 70 200 84 300 78 C 420 70 470 96 590 88 C 700 80 760 58 880 64 C 1000 70 1050 96 1170 86 C 1280 78 1360 70 1440 76 L1440 140 L0 140 Z"
      />
      <!-- frente: o chão, na cor da seção seguinte -->
      <path
        :style="{ fill: ground }"
        d="M0 112 C 140 98 230 116 360 108 C 480 100 560 120 700 112 C 830 104 930 94 1060 104 C 1180 113 1290 102 1440 106 L1440 140 L0 140 Z"
      />
    </svg>
    <span
      v-for="(s, i) in sparkles"
      :key="i"
      class="drift__sparkle"
      :style="{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.d}s` }"
    />
  </div>
</template>

<style scoped>
.drift {
  position: absolute;
  left: 0;
  right: 0;
  /* Avança 3px sobre a seção seguinte (que tem a cor do chão): cobre a borda
     escura que aparecia como uma linha ao rolar. O pai corta só na horizontal. */
  bottom: -3px;
  height: clamp(56px, 8vw, 130px);
  pointer-events: none;
  z-index: 2;
}

.drift--flip {
  top: -1px;
  bottom: auto;
  transform: scaleY(-1);
}

.drift__svg {
  display: block;
  width: 100%;
  height: 100%;
}

.drift__back {
  fill: #efe2df;
}

.drift__mid {
  fill: #fbf6f4;
}

/* Brilho de cristal: losango de 4 pontas que acende e apaga. */
.drift__sparkle {
  position: absolute;
  width: 9px;
  height: 9px;
  background: #fff;
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
  filter: drop-shadow(0 0 3px rgba(199, 157, 79, 0.9));
  opacity: 0;
  animation: sparkle 3.8s ease-in-out infinite;
}

@keyframes sparkle {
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
  .drift__sparkle {
    animation: none;
    opacity: 0.7;
  }
}
</style>
