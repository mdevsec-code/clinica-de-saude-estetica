import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import './lib/motion';
import { initSmoothScroll } from './composables/useSmoothScroll';
import { vStagger } from './directives/stagger';
import './styles/global.css';

// Precisa rodar ANTES do app montar: o Vue monta componentes filhos antes do
// pai (App.vue), então se o ScrollSmoother só fosse criado no onMounted do
// App.vue, toda ScrollTrigger criada por uma view (ex.: o parallax do hero
// da Home) já teria sido registrada contra o scroll "cru" da janela. O
// #smooth-wrapper/#smooth-content já existem como HTML estático em
// index.html exatamente para permitir isso.
initSmoothScroll();

// Aba aberta antes de uma publicação (o Safari do iPhone "acorda" abas
// antigas com o código velho na memória): ao abrir uma página ela pede o
// arquivo da versão anterior, que não existe mais (404), e a página não
// aparece — sobravam só cabeçalho e rodapé. Recarrega uma vez para pegar a
// versão nova; a trava de 10 s evita recarregar em loop se o erro for outro.
window.addEventListener('vite:preloadError', (event) => {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem('preload-reload-at')) || 0;
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem('preload-reload-at', String(Date.now()));
  } catch {
    /* sem sessionStorage: recarrega mesmo assim */
  }
  event.preventDefault();
  window.location.reload();
});

createApp(App).use(createPinia()).use(router).directive('stagger', vStagger).mount('#app');
