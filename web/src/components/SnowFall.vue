<script setup lang="ts">
// Neve de Natal: um <canvas> fixo sobre a página, que não recebe clique.
// Poucos flocos, pequenos e lentos — clima, não tempestade. Branco com um
// contorno quase invisível para aparecer no creme do site e no verde-pinheiro.
// Pausa com a aba em segundo plano; com "reduzir movimento" não aparece.
import { onMounted, onUnmounted, ref } from 'vue';
import { prefersReducedMotion } from '@/lib/motion';

// subtle: no painel (ferramenta de trabalho) metade dos flocos e mais
// transparentes — floco por cima de um número parecia sujeira na tela.
const props = defineProps<{ subtle?: boolean }>();

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  alpha: number;
}

const canvas = ref<HTMLCanvasElement | null>(null);
let flakes: Flake[] = [];
let frame = 0;
let last = 0;
let width = 0;
let height = 0;

function makeFlake(randomY: boolean): Flake {
  const r = 1 + Math.random() * 2.6;
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -r * 2,
    r,
    speed: 14 + r * 9 + Math.random() * 10, // px por segundo: os maiores caem mais rápido
    drift: 6 + Math.random() * 16,
    phase: Math.random() * Math.PI * 2,
    alpha: (0.55 + Math.random() * 0.4) * (props.subtle ? 0.6 : 1),
  };
}

function resize() {
  const el = canvas.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  el.width = width * dpr;
  el.height = height * dpr;
  el.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Densidade pela largura: ~28 flocos no celular, até 90 numa tela grande.
  const target = Math.round(Math.min(90, Math.max(28, width / 16)) * (props.subtle ? 0.45 : 1));
  while (flakes.length < target) flakes.push(makeFlake(true));
  flakes.length = target;
}

function draw(now: number) {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx) return;
  const dt = Math.min((now - last) / 1000, 0.05); // aba volta do fundo: sem salto
  last = now;
  ctx.clearRect(0, 0, width, height);
  for (const f of flakes) {
    f.y += f.speed * dt;
    f.phase += dt * 0.8;
    const x = f.x + Math.sin(f.phase) * f.drift;
    if (f.y - f.r > height) Object.assign(f, makeFlake(false));
    ctx.beginPath();
    ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
    ctx.fill();
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = `rgba(111, 61, 67, ${f.alpha * 0.22})`;
    ctx.stroke();
  }
  frame = requestAnimationFrame(draw);
}

function onVisibility() {
  cancelAnimationFrame(frame);
  if (document.hidden) return;
  last = performance.now();
  frame = requestAnimationFrame(draw);
}

onMounted(() => {
  if (prefersReducedMotion()) return;
  resize();
  last = performance.now();
  frame = requestAnimationFrame(draw);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVisibility);
});

onUnmounted(() => {
  cancelAnimationFrame(frame);
  window.removeEventListener('resize', resize);
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<template>
  <canvas ref="canvas" class="snow" aria-hidden="true" />
</template>

<style scoped>
.snow {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  /* Acima do conteúdo, abaixo do cabeçalho (40), menus e janelas. */
  z-index: 30;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .snow {
    display: none;
  }
}
</style>
