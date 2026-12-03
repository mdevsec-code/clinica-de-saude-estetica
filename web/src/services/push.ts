import { apiRequest } from '@/services/api';

// Notificação no celular quando a Ana chama a Noely (Web Push). No iPhone só
// funciona com o painel adicionado à Tela de Início (iOS 16.4+) e aberto por lá.

export type PushState = 'unsupported' | 'needs-home-screen' | 'denied' | 'off' | 'on';

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// O manifesto (ícone de app, abre em /admin) só entra no painel: quem
// adiciona o site público à Tela de Início não deve cair no login do painel.
export function installAppManifest() {
  for (const [rel, href] of [['manifest', '/app/manifest.webmanifest'], ['apple-touch-icon', '/app/icon-180.png']]) {
    if (document.querySelector(`link[rel="${rel}"]`)) continue;
    const link = document.createElement('link');
    link.rel = rel;
    link.href = href;
    document.head.appendChild(link);
  }
  if (!document.querySelector('meta[name="apple-mobile-web-app-title"]')) {
    const meta = document.createElement('meta');
    meta.name = 'apple-mobile-web-app-title';
    meta.content = 'Noely';
    document.head.appendChild(meta);
  }
}

export async function pushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIos() && !isStandalone() ? 'needs-home-screen' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

function base64UrlToBytes(base64Url: string) {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

// Precisa ser chamada direto do toque no botão (exigência do iPhone).
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const { publicKey } = await apiRequest<{ publicKey: string | null }>('/notifications/push-key');
  if (!publicKey) throw new Error('Notificações ainda não configuradas no servidor.');
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }));
  await apiRequest('/notifications/push-subscription', { method: 'POST', body: JSON.stringify(sub.toJSON()) });
  return 'on';
}
