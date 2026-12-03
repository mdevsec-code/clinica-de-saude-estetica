import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/async-handler';
import { requireAuth, requireRole } from '../auth/auth.middleware';
import { listNotifications } from './notifications.service';
import { deletePushSubscription, pushPublicKey, savePushSubscription } from './push.service';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth, requireRole('ADMIN', 'RECEPTION'));

// As 5 mais recentes — o sino guarda no navegador até onde já viu.
notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ notifications: await listNotifications(req.tenant.id) });
  }),
);

// Notificação no celular (Web Push): chave pública para o navegador assinar.
notificationsRouter.get('/push-key', (_req, res) => {
  res.json({ publicKey: pushPublicKey() });
});

const subscriptionSchema = z.object({
  endpoint: z.string().url().startsWith('https://').max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

notificationsRouter.post(
  '/push-subscription',
  asyncHandler(async (req, res) => {
    await savePushSubscription(req.tenant.id, req.user!.id, subscriptionSchema.parse(req.body));
    res.status(204).end();
  }),
);

notificationsRouter.delete(
  '/push-subscription',
  asyncHandler(async (req, res) => {
    await deletePushSubscription(req.tenant.id, z.object({ endpoint: z.string().max(1000) }).parse(req.body).endpoint);
    res.status(204).end();
  }),
);
