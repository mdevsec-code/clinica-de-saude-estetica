import pino from 'pino';
import webpush from 'web-push';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';

// Notificação no celular (Web Push): o painel instalado na Tela de Início do
// iPhone (iOS 16.4+) ou aberto no Chrome recebe mesmo fechado.
const logger = pino({ level: 'info' }).child({ module: 'push' });

const enabled = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
// O assunto precisa ser https: ou mailto: (em dev o WEB_ORIGIN é http).
if (enabled) webpush.setVapidDetails(env.WEB_ORIGIN.startsWith('https:') ? env.WEB_ORIGIN : 'https://noelycerqueira.com.br', env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);

export const pushPublicKey = () => (enabled ? env.VAPID_PUBLIC_KEY! : null);

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function savePushSubscription(tenantId: string, userId: string, sub: PushSubscriptionInput) {
  const data = { tenantId, userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth };
  await prisma.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { endpoint: sub.endpoint, ...data }, update: data });
}

export async function deletePushSubscription(tenantId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { tenantId, endpoint } });
}

export async function sendPush(tenantId: string, title: string, body: string) {
  if (!enabled) return;
  const subs = await prisma.pushSubscription.findMany({ where: { tenantId } });
  const payload = JSON.stringify({ title, body, url: '/admin' });
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: 'high' });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404/410: o aparelho desativou ou o app foi removido.
        if (status === 404 || status === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else logger.warn({ status, err: (err as Error).message }, 'Falha ao enviar notificação push');
      }
    }),
  );
}
