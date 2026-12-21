import dotenv from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Sequelize } from 'sequelize'
import { defineModels } from './models/index.mjs'

const backEndRoot = dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: resolve(backEndRoot, '.env.local'), override: false })
dotenv.config({ path: resolve(backEndRoot, '.env'), override: false })
const sequelize = new Sequelize(process.env.DATABASE_URL || 'postgres://postgres:admin@127.0.0.1:5432/fogo_paixao', {
  dialect: 'postgres', logging: process.env.SQL_LOG === 'true' ? console.log : false,
  dialectOptions: process.env.DATABASE_SSL === 'true' ? { ssl: { require: true, rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } } : {}
})
defineModels(sequelize)
try {
  await sequelize.authenticate()
  await sequelize.sync()
  const verificationColumns = await sequelize.getQueryInterface().describeTable('Verifications')
  if (!verificationColumns.whatsapp) {
    await sequelize.getQueryInterface().addColumn('Verifications', 'whatsapp', { type: Sequelize.STRING(20), allowNull: true })
  }
  if (!verificationColumns.identityVerifiedAt) {
    await sequelize.getQueryInterface().addColumn('Verifications', 'identityVerifiedAt', { type: Sequelize.DATE, allowNull: true })
  }
  if (!verificationColumns.ageVerifiedAt) {
    await sequelize.getQueryInterface().addColumn('Verifications', 'ageVerifiedAt', { type: Sequelize.DATE, allowNull: true })
  }
  if (verificationColumns.documentImage?.allowNull === false) await sequelize.getQueryInterface().changeColumn('Verifications', 'documentImage', { type: Sequelize.TEXT, allowNull: true })
  if (verificationColumns.selfieImage?.allowNull === false) await sequelize.getQueryInterface().changeColumn('Verifications', 'selfieImage', { type: Sequelize.TEXT, allowNull: true })
  for (const column of ['selfieCapturedAt', 'selfieRetentionExpiresAt', 'mediaPurgedAt']) {
    if (!verificationColumns[column]) await sequelize.getQueryInterface().addColumn('Verifications', column, { type: Sequelize.DATE, allowNull: true })
  }
  const vipPhotoColumns = await sequelize.getQueryInterface().describeTable('VipPhotos')
  for (const [name, type] of [['rightsAcceptedAt', Sequelize.DATE], ['rightsPolicyVersion', Sequelize.STRING(40)], ['rightsDeclaration', Sequelize.STRING(500)], ['imageSha256', Sequelize.STRING(64)]]) {
    if (!vipPhotoColumns[name]) await sequelize.getQueryInterface().addColumn('VipPhotos', name, { type, allowNull: true })
  }
  const vipPurchaseColumns = await sequelize.getQueryInterface().describeTable('VipPurchases')
  if (!vipPurchaseColumns.photoIds) await sequelize.getQueryInterface().addColumn('VipPurchases', 'photoIds', { type: Sequelize.JSONB, allowNull: false, defaultValue: [] })
  await sequelize.models.PrivacyRequest.sync()
  console.log('PostgreSQL schema is ready.')
} catch (error) {
  console.error('Could not prepare the PostgreSQL schema:', error.message)
  process.exitCode = 1
} finally { await sequelize.close() }
