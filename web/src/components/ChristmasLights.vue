<script setup lang="ts">
// Luzinhas de Natal desfocadas (bokeh dourado) ao fundo de um campo escuro:
// pontos de luz macios que acendem e apagam em ritmos diferentes. Posições
// fixas em % para não "pular" entre visitas. Ficam atrás do conteúdo.
const lights = [
  { x: 6, y: 18, s: 70, d: 0 },
  { x: 14, y: 72, s: 46, d: 2.2 },
  { x: 24, y: 34, s: 28, d: 1.1 },
  { x: 36, y: 12, s: 54, d: 3.4 },
  { x: 47, y: 80, s: 36, d: 0.6 },
  { x: 58, y: 24, s: 22, d: 2.8 },
  { x: 66, y: 64, s: 62, d: 1.7 },
  { x: 78, y: 16, s: 40, d: 0.3 },
  { x: 88, y: 46, s: 84, d: 2.4 },
  { x: 95, y: 82, s: 30, d: 1.3 },
  { x: 31, y: 58, s: 18, d: 3.9 },
  { x: 72, y: 88, s: 24, d: 3.1 },
];
</script>

<template>
  <div class="lights" aria-hidden="true">
    <span
      v-for="(l, i) in lights"
      :key="i"
      class="lights__dot"
      :style="{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.s}px`, height: `${l.s}px`, animationDelay: `${l.d}s` }"
    />
  </div>
</template>

<style scoped>
.lights {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}

.lights__dot {
  position: absolute;
  border-radius: 50%;
  translate: -50% -50%;
  background: radial-gradient(circle, rgba(232, 200, 130, 0.55) 0%, rgba(199, 157, 79, 0.18) 45%, rgba(199, 157, 79, 0) 70%);
  opacity: 0.35;
  animation: twinkle 5.5s ease-in-out infinite;
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 0.25;
    scale: 0.9;
  }
  50% {
    opacity: 0.95;
    scale: 1.08;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lights__dot {
    animation: none;
    opacity: 0.6;
  }
}
</style>
