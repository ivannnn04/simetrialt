-- Phone number of a customer account (required at sign-up; older accounts have none).
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "phone" TEXT;
