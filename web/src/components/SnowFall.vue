o <script setup lang="ts">
// Neve de Natal: um <canvas> fixo sobre a página, que não recebe clique.
// Três profundidades — fundo (pequenos, lentos, muitos), meio (médios, alguns
// cristais de 6 pontas girando) e frente (poucos, grandes, desfocados, mais
// rápidos) — dão a sensação de espaço. Cada floco tem um halo rosado bem leve
// para aparecer também sobre o creme do site, não só no verde-pinheiro.
// Pausa com a aba em segundo plano; com "reduzir movimento" não aparece.
import { onMounted, onUnmounted, ref } from 'vue';
import { prefersReducedMotion } from '@/lib/motion';

// subtle: no painel (ferramenta de trabalho) menos flocos, sem a camada da
// frente e mais transparentes — floco grande por cima de um número atrapalha.
const props = defineProps<{ subtle?: boolean }>();

type Layer = 0 | 1 | 2; // fundo, meio, frente

interface Flake {
  layer: Layer;
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  spin: number;
  angle: number;
  alpha: number;
  crystal: boolean;
}

const LAYERS = [
  { share: 0.55, r: [0.8, 1.8], speed: [16, 26], alpha: [0.55, 0.8], blur: 0 },
  { share: 0.37, r: [1.8, 3.2], speed: [28, 44], alpha: [0.75, 0.95], blur: 0 },
  { share: 0.08, r: [4.5, 7.5], speed: [55, 80], alpha: [0.35, 0.55], blur: 3 },
] as const;

const canvas = ref<HTMLCanvasElement | null>(null);
let flakes: Flake[] = [];
let frame = 0;
let last = 0;
let width = 0;
let height = 0;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

// Sprites desenhados uma vez (sombra/desfoque no canvas é caro por quadro):
// o floco com halo rosado e o floco desfocado da frente. No quadro, só drawImage.
const SPRITE = 64;
function makeSprite(paint: (ctx: CanvasRenderingContext2D, c: number) => void) {
  const el = document.createElement('canvas');
  el.width = el.height = SPRITE;
  const ctx = el.getContext('2d')!;
  paint(ctx, SPRITE / 2);
  return el;
}
let dotSprite: HTMLCanvasElement;
let softSprite: HTMLCanvasElement;
function buildSprites() {
  // Esfera: branca no centro, borda levemente rosada — aparece no creme sem
  // virar "anel", e no escuro continua branca.
  dotSprite = makeSprite((ctx, c) => {
    const r = c * 0.3;
    const body = ctx.createRadialGradient(c - r * 0.3, c - r * 0.3, 0, c, c, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.65, '#fdf8f6');
    body.addColorStop(1, '#e6d3cf');
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();
  });
  softSprite = makeSprite((ctx, c) => {
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.55)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SPRITE, SPRITE);
  });
}

function makeFlake(layer: Layer, randomY: boolean): Flake {
  const cfg = LAYERS[layer];
  const r = rand(cfg.r[0], cfg.r[1]);
  return {
    layer,
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -r * 4,
    r,
    speed: rand(cfg.speed[0], cfg.speed[1]),
    drift: rand(8, 26),
    phase: Math.random() * Math.PI * 2,
    spin: rand(-0.6, 0.6),
    angle: Math.random() * Math.PI,
    alpha: rand(cfg.alpha[0], cfg.alpha[1]) * (props.subtle ? 0.55 : 1),
    crystal: layer === 1 && Math.random() < 0.28,
  };
}

function populate() {
  // ~60 flocos no celular, até ~170 numa tela grande (o painel usa 35%).
  const total = Math.round(Math.min(170, Math.max(60, width / 8.5)) * (props.subtle ? 0.35 : 1));
  flakes = [];
  ([0, 1, 2] as Layer[]).forEach((layer) => {
    if (props.subtle && layer === 2) return;
    const n = Math.round(total * LAYERS[layer].share);
    for (let i = 0; i < n; i++) flakes.push(makeFlake(layer, true));
  });
}

function resize() {
  const el = canvas.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const changedWidth = Math.abs(window.innerWidth - width) > 40;
  width = window.innerWidth;
  height = window.innerHeight;
  el.width = width * dpr;
  el.height = height * dpr;
  el.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Barra de endereço do celular mudando a altura não repovoa (flocos pulariam).
  if (changedWidth || !flakes.length) populate();
}

// Cristal de 6 pontas: três traços cruzados com pequenas farpas.
function drawCrystal(ctx: CanvasRenderingContext2D, f: Flake, x: number) {
  const len = f.r * 2.6;
  ctx.save();
  ctx.translate(x, f.y);
  ctx.rotate(f.angle);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    for (const s of [1, -1]) {
      const bx = Math.cos(a) * len * 0.55 * s;
      const by = Math.sin(a) * len * 0.55 * s;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 0.7 * s) * len * 0.3 * s, by + Math.sin(a + 0.7 * s) * len * 0.3 * s);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 0.7 * s) * len * 0.3 * s, by + Math.sin(a - 0.7 * s) * len * 0.3 * s);
    }
  }
  // Contorno dourado claro por baixo e traço branco por cima: aparece no creme
  // e no escuro. (Sem cor definida o canvas desenhava em preto.)
  ctx.lineWidth = Math.max(1.8, f.r * 0.7);
  ctx.strokeStyle = `rgba(214, 178, 112, ${f.alpha * 0.55})`;
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, f.r * 0.32);
  ctx.strokeStyle = `rgba(255, 255, 255, ${f.alpha})`;
  ctx.stroke();
  ctx.restore();
}

function draw(now: number) {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx) return;
  const dt = Math.min((now - last) / 1000, 0.05); // aba volta do fundo: sem salto
  last = now;
  ctx.clearRect(0, 0, width, height);
  for (const f of flakes) {
    f.y += f.speed * dt;
    f.phase += dt * (0.6 + f.layer * 0.25);
    f.angle += f.spin * dt;
    const x = f.x + Math.sin(f.phase) * f.drift;
    if (f.y - f.r * 4 > height) Object.assign(f, makeFlake(f.layer, false));

    if (f.crystal) {
      drawCrystal(ctx, f, x);
      continue;
    }
    // dot: o círculo branco ocupa 30% do sprite; soft: o desfoque ocupa tudo.
    const soft = LAYERS[f.layer].blur > 0;
    const size = soft ? f.r * 2.2 : f.r / 0.3;
    ctx.globalAlpha = f.alpha;
    ctx.drawImage(soft ? softSprite : dotSprite, x - size, f.y - size, size * 2, size * 2);
  }
  ctx.globalAlpha = 1;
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
  buildSprites();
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
