import dotenv from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Sequelize } from 'sequelize'
import { defineModels } from './models/index.mjs'
import { createApp } from './app.mjs'

const backEndRoot = dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: resolve(backEndRoot, '.env.local'), override: false })
dotenv.config({ path: resolve(backEndRoot, '.env'), override: false })

const config = {
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:admin@127.0.0.1:5432/fogo_paixao',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  databasePoolMax: Math.min(50, Math.max(1, Number.parseInt(process.env.DATABASE_POOL_MAX || '10', 10) || 10)),
  databasePoolMin: Math.min(Math.min(50, Math.max(1, Number.parseInt(process.env.DATABASE_POOL_MAX || '10', 10) || 10)), 10, Math.max(0, Number.parseInt(process.env.DATABASE_POOL_MIN || '0', 10) || 0)),
  databasePoolAcquireMs: Math.min(120000, Math.max(1000, Number.parseInt(process.env.DATABASE_POOL_ACQUIRE_MS || '30000', 10) || 30000)),
  trustProxyHops: Math.min(5, Math.max(0, Number.parseInt(process.env.TRUST_PROXY_HOPS || '0', 10) || 0)),
  apiRateLimitPerMinute: Math.min(5000, Math.max(30, Number.parseInt(process.env.API_RATE_LIMIT_PER_MINUTE || '300', 10) || 300)),
  dataEncryptionKey: /^[a-f\d]{64}$/i.test(process.env.DATA_ENCRYPTION_KEY || '') ? process.env.DATA_ENCRYPTION_KEY : '',
  identityMediaRetentionDays: Math.min(365, Math.max(1, Number.parseInt(process.env.IDENTITY_MEDIA_RETENTION_DAYS || '30', 10) || 30)),
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH || '',
  publicBusinessName: process.env.PUBLIC_BUSINESS_NAME || '',
  publicBusinessDocument: process.env.PUBLIC_BUSINESS_DOCUMENT || '',
  publicBusinessAddress: process.env.PUBLIC_BUSINESS_ADDRESS || '',
  publicPrivacyEmail: process.env.PUBLIC_PRIVACY_EMAIL || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: process.env.SMTP_PORT || '587',
  smtpSecure: process.env.SMTP_SECURE || 'false',
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || process.env.SMTP_PASS || '',
  smtpRequireTls: process.env.SMTP_REQUIRE_TLS || 'true',
  smtpRejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED || 'true',
  smtpConnectionTimeout: process.env.SMTP_CONNECTION_TIMEOUT || '10000',
  smtpGreetingTimeout: process.env.SMTP_GREETING_TIMEOUT || '10000',
  smtpSocketTimeout: process.env.SMTP_SOCKET_TIMEOUT || '10000',
  mailFrom: process.env.MAIL_FROM || process.env.SMTP_FROM || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  pixKey: process.env.PIX_KEY || '',
  pixMerchantName: process.env.PIX_MERCHANT_NAME || '',
  pixMerchantCity: process.env.PIX_MERCHANT_CITY || '',
  adPublicationPrice: Number(process.env.AD_PUBLICATION_PRICE_BRL || '29.90'),
  adPublicationDiscountPercent: Number(process.env.AD_PUBLICATION_DISCOUNT_PERCENT || '33.45'),
  adPublicationDiscountLabel: process.env.AD_PUBLICATION_DISCOUNT_LABEL || 'preço de lançamento',
  profileHighlightPriceBrl: Number(process.env.PROFILE_HIGHLIGHT_PRICE_BRL || '9.90'),
  profileHighlightDurationDays: Math.min(30, Math.max(1, Number.parseInt(process.env.PROFILE_HIGHLIGHT_DURATION_DAYS || '7', 10) || 7)),
  appOrigin: process.env.APP_ORIGIN || '',
  vitePort: process.env.VITE_PORT || '5173',
  nodeEnv: process.env.NODE_ENV || 'development',
  serveClient: process.env.SERVE_CLIENT || 'true',
  ageVerificationDevBypass: process.env.AGE_VERIFICATION_DEV_BYPASS === 'true'
}

if (config.ageVerificationDevBypass && config.nodeEnv !== 'production') {
  console.warn('AGE VERIFICATION BYPASS: ambiente local de desenvolvimento, nunca usar em produção.')
}

