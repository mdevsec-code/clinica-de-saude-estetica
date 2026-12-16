-- Gasto fixo mensal
ALTER TABLE "Expense" ADD COLUMN "recurring" BOOLEAN NOT NULL DEFAULT false;

-- Aviso e cancelamento por falta de confirmação
ALTER TABLE "Appointment" ADD COLUMN "noConfirmWarnSentAt" TIMESTAMPTZ(3),
ADD COLUMN "noConfirmReplyAt" TIMESTAMPTZ(3);

ALTER TYPE "MessageTemplateKey" ADD VALUE 'NO_CONFIRM_WARNING';
ALTER TYPE "MessageTemplateKey" ADD VALUE 'NO_CONFIRM_CANCELLED';
