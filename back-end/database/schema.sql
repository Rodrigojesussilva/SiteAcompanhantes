-- Schema PostgreSQL correspondente aos modelos Sequelize.
-- O banco (fogo_paixao) e criado pelo Docker Compose; este arquivo cria as tabelas.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE "enum_Verifications_status" AS ENUM ('Em análise', 'Aprovada', 'Reprovada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "enum_Reports_status" AS ENUM ('Recebida', 'Em análise', 'Resolvida');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "enum_Sessions_userType" AS ENUM ('admin', 'advertiser');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "Verifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "applicant" VARCHAR(100) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "emailVerifiedAt" TIMESTAMP WITH TIME ZONE,
  "emailVerificationMethod" VARCHAR(20),
  "whatsapp" VARCHAR(20),
  "city" VARCHAR(100) NOT NULL,
  "status" "enum_Verifications_status" NOT NULL DEFAULT 'Em análise',
  "identityVerifiedAt" TIMESTAMP WITH TIME ZONE,
  "ageVerifiedAt" TIMESTAMP WITH TIME ZONE,
  "documentImage" TEXT,
  "selfieImage" TEXT,
  "selfieCapturedAt" TIMESTAMP WITH TIME ZONE,
  "selfieRetentionExpiresAt" TIMESTAMP WITH TIME ZONE,
  "mediaPurgedAt" TIMESTAMP WITH TIME ZONE,
  "invitationTokenHash" VARCHAR(64),
  "invitationTokenEncrypted" VARCHAR(512),
  "invitationExpiresAt" TIMESTAMP WITH TIME ZONE,
  "activatedAt" TIMESTAMP WITH TIME ZONE,
  "passwordHash" VARCHAR(100),
  "profile" JSONB,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "verifications_email" ON "Verifications" ("email");
CREATE INDEX IF NOT EXISTS "verifications_status" ON "Verifications" ("status");

CREATE TABLE IF NOT EXISTS "Reports" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "profileId" UUID NOT NULL REFERENCES "Verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "profileName" VARCHAR(100) NOT NULL,
  "city" VARCHAR(100) NOT NULL,
  "reason" VARCHAR(100) NOT NULL,
  "details" VARCHAR(1500) NOT NULL DEFAULT '',
  "status" "enum_Reports_status" NOT NULL DEFAULT 'Recebida',
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "reports_status" ON "Reports" ("status");
CREATE INDEX IF NOT EXISTS "reports_createdAt" ON "Reports" ("createdAt");

CREATE TABLE IF NOT EXISTS "Metrics" (
  "profileId" UUID PRIMARY KEY REFERENCES "Verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "profileViews" INTEGER NOT NULL DEFAULT 0,
  "contactClicks" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "MetricDailies" (
  "profileId" UUID NOT NULL REFERENCES "Verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "metricDate" DATE NOT NULL,
  "profileViews" INTEGER NOT NULL DEFAULT 0,
  "contactClicks" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("profileId", "metricDate")
);
CREATE INDEX IF NOT EXISTS "metric_dailies_date" ON "MetricDailies" ("metricDate");

CREATE TABLE IF NOT EXISTS "Sessions" (
  "tokenHash" VARCHAR(64) PRIMARY KEY,
  "userType" "enum_Sessions_userType" NOT NULL,
  "userId" UUID,
  "email" VARCHAR(254),
  "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "sessions_expiresAt" ON "Sessions" ("expiresAt");

CREATE TABLE IF NOT EXISTS "PasswordResets" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "verificationId" UUID NOT NULL REFERENCES "Verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "codeHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "usedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "password_resets_verification_expires" ON "PasswordResets" ("verificationId", "expiresAt");

CREATE TABLE IF NOT EXISTS "AdvertiserSignupChallenges" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" VARCHAR(254) NOT NULL,
  "codeHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "usedAt" TIMESTAMP WITH TIME ZONE,
  "verifiedAt" TIMESTAMP WITH TIME ZONE,
  "signupTokenHash" VARCHAR(64),
  "signupTokenExpiresAt" TIMESTAMP WITH TIME ZONE,
  "submittedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "advertiser_signup_challenges_email_expires" ON "AdvertiserSignupChallenges" ("email", "expiresAt");
CREATE INDEX IF NOT EXISTS "advertiser_signup_challenges_token" ON "AdvertiserSignupChallenges" ("signupTokenHash");

DO $$ BEGIN
  CREATE TYPE "enum_VipPhotos_status" AS ENUM ('Em análise', 'Aprovada', 'Reprovada', 'Suspensa');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "VipPhotos" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "verificationId" UUID NOT NULL REFERENCES "Verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mimeType" VARCHAR(40) NOT NULL,
  "imageEncrypted" TEXT NOT NULL,
  "rightsAcceptedAt" TIMESTAMP WITH TIME ZONE,
  "rightsPolicyVersion" VARCHAR(40),
  "rightsDeclaration" VARCHAR(500),
  "imageSha256" VARCHAR(64),
  "status" "enum_VipPhotos_status" NOT NULL DEFAULT 'Em análise',
  "reviewFeedback" VARCHAR(1000) NOT NULL DEFAULT '',
  "reviewedBy" VARCHAR(254),
  "reviewedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "vip_photos_verification_status" ON "VipPhotos" ("verificationId", "status");
CREATE INDEX IF NOT EXISTS "vip_photos_createdAt" ON "VipPhotos" ("createdAt");

DO $$ BEGIN
  CREATE TYPE "enum_VipPurchases_status" AS ENUM ('Pendente', 'Pago', 'Cancelado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS "VipPurchases" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "verificationId" UUID NOT NULL REFERENCES "Verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "buyerEmail" VARCHAR(254) NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "photoIds" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" "enum_VipPurchases_status" NOT NULL DEFAULT 'Pendente',
  "txid" VARCHAR(30) NOT NULL UNIQUE,
  "pixCopiaECola" TEXT NOT NULL,
  "qrCode" TEXT NOT NULL,
  "accessTokenHash" VARCHAR(64) NOT NULL,
  "paidAt" TIMESTAMP WITH TIME ZONE,
  "paidBy" VARCHAR(254),
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "vip_purchases_verification_status" ON "VipPurchases" ("verificationId", "status");
CREATE INDEX IF NOT EXISTS "vip_purchases_buyer_email" ON "VipPurchases" ("buyerEmail");
CREATE INDEX IF NOT EXISTS "vip_purchases_created_at" ON "VipPurchases" ("createdAt");

DO $$ BEGIN
  CREATE TYPE "enum_VipBuyerVerifications_status" AS ENUM ('Em análise', 'Aprovada', 'Reprovada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS "VipBuyerVerifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "buyerName" VARCHAR(100) NOT NULL,
  "buyerEmail" VARCHAR(254) NOT NULL,
  "documentImage" TEXT,
  "selfieImage" TEXT,
  "accessTokenHash" VARCHAR(64) NOT NULL UNIQUE,
  "status" "enum_VipBuyerVerifications_status" NOT NULL DEFAULT 'Em análise',
  "ageVerifiedAt" TIMESTAMP WITH TIME ZONE,
  "reviewedAt" TIMESTAMP WITH TIME ZONE,
  "reviewedBy" VARCHAR(254),
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "vip_buyer_verifications_email" ON "VipBuyerVerifications" ("buyerEmail");
CREATE INDEX IF NOT EXISTS "vip_buyer_verifications_status" ON "VipBuyerVerifications" ("status");
CREATE INDEX IF NOT EXISTS "vip_buyer_verifications_created_at" ON "VipBuyerVerifications" ("createdAt");

DO $$ BEGIN
  CREATE TYPE "enum_PrivacyRequests_requestType" AS ENUM ('Acesso', 'Correção', 'Eliminação ou bloqueio', 'Outra');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "enum_PrivacyRequests_status" AS ENUM ('Recebida', 'Em análise', 'Aguardando confirmação', 'Atendida', 'Não atendida');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS "PrivacyRequests" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" VARCHAR(254) NOT NULL,
  "requestType" "enum_PrivacyRequests_requestType" NOT NULL,
  "details" VARCHAR(1500) NOT NULL,
  "status" "enum_PrivacyRequests_status" NOT NULL DEFAULT 'Recebida',
  "responseSummary" VARCHAR(1500) NOT NULL DEFAULT '',
  "handledBy" VARCHAR(254),
  "handledAt" TIMESTAMP WITH TIME ZONE,
  "identityConfirmedAt" TIMESTAMP WITH TIME ZONE,
  "identityConfirmedBy" VARCHAR(254),
  "closedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "privacy_requests_status" ON "PrivacyRequests" ("status");
CREATE INDEX IF NOT EXISTS "privacy_requests_email" ON "PrivacyRequests" ("email");
CREATE INDEX IF NOT EXISTS "privacy_requests_createdAt" ON "PrivacyRequests" ("createdAt");