if (!/^[a-f\d]{64}$/i.test(config.dataEncryptionKey)) {
  console.warn('DATA_ENCRYPTION_KEY ausente/inválida: o envio de documentos foi desativado até configurar uma chave de 32 bytes em hexadecimal.')
}

const sequelize = new Sequelize(config.databaseUrl, {
  dialect: 'postgres',
  logging: process.env.SQL_LOG === 'true' ? console.log : false,
  pool: { max: config.databasePoolMax, min: config.databasePoolMin, acquire: config.databasePoolAcquireMs, idle: 10_000 },
  dialectOptions: config.databaseSsl ? { ssl: { require: true, rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } } : {}
})
const models = defineModels(sequelize)
const app = createApp({ sequelize, models, config })
const port = Number(process.env.API_PORT || 4174)
const host = process.env.API_HOST || '127.0.0.1'

try {
  await sequelize.authenticate()
  if (process.env.DB_SYNC !== 'false') await sequelize.sync()
  // sync() creates missing tables, but does not add columns to existing tables.
  // Keep verification and retention migrations in the API startup path so an
  // older database is ready before requests are accepted.
  const verificationColumns = await sequelize.getQueryInterface().describeTable('Verifications')
  for (const [name, type] of [
    ['whatsapp', Sequelize.STRING(20)],
    ['emailVerifiedAt', Sequelize.DATE],
    ['emailVerificationMethod', Sequelize.STRING(20)],
    ['identityVerifiedAt', Sequelize.DATE],
    ['ageVerifiedAt', Sequelize.DATE],
    ['selfieCapturedAt', Sequelize.DATE],
    ['selfieRetentionExpiresAt', Sequelize.DATE],
    ['mediaPurgedAt', Sequelize.DATE]
  ]) {
    if (!verificationColumns[name]) {
      await sequelize.getQueryInterface().addColumn('Verifications', name, { type, allowNull: true })
    }
  }
  if (verificationColumns.documentImage?.allowNull === false) await sequelize.getQueryInterface().changeColumn('Verifications', 'documentImage', { type: Sequelize.TEXT, allowNull: true })
  if (verificationColumns.selfieImage?.allowNull === false) await sequelize.getQueryInterface().changeColumn('Verifications', 'selfieImage', { type: Sequelize.TEXT, allowNull: true })
  const vipPhotoColumns = await sequelize.getQueryInterface().describeTable('VipPhotos')
  for (const [name, type] of [['rightsAcceptedAt', Sequelize.DATE], ['rightsPolicyVersion', Sequelize.STRING(40)], ['rightsDeclaration', Sequelize.STRING(500)], ['imageSha256', Sequelize.STRING(64)]]) {
    if (!vipPhotoColumns[name]) await sequelize.getQueryInterface().addColumn('VipPhotos', name, { type, allowNull: true })
  }
  await models.PrivacyRequest.sync()
  await models.AdvertiserSignupChallenge.sync()
  const passwordResetColumns = await sequelize.getQueryInterface().describeTable('PasswordResets')
  if (!passwordResetColumns.attempts) await sequelize.getQueryInterface().addColumn('PasswordResets', 'attempts', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 })
  if (!passwordResetColumns.purpose) await sequelize.getQueryInterface().addColumn('PasswordResets', 'purpose', { type: Sequelize.STRING(30), allowNull: false, defaultValue: 'password-reset' })
  app.locals.startIdentityMediaRetention?.()
  const server = app.listen(port, host, () => console.log(`Express API listening at http://${host}:${port}`))
  let shuttingDown = false
  const shutdown = signal => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`${signal}: closing API`)
    const forceExit = setTimeout(() => {
      server.closeAllConnections?.()
      process.exit(1)
    }, 10_000)
    server.close(async error => {
      clearTimeout(forceExit)
      try {
        await sequelize.close()
        process.exit(error ? 1 : 0)
      } catch (closeError) {
        console.error('Could not close database cleanly:', closeError.message)
        process.exit(1)
      }
    })
    server.closeIdleConnections?.()
  }
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
} catch (error) {
  console.error('Could not start the API:', error.message)
  await sequelize.close()
  process.exit(1)
}
