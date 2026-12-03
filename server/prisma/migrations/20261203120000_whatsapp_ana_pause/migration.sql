-- Ana (atendente virtual do WhatsApp): conversa assumida pela Noely fica sem resposta do bot até esta hora.
ALTER TABLE "WhatsappContact" ADD COLUMN "anaPausedUntil" TIMESTAMPTZ(3);
