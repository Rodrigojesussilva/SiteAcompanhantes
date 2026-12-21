import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual, createCipheriv, createDecipheriv, hkdfSync } from 'node:crypto'
import { Op } from 'sequelize'
import bcrypt from 'bcryptjs'
import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import nodemailer from 'nodemailer'
import { createStaticPix, hasError } from 'pix-utils'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHealthRoutes } from './routes/health.routes.mjs'

const sessionCookieNames = { admin: 'site_admin_session', advertiser: 'site_session' }
const sessionDuration = 7 * 24 * 60 * 60 * 1000
const adminSessionDuration = 2 * 60 * 60 * 1000
const invitationDuration = 24 * 60 * 60 * 1000
const verificationStatus = ['Em análise', 'Aprovada', 'Reprovada']
const reportStatus = ['Recebida', 'Em análise', 'Resolvida']
const reportReasons = ['Suspeita de menoridade', 'Imagem publicada sem autorizaÃ§Ã£o', 'CoerÃ§Ã£o ou exploraÃ§Ã£o', 'Perfil falso ou fotos nÃ£o correspondem', 'Fraude ou informaÃ§Ã£o enganosa', 'Outro problema']
const privacyRequestTypes = ['Acesso', 'CorreÃ§Ã£o', 'EliminaÃ§Ã£o ou bloqueio', 'Outra']
const privacyRequestStatuses = ['Recebida', 'Em análise', 'Aguardando confirmaÃ§Ã£o', 'Atendida', 'NÃ£o atendida']
const photoRightsPolicyVersion = '2026-12-10-v1'
const photoRightsDeclaration = 'Declaro que tenho autorizaÃ§Ã£o para usar estas imagens, que todas as pessoas retratadas sÃ£o adultas e consentiram com a publicaÃ§Ã£o e que nÃ£o envio conteÃºdo Ã­ntimo sem consentimento.'
const priority = reason => reportReasons.indexOf(reason) < 0 ? 99 : reportReasons.indexOf(reason)
const hash = value => createHash('sha256').update(value).digest('hex')
const localSlug = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const xmlEscape = value => String(value).replace(/[<>&"']/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character])
const htmlEscape = value => String(value).replace(/[<>&"']/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[character])
const safeVerification = (row, includePrivate = false) => {
  const data = row.toJSON()
  delete data.passwordHash
  delete data.invitationTokenHash
  delete data.invitationTokenEncrypted
  delete data.documentImage
  delete data.selfieImage
  if (data.profile) {
    const { vipPhotos: _vipPhotos, privatePhotos: _privatePhotos, vipPhotoUrls: _vipPhotoUrls, ...safeProfile } = data.profile
    data.profile = safeProfile
  }
  if (!includePrivate) {
    delete data.email
    delete data.whatsapp
    delete data.documentImage
    delete data.selfieImage
    delete data.invitationExpiresAt
  }
  return data
}
const encryptImage = (value, key) => {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return `${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${encrypted.toString('base64')}`
}
const decryptImage = (value, key) => {
  const [iv, tag, body] = value.split('.')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'))
  decipher.setAuthTag(Buffer.from(tag, 'hex'))
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8')
}
const privateImageResponse = (res, imageDataUrl, mimeType) => {
  const encoded = imageDataUrl.slice(imageDataUrl.indexOf(',') + 1)
  const image = Buffer.from(encoded, 'base64')
  res.status(200)
  res.set({ 'Content-Type': mimeType, 'Content-Length': String(image.length), 'Cache-Control': 'private, no-store, max-age=0', Pragma: 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-site', 'Referrer-Policy': 'no-referrer', 'Content-Disposition': 'inline' })
  res.end(image)
}
const validEmail = value => typeof value === 'string' && value.length <= 254 && /^\S+@\S+\.\S+$/.test(value)
const validImage = value => typeof value === 'string' && value.length <= 4_000_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
const repairPortugueseMojibake = value => String(value).replace(/[ÃÂ][\u0080-\u00bf]/g, pair => {
  const prefix = pair[0] === 'Ã' ? 0xc3 : 0xc2
  return Buffer.from([prefix, pair.charCodeAt(1)]).toString('utf8')
})
const publicError = (res, status, message) => {
  const code = ({ 400: 'VALIDATION_ERROR', 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 413: 'PAYLOAD_TOO_LARGE', 429: 'RATE_LIMITED', 503: 'SERVICE_UNAVAILABLE' })[status] || 'INTERNAL_ERROR'
  return res.status(status).json({ error: { code, message: repairPortugueseMojibake(message) } })
}
const verifyAdminPassword = async (password, passwordHash) => {
  if (/^\$2[aby]\$/.test(passwordHash)) return bcrypt.compare(password, passwordHash)
  const [scheme, salt, expected] = String(passwordHash || '').split('$')
  if (scheme !== 'scrypt' || !salt || !expected) return false
  const actual = scryptSync(password, Buffer.from(salt, 'base64'), 64)
  const expectedBytes = Buffer.from(expected, 'base64')
  return actual.length === expectedBytes.length && timingSafeEqual(actual, expectedBytes)
}

export const createApp = ({ sequelize, models, config }) => {
  const { Verification, Report, Metric, MetricDaily, Session, PasswordReset, AdvertiserSignupChallenge, VipPhoto, VipPurchase, VipBuyerVerification, PrivacyRequest, OfflineSubmission } = models
  const app = express()
  if (OfflineSubmission) {
    const offlineSubmissionCleanup = setInterval(() => {
      void OfflineSubmission.destroy({ where: { expiresAt: { [Op.lte]: new Date() } } }).catch(error => console.error('Could not clean expired offline submission keys:', error.message))
    }, 60 * 60 * 1000)
    offlineSubmissionCleanup.unref?.()
  }
  const encryptionKey = config.dataEncryptionKey ? Buffer.from(config.dataEncryptionKey, 'hex') : null
  const vipPhotoEncryptionKey = encryptionKey ? Buffer.from(hkdfSync('sha256', encryptionKey, Buffer.from('fogo-paixao-private-media-v1'), Buffer.from('vip-photo-aes-256-gcm'), 32)) : null
  const publicationPrice = Math.max(0.01, Number(config.adPublicationPrice) || 29.9)
  const configuredDiscount = config.adPublicationDiscountPercent === undefined ? 33.45 : Number(config.adPublicationDiscountPercent)
  const campaignDiscountPercent = Math.min(100, Math.max(0, Number.isFinite(configuredDiscount) ? configuredDiscount : 33.45))
  const campaignDiscountLabel = config.adPublicationDiscountLabel || 'preÃ§o de lanÃ§amento'
  const profileHighlightPriceBrl = Math.max(0.01, Number(config.profileHighlightPriceBrl) || 9.9)
  const profileHighlightDurationDays = Math.min(30, Math.max(1, Number(config.profileHighlightDurationDays) || 7))
  const getBillingSettings = async () => ({ basePriceBrl: publicationPrice, freePublications: 0, campaignDiscountPercent, campaignDiscountLabel, chargesEnabled: true, profileHighlightPriceBrl, profileHighlightDurationDays })
  const createPublicationPayment = async (settings) => {
    const baseAmount = Number(settings.basePriceBrl)
    const campaignDiscountPercent = Number(settings.campaignDiscountPercent) || 0
    const amount = Math.round(baseAmount * (1 - campaignDiscountPercent / 100) * 100) / 100
    if (!config.pixKey || !config.pixMerchantName || !config.pixMerchantCity || !Number.isFinite(amount)) {
      throw new Error('CobranÃ§a Pix nÃ£o configurada no servidor.')
    }
    const txid = `FP${randomBytes(11).toString('hex').toUpperCase()}`
    const pix = createStaticPix({
      merchantName: config.pixMerchantName,
      merchantCity: config.pixMerchantCity,
      pixKey: config.pixKey,
      infoAdicional: 'Publicacao Fogo e Paixao',
      transactionAmount: amount,
      txid,
      isTransactionUnique: true
    })
    if (hasError(pix)) throw new Error('NÃ£o foi possÃ­vel montar a cobranÃ§a Pix.')
    return {
      status: 'Pendente',
      amount,
      baseAmount,
      campaignDiscountPercent,
      campaignDiscountLabel: settings.campaignDiscountLabel || '',
      txid,
      pixCopiaECola: pix.toBRCode(),
      qrCode: await pix.toImage(),
      createdAt: new Date().toISOString()
    }
  }
  const createVipPix = async amount => {
    if (!config.pixKey || !config.pixMerchantName || !config.pixMerchantCity || !Number.isFinite(amount)) throw new Error('CobranÃ§a Pix nÃ£o configurada no servidor.')
    const txid = `VIP${randomBytes(10).toString('hex').toUpperCase()}`
    const pix = createStaticPix({ merchantName: config.pixMerchantName, merchantCity: config.pixMerchantCity, pixKey: config.pixKey, infoAdicional: 'Conteudo VIP Fogo e Paixao', transactionAmount: amount, txid, isTransactionUnique: true })
    if (hasError(pix)) throw new Error('NÃ£o foi possÃ­vel montar a cobranÃ§a Pix.')
    return { txid, pixCopiaECola: pix.toBRCode(), qrCode: await pix.toImage() }
  }
  const mailer = config.smtpHost ? nodemailer.createTransport({
    host: config.smtpHost, port: Number(config.smtpPort || 587), secure: config.smtpSecure === 'true',
    auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPassword } : undefined,
    requireTLS: config.smtpRequireTls === 'true',
    tls: { rejectUnauthorized: config.smtpRejectUnauthorized !== 'false' },
    connectionTimeout: Number(config.smtpConnectionTimeout || 10000),
    greetingTimeout: Number(config.smtpGreetingTimeout || 10000),
    socketTimeout: Number(config.smtpSocketTimeout || 10000)
  }) : null
  const smtpReady = Boolean(mailer && config.smtpUser && config.smtpPassword && config.mailFrom)
  const senderAddress = config.mailFrom?.match(/<([^>]+)>/)?.[1]?.trim() || config.mailFrom
  const brandedMailFrom = `"Fogo & Paixão" <${senderAddress}>`
  const sendCodeEmail = ({ to, subject, heading, introduction, code, expiryMinutes, ignoreText }) => mailer.sendMail({
    from: brandedMailFrom,
    to,
    subject,
    text: `Fogo & Paixão\n\n${heading}\n\n${introduction}\n\n${code}\n\nEste código expira em ${expiryMinutes} minutos e pode ser usado uma única vez. ${ignoreText}\n\nFogo & Paixão`,
    html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="margin:0;padding:32px 12px;background:#f7f1ed;font-family:Arial,Helvetica,sans-serif;color:#35252a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffaf7;border:1px solid #eadbd5;border-radius:12px;overflow:hidden"><tr><td style="padding:22px 30px;background:#67152f;color:#fff8f3;font-size:17px;font-weight:bold;letter-spacing:.4px">Fogo &amp; Paixão</td></tr><tr><td style="padding:30px"><h1 style="margin:0 0 16px;font-size:23px;color:#482431">${heading}</h1><p style="margin:0 0 22px;font-size:15px;line-height:1.65">${introduction}</p><div style="padding:18px;background:#f8e9e9;border:1px solid #efd2d7;border-radius:8px;text-align:center;color:#9e263f;font-size:32px;font-weight:bold;letter-spacing:8px">${code}</div><p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#64565a">Este código expira em ${expiryMinutes} minutos e pode ser usado uma única vez. ${ignoreText}</p></td></tr><tr><td style="padding:18px 30px;border-top:1px solid #eadbd5;color:#83767a;font-size:12px">Fogo &amp; Paixão · Segurança da sua conta</td></tr></table></td></tr></table></body></html>`
  })

  app.disable('x-powered-by')
  app.set('trust proxy', Math.max(0, Number(config.trustProxyHops) || 0))
  app.use(helmet({ contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://accounts.google.com'], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'], imgSrc: ["'self'", 'data:', 'https://images.unsplash.com'],
    connectSrc: ["'self'", 'https://accounts.google.com'], frameSrc: ['https://accounts.google.com'], objectSrc: ["'none'"], frameAncestors: ["'none'"]
  } } }))
  app.use('/api/', (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
    const origin = req.get('origin')
    if (!origin) return next()
    const allowed = new Set([config.appOrigin, `http://localhost:${config.vitePort || 5173}`, `http://127.0.0.1:${config.vitePort || 5173}`].filter(Boolean))
    if (!allowed.has(origin)) return publicError(res, 403, 'Origem nÃ£o permitida.')
    next()
  })
  app.use('/api/', async (req, res, next) => {
    const key = String(req.get('x-offline-submission-id') || '')
    const pathName = req.originalUrl.split('?')[0]
    const eligible = new Set(['/api/verifications', '/api/visitor/age-verification', '/api/privacy/requests', '/api/reports', '/api/advertiser/profile', '/api/advertiser/identity/selfie', '/api/advertiser/vip-photos'])
    if (!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(key) || !eligible.has(pathName) || !['POST', 'PUT'].includes(req.method)) return next()
    try {
      const fingerprint = hash(`${req.method}\n${pathName}\n${JSON.stringify(req.body || {})}`)
      const existing = await OfflineSubmission.findByPk(key)
      if (existing && new Date(existing.expiresAt).getTime() > Date.now()) {
        if (existing.fingerprint !== fingerprint) return publicError(res, 409, 'Este envio offline já foi usado para outros dados.')
        return res.status(existing.responseStatus).json(existing.responseBody)
      }
      if (existing) await existing.destroy()
      const sendJson = res.json.bind(res)
      let captured = false
      res.json = body => {
        if (captured || res.statusCode < 200 || res.statusCode >= 300) return sendJson(body)
        captured = true
        return OfflineSubmission.create({ id: key, fingerprint, responseStatus: res.statusCode, responseBody: body, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) })
          .then(() => sendJson(body))
          .catch(error => next(error))
      }
      next()
    } catch (error) { next(error) }
  })
  const rateLimitHandler = (_req, res) => publicError(res, 429, 'Muitas solicitaÃ§Ãµes. Aguarde e tente novamente.')
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler })
  const submitLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler })
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: Math.max(30, Number(config.apiRateLimitPerMinute) || 300),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.setHeader('Retry-After', '60')
      return publicError(res, 429, 'Muitas solicitaÃ§Ãµes. Aguarde um minuto e tente novamente.')
    }
  })
  app.use('/api', (req, res, next) => req.path === '/health' || req.path.startsWith('/health/') ? next() : apiLimiter(req, res, next))
  app.use(express.json({ limit: '40mb', type: 'application/json' }))

  const sessionFor = async (req, userType) => {
    const token = req.cookies?.[sessionCookieNames[userType]]
    if (!token) return null
    const session = await Session.findByPk(hash(token))
    const adminSessionExpired = session?.userType === 'admin' && Date.now() - new Date(session.createdAt).getTime() >= adminSessionDuration
    if (!session || session.expiresAt <= new Date() || adminSessionExpired) {
      if (session) await session.destroy()
      return null
    }
    return session
  }
  const requireSession = type => async (req, res, next) => {
    try {
      const session = await sessionFor(req, type)
      if (!session || session.userType !== type) return publicError(res, 401, 'SessÃ£o expirada. Entre novamente.')
      req.siteSession = session
      next()
    } catch (error) { next(error) }
  }
  const setSession = async (res, values) => {
    const token = randomBytes(32).toString('base64url')
    const duration = values.userType === 'admin' ? adminSessionDuration : sessionDuration
    await Session.create({ tokenHash: hash(token), ...values, expiresAt: new Date(Date.now() + duration) })
    res.cookie(sessionCookieNames[values.userType], token, { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'strict', path: '/', maxAge: duration })
  }
  const clearSession = async (req, res, userType) => {
    const cookieName = sessionCookieNames[userType]
    const token = req.cookies?.[cookieName]
    if (token) await Session.destroy({ where: { tokenHash: hash(token) } })
    res.clearCookie(cookieName, { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'strict', path: '/' })
  }

  // Express's JSON parser has no cookie dependency; parse only the signed-by-randomness session cookie.
  app.use((req, _res, next) => {
    const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(item => {
      const at = item.indexOf('=')
      return at < 0 ? [] : [item.slice(0, at).trim(), decodeURIComponent(item.slice(at + 1).trim())]
    }).filter(pair => pair.length === 2))
    req.cookies = cookies
    next()
  })

  app.use('/api', createHealthRoutes(sequelize))
  // Keep user-facing profile and advertiser routes closed until a visitor has
  // passed the separate manual age review. Checking only the UI is not enough:
  // protected APIs also validate the HttpOnly age-verification cookie.
  app.use('/api', async (req, res, next) => {
    const pathname = req.originalUrl.split('?')[0]
    if (pathname.startsWith('/api/admin/') || pathname.startsWith('/api/advertiser/')) {
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache', 'Referrer-Policy': 'no-referrer' })
    }
    const requiresAgeProof = pathname === '/api/profiles'
      || pathname.startsWith('/api/vip-purchases')
      || /^\/api\/profiles\/[^/]+(?:\/|$)/.test(pathname)
      || pathname === '/api/verifications'
      || pathname === '/api/advertiser'
      || pathname.startsWith('/api/advertiser/')
      || /^\/api\/profiles\/[^/]+\/metrics\//.test(pathname)
    const localTestBypass = config.ageVerificationDevBypass === true && config.nodeEnv !== 'production'
    const canSubmitManualAgeProof = pathname === '/api/visitor/age-verification'
    if (localTestBypass || !requiresAgeProof || canSubmitManualAgeProof) return next()
    res.set({ 'Cache-Control': 'no-store', 'Pragma': 'no-cache' })
    try {
      const token = String(req.cookies?.visitor_age || '')
      const verifiedVisitor = token && await VipBuyerVerification.findOne({ where: { accessTokenHash: hash(token), status: 'Aprovada', ageVerifiedAt: { [Op.ne]: null } } })
      if (!verifiedVisitor) return publicError(res, 403, 'Acesso restrito: conclua a verificaÃ§Ã£o manual de idade e aguarde a aprovacao da equipe.')
      req.verifiedVisitor = verifiedVisitor
      return next()
    } catch (error) { return next(error) }
  })
  app.post('/api/visitor/age-verification', submitLimiter, async (req, res, next) => {
    try {
      if (!encryptionKey) return publicError(res, 503, 'A verificaÃ§Ã£o segura ainda nÃ£o estÃ¡ configurada.')
      const { name, email, documentImage, selfieImage } = req.body || {}
      if (String(name || '').trim().length < 2 || String(name).length > 100 || !validEmail(email) || !validImage(documentImage) || !validImage(selfieImage)) return publicError(res, 400, 'Informe nome, e-mail e envie documento e selfie vÃ¡lidos (JPEG, PNG ou WebP, atÃ© 3 MB cada).')
      const token = randomBytes(32).toString('base64url')
      const verification = await VipBuyerVerification.create({ buyerName: String(name).trim(), buyerEmail: email.trim().toLowerCase(), documentImage: encryptImage(documentImage, encryptionKey), selfieImage: encryptImage(selfieImage, encryptionKey), accessTokenHash: hash(token) })
      res.cookie('visitor_age', token, { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'strict', path: '/', maxAge: 365 * 24 * 60 * 60 * 1000 })
      res.status(201).json({ verification: { id: verification.id, status: verification.status } })
    } catch (error) { next(error) }
  })
  app.get('/api/visitor/age-verification', async (req, res, next) => {
    try {
      const token = String(req.cookies?.visitor_age || '')
      if (!token) return publicError(res, 401, 'Envie o cÃ³digo desta verificaÃ§Ã£o.')
      const verification = await VipBuyerVerification.findOne({ where: { accessTokenHash: hash(token) } })
      if (!verification) return publicError(res, 404, 'VerificaÃ§Ã£o nÃ£o encontrada.')
      res.set({ 'Cache-Control': 'no-store', 'Pragma': 'no-cache' })
      res.json({ verification: { id: verification.id, status: verification.status, ageVerifiedAt: verification.ageVerifiedAt } })
    } catch (error) { next(error) }
  })
  app.get('/api/profiles', async (_req, res, next) => {
    try {
      const records = await Verification.findAll({ where: { status: 'Aprovada' }, order: [['createdAt', 'DESC']] })
      const visible = records.filter(row => row.profile?.status === 'Aprovado' && (!row.profile.publishedUntil || Date.parse(row.profile.publishedUntil) > Date.now()))
      const profiles = await Promise.all(visible.map(async row => {
        const { reviewFeedback: _feedback, payment: _payment, publicationCount: _publicationCount, vipPhotos: _vipPhotos, privatePhotos: _privatePhotos, vipPhotoUrls: _vipPhotoUrls, photoRightsAcceptances: _photoRightsAcceptances, moderationPreviousStatus: _moderationPreviousStatus, moderationSuspendedAt: _moderationSuspendedAt, moderationSuspendedBy: _moderationSuspendedBy, moderationReportId: _moderationReportId, moderationRestoredAt: _moderationRestoredAt, moderationRestoredBy: _moderationRestoredBy, moderationHistory: _moderationHistory, draftProfile: _draftProfile, featuredPromotion, ...profile } = row.profile
        const vipPhotoCount = await VipPhoto.count({ where: { verificationId: row.id, status: 'Aprovada' } })
        const featuredActive = featuredPromotion?.status === 'Pago' && Date.parse(featuredPromotion.featuredUntil || '') > Date.now()
        const publicState = String(row.city || '').split(' · ')[1]?.slice(0, 2) || ''
        return { id: row.id, status: row.status, profile: { ...profile, publicState, featuredActive, ...(featuredActive ? { featuredSince: featuredPromotion.paidAt || featuredPromotion.requestedAt } : {}), vipPhotoCount, vipBundlePrice: Number(profile.vipBundlePrice) || (vipPhotoCount > 0 ? 14.9 : null), identityVerifiedAt: row.identityVerifiedAt, ageVerifiedAt: row.ageVerifiedAt } }
      }))
      profiles.sort((a, b) => Number(b.profile.featuredActive) - Number(a.profile.featuredActive) || Date.parse(b.profile.updatedAt || '') - Date.parse(a.profile.updatedAt || ''))
      res.json({ profiles })
    } catch (error) { next(error) }
  })
  app.post('/api/profiles/:id/vip-purchases', submitLimiter, async (req, res, next) => {
    try {
      const visitor = req.verifiedVisitor
      if (!visitor) return publicError(res, 403, 'A verificaÃ§Ã£o manual de idade aprovada Ã© obrigatÃ³ria.')
      const advertiser = await Verification.findOne({ where: { id: req.params.id, status: 'Aprovada' } })
      if (!advertiser?.profile || advertiser.profile.status !== 'Aprovado' || (advertiser.profile.publishedUntil && Date.parse(advertiser.profile.publishedUntil) <= Date.now())) return publicError(res, 404, 'AnÃºncio nÃ£o encontrado ou indisponÃ­vel.')
      const configuredAmount = Number(advertiser.profile.vipBundlePrice)
      const approvedPhotos = await VipPhoto.findAll({ where: { verificationId: advertiser.id, status: 'Aprovada' }, attributes: ['id'], order: [['createdAt', 'ASC']] })
      const amount = configuredAmount > 0 ? configuredAmount : approvedPhotos.length > 0 ? 14.9 : 0
      if (!Number.isFinite(amount) || amount < 1 || amount > 5000 || !approvedPhotos.length) return publicError(res, 409, 'Este perfil ainda nÃ£o oferece um pacote de fotos VIP aprovado.')
      const pix = await createVipPix(amount)
      const accessToken = randomBytes(32).toString('base64url')
      const purchase = await VipPurchase.create({ verificationId: advertiser.id, buyerEmail: visitor.buyerEmail, amount, photoIds: approvedPhotos.map(photo => photo.id), status: 'Pendente', ...pix, accessTokenHash: hash(accessToken) })
      res.cookie(`vip_purchase_${purchase.id}`, accessToken, { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'strict', path: `/api/vip-purchases/${purchase.id}`, maxAge: 10 * 365 * 24 * 60 * 60 * 1000 })
      res.status(201).json({ purchase: { id: purchase.id, amount: Number(purchase.amount), status: purchase.status, pixCopiaECola: purchase.pixCopiaECola, qrCode: purchase.qrCode, txid: purchase.txid } })
    } catch (error) { next(error) }
  })
  app.get('/api/vip-purchases/:id', async (req, res, next) => {
    try {
      const purchase = await VipPurchase.findByPk(req.params.id)
      const token = purchase && String(req.cookies?.[`vip_purchase_${purchase.id}`] || '')
      if (!purchase || !token || purchase.accessTokenHash !== hash(token)) return publicError(res, 404, 'Compra nÃ£o encontrada.')
      const owner = await Verification.findByPk(purchase.verificationId)
      const profileActive = owner?.status === 'Aprovada' && owner.profile?.status === 'Aprovado' && (!owner.profile.publishedUntil || Date.parse(owner.profile.publishedUntil) > Date.now())
      const photos = purchase.status === 'Pago' && profileActive ? await VipPhoto.findAll({ where: { id: purchase.photoIds || [], verificationId: purchase.verificationId, status: 'Aprovada' }, attributes: ['id', 'mimeType'], order: [['createdAt', 'ASC']] }) : []
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache' })
      res.json({ purchase: { id: purchase.id, status: purchase.status, amount: Number(purchase.amount), paidAt: purchase.paidAt, photos } })
    } catch (error) { next(error) }
  })
  app.get('/api/vip-purchases/:id/photos/:photoId', async (req, res, next) => {
    try {
      const purchase = await VipPurchase.findByPk(req.params.id)
      const token = purchase && String(req.cookies?.[`vip_purchase_${purchase.id}`] || '')
      if (!purchase || purchase.status !== 'Pago' || !token || purchase.accessTokenHash !== hash(token)) return publicError(res, 403, 'Acesso ao conteÃºdo nÃ£o autorizado.')
      const owner = await Verification.findByPk(purchase.verificationId)
      if (owner?.status !== 'Aprovada' || owner.profile?.status !== 'Aprovado' || (owner.profile.publishedUntil && Date.parse(owner.profile.publishedUntil) <= Date.now())) return publicError(res, 404, 'Este conteÃºdo estÃ¡ temporariamente indisponÃ­vel.')
      if (!Array.isArray(purchase.photoIds) || !purchase.photoIds.includes(req.params.photoId)) return publicError(res, 403, 'Esta foto nÃ£o faz parte do pacote comprado.')
      const photo = await VipPhoto.findOne({ where: { id: req.params.photoId, verificationId: purchase.verificationId, status: 'Aprovada' } })
      if (!photo) return publicError(res, 404, 'Foto nÃ£o encontrada.')
      if (!vipPhotoEncryptionKey) return publicError(res, 503, 'Armazenamento protegido indisponÃ­vel.')
      privateImageResponse(res, decryptImage(photo.imageEncrypted, vipPhotoEncryptionKey), photo.mimeType)
    } catch (error) { next(error) }
  })
  app.get('/api/billing/config', async (_req, res, next) => {
    try {
      const settings = await getBillingSettings()
      const basePriceBrl = Number(settings.basePriceBrl)
      res.json({ basePriceBrl, freePublications: settings.freePublications, campaignDiscountPercent: settings.campaignDiscountPercent, campaignDiscountLabel: settings.campaignDiscountLabel, chargesEnabled: settings.chargesEnabled, effectivePriceBrl: Math.max(0.01, Math.round(basePriceBrl * (1 - settings.campaignDiscountPercent / 100) * 100) / 100), profileHighlightPriceBrl: settings.profileHighlightPriceBrl, profileHighlightDurationDays: settings.profileHighlightDurationDays })
    } catch (error) { next(error) }
  })
  app.get('/api/legal/contact', (_req, res) => {
    res.set({ 'Cache-Control': 'public, max-age=300' })
    res.json({ businessName: config.publicBusinessName || '', businessDocument: config.publicBusinessDocument || '', businessAddress: config.publicBusinessAddress || '', privacyEmail: config.publicPrivacyEmail || '' })
  })
  app.post('/api/privacy/requests', submitLimiter, async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase()
      const requestType = req.body?.requestType
      const details = String(req.body?.details || '').trim()
      if (!validEmail(email) || !privacyRequestTypes.includes(requestType) || details.length < 10 || details.length > 1500) return publicError(res, 400, 'Informe um e-mail vÃ¡lido, o tipo do pedido e detalhes objetivos com atÃ© 1.500 caracteres. NÃ£o anexe documentos.')
      const item = await PrivacyRequest.create({ email, requestType, details })
      res.status(201).json({ request: { id: item.id, requestType: item.requestType, status: item.status, createdAt: item.createdAt } })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/privacy/requests', requireSession('admin'), async (_req, res, next) => {
    try {
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', Pragma: 'no-cache' })
      const items = await PrivacyRequest.findAll({ order: [['createdAt', 'ASC']] })
      res.json({ requests: items })
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/privacy/requests/:id', requireSession('admin'), async (req, res, next) => {
    try {
      const status = req.body?.status
      const responseSummary = String(req.body?.responseSummary || '').trim()
      const identityConfirmed = req.body?.identityConfirmed === true
      if (!privacyRequestStatuses.includes(status) || responseSummary.length > 1500) return publicError(res, 400, 'Status ou resumo da resposta invÃ¡lido.')
      const item = await PrivacyRequest.findByPk(req.params.id)
      if (!item) return publicError(res, 404, 'Pedido de privacidade nÃ£o encontrado.')
      if (identityConfirmed) {
        item.identityConfirmedAt = new Date()
        item.identityConfirmedBy = req.siteSession.email
      }
      if (['Atendida', 'NÃ£o atendida'].includes(status) && !item.identityConfirmedAt) return publicError(res, 409, 'Confirme a identidade da pessoa por um canal controlado antes de encerrar o pedido.')
      if (['Atendida', 'NÃ£o atendida', 'Aguardando confirmaÃ§Ã£o'].includes(status) && !responseSummary) return publicError(res, 400, 'Registre um resumo da resposta ou do prÃ³ximo passo.')
      item.status = status
      item.responseSummary = responseSummary
      item.handledBy = req.siteSession.email
      item.handledAt = new Date()
      item.closedAt = ['Atendida', 'NÃ£o atendida'].includes(status) ? new Date() : null
      await item.save()
      res.json({ request: item })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/signup/email/request-code', authLimiter, async (req, res, next) => {
    try {
      if (!smtpReady) return publicError(res, 503, 'ConfirmaÃ§Ã£o por e-mail indisponÃ­vel. Configure o SMTP no servidor.')
      const email = String(req.body?.email || '').trim().toLowerCase()
      if (!validEmail(email)) return publicError(res, 400, 'Informe um e-mail vÃ¡lido.')
      await AdvertiserSignupChallenge.destroy({ where: { [Op.or]: [{ expiresAt: { [Op.lt]: new Date() } }, { signupTokenExpiresAt: { [Op.lt]: new Date() } }, { submittedAt: { [Op.ne]: null } }] } })
      await AdvertiserSignupChallenge.destroy({ where: { email, submittedAt: null } })
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
      const challenge = await AdvertiserSignupChallenge.create({ email, codeHash: hash(code), expiresAt: new Date(Date.now() + 10 * 60 * 1000) })
      try {
        await sendCodeEmail({ to: email, subject: 'Confirme seu e-mail | Fogo & Paixão', heading: 'Confirme seu e-mail', introduction: 'Recebemos um pedido para iniciar seu cadastro de anunciante no Fogo & Paixão. Use o código abaixo para confirmar seu e-mail e continuar.', code, expiryMinutes: 10, ignoreText: 'Se você não iniciou este cadastro, ignore esta mensagem.' })
      } catch (error) {
        await challenge.destroy()
        throw error
      }
      res.status(202).json({ challengeId: challenge.id, emailHint: email.replace(/^(.).+(@.*)$/, '$1***$2') })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/signup/email/verify-code', authLimiter, async (req, res, next) => {
    try {
      const challengeId = String(req.body?.challengeId || '')
      const code = String(req.body?.code || '')
      if (!/^[\da-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code)) return publicError(res, 400, 'Informe o cÃ³digo de seis dÃ­gitos enviado por e-mail.')
      const challenge = await AdvertiserSignupChallenge.findOne({ where: { id: challengeId, usedAt: null, expiresAt: { [Op.gt]: new Date() } } })
      if (!challenge || challenge.attempts >= 5) return publicError(res, 400, 'CÃ³digo invÃ¡lido ou expirado. Solicite um novo cÃ³digo.')
      const candidate = Buffer.from(hash(code), 'hex')
      const expected = Buffer.from(challenge.codeHash, 'hex')
      if (!timingSafeEqual(candidate, expected)) {
        challenge.attempts += 1
        if (challenge.attempts >= 5) challenge.usedAt = new Date()
        await challenge.save()
        return publicError(res, 400, 'CÃ³digo invÃ¡lido ou expirado.')
      }
      const signupToken = randomBytes(32).toString('hex')
      challenge.usedAt = new Date()
      challenge.verifiedAt = new Date()
      challenge.signupTokenHash = hash(signupToken)
      challenge.signupTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000)
      await challenge.save()
      res.json({ email: challenge.email, signupToken })
    } catch (error) { next(error) }
  })
  app.post('/api/verifications', submitLimiter, async (req, res, next) => {
    try {
      if (!encryptionKey) return publicError(res, 503, 'O envio seguro ainda nÃ£o estÃ¡ configurado no servidor.')
      const { applicant, email, city, whatsapp, documentImage, selfieImage, googleCredential, emailVerificationToken } = req.body || {}
      const whatsappDigits = String(whatsapp || '').replace(/\D/g, '')
      if (!String(applicant || '').trim() || !validEmail(email) || !String(city || '').trim() || whatsappDigits.length < 10 || whatsappDigits.length > 15 || !validImage(documentImage) || !validImage(selfieImage)) return publicError(res, 400, 'Confira nome, e-mail, cidade, WhatsApp com DDI e DDD, e as duas imagens (JPEG, PNG ou WebP, atÃ© 3 MB cada).')
      if (Boolean(googleCredential) === Boolean(emailVerificationToken)) return publicError(res, 400, 'Confirme o e-mail com Google ou pelo cÃ³digo enviado antes de enviar o cadastro.')
      let verifiedEmailChallenge = null
      if (googleCredential) {
        if (!config.googleClientId) return publicError(res, 503, 'Cadastro com Google nÃ£o estÃ¡ configurado no servidor.')
        if (typeof googleCredential !== 'string' || googleCredential.length < 100 || googleCredential.length > 10000) return publicError(res, 400, 'Credencial Google invÃ¡lida. Selecione sua conta novamente.')
        const googleResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(googleCredential)}`, { signal: AbortSignal.timeout(5000) })
        if (!googleResponse.ok) return publicError(res, 401, 'NÃ£o foi possÃ­vel confirmar sua conta Google. Selecione sua conta novamente.')
        const claims = await googleResponse.json()
        if (claims.aud !== config.googleClientId || claims.email_verified !== 'true' || !validEmail(claims.email)) return publicError(res, 401, 'O Google nÃ£o confirmou o e-mail desta conta.')
        if (claims.email.toLowerCase() !== email.trim().toLowerCase()) return publicError(res, 400, 'O e-mail do formulÃ¡rio precisa ser o mesmo da conta Google selecionada.')
      } else {
        if (typeof emailVerificationToken !== 'string' || !/^[a-f\d]{64}$/i.test(emailVerificationToken)) return publicError(res, 400, 'Confirme o e-mail antes de enviar o cadastro.')
        verifiedEmailChallenge = await AdvertiserSignupChallenge.findOne({ where: { email: email.trim().toLowerCase(), signupTokenHash: hash(emailVerificationToken), signupTokenExpiresAt: { [Op.gt]: new Date() }, submittedAt: null } })
        if (!verifiedEmailChallenge || !verifiedEmailChallenge.verifiedAt) return publicError(res, 400, 'A confirmaÃ§Ã£o do e-mail expirou. Confirme o endereÃ§o novamente.')
      }
      const record = await sequelize.transaction(async transaction => {
        if (verifiedEmailChallenge) {
          const lockedChallenge = await AdvertiserSignupChallenge.findOne({ where: { id: verifiedEmailChallenge.id, signupTokenHash: hash(emailVerificationToken), signupTokenExpiresAt: { [Op.gt]: new Date() }, submittedAt: null }, transaction, lock: transaction.LOCK.UPDATE })
          if (!lockedChallenge) throw Object.assign(new Error('A confirmaÃ§Ã£o do e-mail jÃ¡ foi usada ou expirou. Confirme o endereÃ§o novamente.'), { status: 409 })
          lockedChallenge.submittedAt = new Date()
          await lockedChallenge.save({ transaction })
        }
        const createdRecord = await Verification.create({ applicant: String(applicant).trim().slice(0, 100), email: email.trim().toLowerCase(), emailVerifiedAt: new Date(), emailVerificationMethod: googleCredential ? 'google' : 'email-code', city: String(city).trim().slice(0, 100), whatsapp: whatsappDigits, documentImage: encryptImage(documentImage, encryptionKey), selfieImage: encryptImage(selfieImage, encryptionKey), selfieCapturedAt: new Date() }, { transaction })
        if (verifiedEmailChallenge) await verifiedEmailChallenge.destroy({ transaction })
        return createdRecord
      })
      res.status(201).json({ request: { id: record.id, status: record.status, createdAt: record.createdAt } })
    } catch (error) { next(error) }
  })

  app.get('/api/admin/visitor-age-verifications', requireSession('admin'), async (_req, res, next) => {
    try {
      const rows = await VipBuyerVerification.findAll({ order: [['createdAt', 'DESC']] })
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache' })
      res.json({ verifications: rows.map(row => ({ id: row.id, name: row.buyerName, email: row.buyerEmail, status: row.status, ageVerifiedAt: row.ageVerifiedAt, reviewedAt: row.reviewedAt, hasDocumentImage: Boolean(row.documentImage), hasSelfieImage: Boolean(row.selfieImage), createdAt: row.createdAt })) })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/visitor-age-verifications/:id/:kind', requireSession('admin'), async (req, res, next) => {
    try {
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache', 'Referrer-Policy': 'no-referrer' })
      if (!['document', 'selfie'].includes(req.params.kind) || !encryptionKey) return publicError(res, 404, 'Imagem de verificaÃ§Ã£o nÃ£o encontrada.')
      const row = await VipBuyerVerification.findByPk(req.params.id)
      const imageData = req.params.kind === 'document' ? row?.documentImage : row?.selfieImage
      if (!imageData) return publicError(res, 404, 'Imagem de verificaÃ§Ã£o nÃ£o encontrada.')
      const dataUrl = decryptImage(imageData, encryptionKey)
      privateImageResponse(res, dataUrl, dataUrl.slice(5, dataUrl.indexOf(';')))
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/visitor-age-verifications/:id', requireSession('admin'), async (req, res, next) => {
    try {
      const { status } = req.body || {}
      if (!['Aprovada', 'Reprovada'].includes(status)) return publicError(res, 400, 'Informe uma decisÃ£o vÃ¡lida.')
      const row = await VipBuyerVerification.findByPk(req.params.id)
      if (!row) return publicError(res, 404, 'VerificaÃ§Ã£o nÃ£o encontrada.')
      if (row.status !== 'Em análise') return publicError(res, 409, 'Esta verificaÃ§Ã£o jÃ¡ foi analisada.')
      if (!row.documentImage || !row.selfieImage) return publicError(res, 409, 'Documento e selfie precisam estar disponÃ­veis para a revisÃ£o.')
      row.status = status
      row.ageVerifiedAt = status === 'Aprovada' ? new Date() : null
      row.reviewedAt = new Date()
      row.reviewedBy = req.siteSession.email
      row.documentImage = null
      row.selfieImage = null
      await row.save()
      res.json({ verification: { id: row.id, status: row.status, ageVerifiedAt: row.ageVerifiedAt } })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/session', async (req, res, next) => {
    try { const session = await sessionFor(req, 'admin'); res.json({ authenticated: session?.userType === 'admin', email: session?.userType === 'admin' ? session.email : null }) }
    catch (error) { next(error) }
  })
  app.post('/api/admin/login', authLimiter, async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase()
      const password = String(req.body?.password || '')
      if (!config.adminEmail || !config.adminPasswordHash) return publicError(res, 503, 'Configure as credenciais administrativas no arquivo .env.')
      const matches = email === config.adminEmail.toLowerCase() && await verifyAdminPassword(password, config.adminPasswordHash)
      if (!matches) return publicError(res, 401, 'E-mail ou senha invÃ¡lidos.')
      await setSession(res, { userType: 'admin', email: config.adminEmail })
      res.json({ authenticated: true, email: config.adminEmail })
    } catch (error) { next(error) }
  })
  app.post('/api/admin/logout', requireSession('admin'), async (req, res, next) => {
    try { await clearSession(req, res, 'admin'); res.json({ authenticated: false }) } catch (error) { next(error) }
  })
  app.get('/api/admin/verifications', requireSession('admin'), async (_req, res, next) => {
    try {
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache', 'Referrer-Policy': 'no-referrer' })
      const rows = await Verification.findAll({ order: [['createdAt', 'DESC']] })
      res.json({ requests: rows.map(row => {
        const request = { ...safeVerification(row, true), hasDocumentImage: Boolean(row.documentImage), hasSelfieImage: Boolean(row.selfieImage) }
        if (row.invitationTokenEncrypted && !row.activatedAt) request.invitationToken = decryptImage(row.invitationTokenEncrypted, encryptionKey)
        return request
      }) })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/metrics', requireSession('admin'), async (_req, res, next) => {
    try {
      const rows = await Metric.findAll({ attributes: ['profileId', 'profileViews', 'contactClicks'] })
      const byProfile = Object.fromEntries(rows.map(row => [row.profileId, { profileViews: Number(row.profileViews) || 0, contactClicks: Number(row.contactClicks) || 0 }]))
      const total = rows.reduce((sum, row) => ({ profileViews: sum.profileViews + (Number(row.profileViews) || 0), contactClicks: sum.contactClicks + (Number(row.contactClicks) || 0) }), { profileViews: 0, contactClicks: 0 })
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache' })
      res.json({ metrics: { total, byProfile } })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/verifications/:id/images/:kind', requireSession('admin'), async (req, res, next) => {
    try {
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache', 'Referrer-Policy': 'no-referrer' })
      if (!['document', 'selfie'].includes(req.params.kind)) return publicError(res, 404, 'Imagem de revisao nao encontrada.')
      if (!encryptionKey) return publicError(res, 503, 'A chave de criptografia nao esta configurada.')
      const row = await Verification.findByPk(req.params.id)
      const encryptedImage = req.params.kind === 'document' ? row?.documentImage : row?.selfieImage
      if (!encryptedImage) return publicError(res, 404, 'Imagem de revisao nao encontrada.')
      const imageDataUrl = decryptImage(encryptedImage, encryptionKey)
      const mimeType = imageDataUrl.slice(5, imageDataUrl.indexOf(';'))
      privateImageResponse(res, imageDataUrl, mimeType)
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/verifications/:id', requireSession('admin'), async (req, res, next) => {
    try {
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache' })
      if (!verificationStatus.includes(req.body?.status)) return publicError(res, 400, 'Status invÃ¡lido.')
      const row = await Verification.findByPk(req.params.id)
      if (!row) return publicError(res, 404, 'SolicitaÃ§Ã£o nÃ£o encontrada.')
      row.status = req.body.status
      if (row.status === 'Aprovada') {
        const reviewedAt = new Date()
        row.identityVerifiedAt = reviewedAt
        row.ageVerifiedAt = reviewedAt
        row.documentImage = null
        row.selfieRetentionExpiresAt = new Date(reviewedAt.getTime() + (config.identityMediaRetentionDays || 30) * 86400000)
      } else {
        row.identityVerifiedAt = null
        row.ageVerifiedAt = null
        row.documentImage = null
        row.selfieImage = null
        row.selfieRetentionExpiresAt = null
        row.mediaPurgedAt = new Date()
      }
      let invitationToken
      if (row.status === 'Aprovada' && !row.activatedAt) {
        if (!encryptionKey) return publicError(res, 503, 'Configure a chave de criptografia antes de aprovar cadastros.')
        invitationToken = randomBytes(32).toString('base64url')
        row.invitationTokenHash = hash(invitationToken)
        row.invitationTokenEncrypted = encryptImage(invitationToken, encryptionKey)
        row.invitationExpiresAt = new Date(Date.now() + invitationDuration)
      } else if (row.status !== 'Aprovada') {
        row.invitationTokenHash = null
        row.invitationTokenEncrypted = null
        row.invitationExpiresAt = null
      }
      await row.save()
      res.json({ request: safeVerification(row, true), invitationToken })
    } catch (error) { next(error) }
  })
  app.delete('/api/admin/verifications/:id', requireSession('admin'), async (req, res, next) => {
    try {
      const deleted = await sequelize.transaction(async transaction => {
        const row = await Verification.findByPk(req.params.id, { transaction })
        if (!row) return false
        await Session.destroy({ where: { userType: 'advertiser', userId: row.id }, transaction })
        await PasswordReset.destroy({ where: { verificationId: row.id }, transaction })
        await row.destroy({ transaction })
        return true
      })
      if (!deleted) return publicError(res, 404, 'Anunciante ou solicitaÃ§Ã£o nÃ£o encontrada.')
      res.json({ deleted: true })
    }
    catch (error) { next(error) }
  })
  app.patch('/api/admin/profiles/:id/review', requireSession('admin'), async (req, res, next) => {
    try {
      const { status, feedback } = req.body || {}
      if (!['Aprovado', 'Ajustes solicitados'].includes(status) || typeof feedback !== 'string' || feedback.length > 3000) return publicError(res, 400, 'Informe um status e retorno vÃ¡lidos.')
      const row = await Verification.findByPk(req.params.id)
      if (!row?.profile || row.status !== 'Aprovada') return publicError(res, 404, 'AnÃºncio nÃ£o encontrado ou cadastro de identidade nÃ£o aprovado.')
      if (status === 'Aprovado' && (Number(row.profile.age) < 18 || !Array.isArray(row.profile.photos) || row.profile.photos.length < 3)) return publicError(res, 400, 'O anÃºncio precisa indicar idade adulta e conter pelo menos trÃªs fotos.')
      if (status === 'Aprovado' && !row.selfieImage) return publicError(res, 409, 'A selfie de comparacao expirou ou foi removida. A anunciante precisa enviar uma nova selfie antes da revisao.')
      if (status === 'Aprovado') {
        const latestRightsAcceptance = Array.isArray(row.profile.photoRightsAcceptances) ? row.profile.photoRightsAcceptances.at(-1) : null
        const currentPhotoHashes = Array.isArray(row.profile.photos) ? row.profile.photos.map(photo => hash(photo)) : []
        if (!latestRightsAcceptance || currentPhotoHashes.length !== latestRightsAcceptance.imageSha256?.length || currentPhotoHashes.some((photoHash, index) => photoHash !== latestRightsAcceptance.imageSha256[index])) return publicError(res, 409, 'A autorizaÃ§Ã£o de uso precisa estar registrada para estas fotos antes da aprovaÃ§Ã£o.')
      }
      const now = new Date().toISOString()
      if (status === 'Aprovado') {
        const sameEmailRecords = await Verification.findAll({ where: { email: row.email }, attributes: ['id', 'profile'] })
        const publicationCount = Math.max(0, ...sameEmailRecords.map(record => {
          const profile = record.profile
          if (!profile) return 0
          return Math.max(0, Number(profile.publicationCount) || (profile.status === 'Aprovado' ? 1 : 0))
        }))
        const settings = await getBillingSettings()
        if (!settings.chargesEnabled || publicationCount < settings.freePublications) {
          return publicError(res, 503, 'A cobranÃ§a da publicaÃ§Ã£o precisa estar ativa antes da aprovaÃ§Ã£o.')
        } else {
          let payment
          try {
            payment = await createPublicationPayment(settings)
          }
          catch (error) { return publicError(res, 503, error.message || 'NÃ£o foi possÃ­vel preparar a cobranÃ§a Pix.') }
          row.profile = { ...row.profile, status: 'Aguardando pagamento', publicationCount, payment, reviewFeedback: '', updatedAt: now, photoVerifiedAt: now }
        }
      } else {
        row.profile = { ...row.profile, status, payment: null, reviewFeedback: feedback.trim(), updatedAt: now, photoVerifiedAt: null }
      }
      if (status === 'Aprovado') {
        row.selfieImage = null
        row.selfieRetentionExpiresAt = null
        row.mediaPurgedAt = new Date(now)
      }
      await row.save()
      res.json({ profile: row.profile })
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/profiles/:id/payment', requireSession('admin'), async (req, res, next) => {
    try {
      const row = await Verification.findByPk(req.params.id)
      if (!row?.profile || row.status !== 'Aprovada') return publicError(res, 404, 'AnÃºncio nÃ£o encontrado ou cadastro de identidade nÃ£o aprovado.')
      if (row.profile.status !== 'Aguardando pagamento' || row.profile.payment?.status !== 'Pendente') return publicError(res, 409, 'NÃ£o hÃ¡ pagamento pendente para confirmar.')
      const now = new Date().toISOString()
      row.profile = {
        ...row.profile,
        status: 'Aprovado',
        publicationCount: (Number(row.profile.publicationCount) || 1) + 1,
        publishedUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        payment: { ...row.profile.payment, status: 'Pago', paidAt: now, paidBy: req.siteSession.email },
        updatedAt: now
      }
      await row.save()
      res.json({ profile: row.profile })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/highlights', requireSession('admin'), async (_req, res, next) => {
    try {
      const rows = await Verification.findAll({ where: { status: 'Aprovada' }, order: [['updatedAt', 'DESC']] })
      const pending = rows.filter(row => row.profile?.featuredPromotion?.status === 'Pendente').map(row => ({ id: row.id, name: row.profile.displayName || row.applicant, city: row.profile.city, amount: Number(row.profile.featuredPromotion.amount), txid: row.profile.featuredPromotion.txid, requestedAt: row.profile.featuredPromotion.requestedAt }))
      res.json({ highlights: pending })
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/highlights/:id', requireSession('admin'), async (req, res, next) => {
    try {
      const row = await Verification.findByPk(req.params.id)
      const promotion = row?.profile?.featuredPromotion
      if (!row?.profile || row.profile.status !== 'Aprovado' || promotion?.status !== 'Pendente') return publicError(res, 409, 'NÃ£o hÃ¡ destaque pendente para confirmar.')
      const now = Date.now()
      const featuredUntil = new Date(now + Math.min(30, Number(promotion.durationDays) || profileHighlightDurationDays) * 86400000).toISOString()
      row.profile = { ...row.profile, featuredPromotion: { ...promotion, status: 'Pago', paidAt: new Date(now).toISOString(), paidBy: req.siteSession.email, featuredUntil } }
      await row.save()
      res.json({ confirmed: true })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/reports', requireSession('admin'), async (_req, res, next) => {
    try {
      const reports = await Report.findAll({ order: [['createdAt', 'ASC']] })
      reports.sort((a, b) => priority(a.reason) - priority(b.reason) || a.createdAt - b.createdAt)
      const profiles = await Verification.findAll({ where: { id: reports.map(report => report.profileId) }, attributes: ['id', 'profile'] })
      const profileById = new Map(profiles.map(profile => [profile.id, profile.profile]))
      res.json({ reports: reports.map(report => ({ ...report.toJSON(), profileStatus: profileById.get(report.profileId)?.status || 'AnÃºncio removido', moderationSuspendedAt: profileById.get(report.profileId)?.moderationSuspendedAt || null, moderationSuspendedBy: profileById.get(report.profileId)?.moderationSuspendedBy || null })) })
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/reports/:id', requireSession('admin'), async (req, res, next) => {
    try {
      if (!reportStatus.includes(req.body?.status)) return publicError(res, 400, 'Status invÃ¡lido.')
      const report = await Report.findByPk(req.params.id)
      if (!report) return publicError(res, 404, 'DenÃºncia nÃ£o encontrada.')
      report.status = req.body.status
      await report.save()
      res.json({ report })
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/reports/:id/moderation', requireSession('admin'), async (req, res, next) => {
    try {
      const action = req.body?.action
      if (!['hide', 'restore'].includes(action)) return publicError(res, 400, 'AÃ§Ã£o de moderaÃ§Ã£o invÃ¡lida.')
      const report = await Report.findByPk(req.params.id)
      if (!report) return publicError(res, 404, 'DenÃºncia nÃ£o encontrada.')
      const profile = await Verification.findByPk(report.profileId)
      if (!profile?.profile) return publicError(res, 404, 'O anÃºncio relacionado jÃ¡ foi removido.')
      if (action === 'hide') {
        if (profile.profile.status !== 'Ocultado por moderaÃ§Ã£o') {
          const moderatedAt = new Date().toISOString()
          const history = Array.isArray(profile.profile.moderationHistory) ? profile.profile.moderationHistory : []
          profile.profile = { ...profile.profile, moderationPreviousStatus: profile.profile.status, moderationSuspendedAt: moderatedAt, moderationSuspendedBy: req.siteSession.email, moderationReportId: report.id, moderationHistory: [...history, { action: 'hidden', at: moderatedAt, by: req.siteSession.email, reportId: report.id }].slice(-30), status: 'Ocultado por moderaÃ§Ã£o', reviewFeedback: `AnÃºncio ocultado preventivamente apÃ³s a denÃºncia ${report.id}. A equipe deve revisar e decidir a medida definitiva.` }
          report.status = 'Em análise'
          await report.save()
          await profile.save()
        }
      } else {
        if (profile.profile.status !== 'Ocultado por moderaÃ§Ã£o') return publicError(res, 409, 'Este anÃºncio nÃ£o estÃ¡ ocultado por moderaÃ§Ã£o.')
        const previousStatus = profile.profile.moderationPreviousStatus
        if (previousStatus === 'Aprovado') {
          const latestRightsAcceptance = Array.isArray(profile.profile.photoRightsAcceptances) ? profile.profile.photoRightsAcceptances.at(-1) : null
          const currentPhotoHashes = Array.isArray(profile.profile.photos) ? profile.profile.photos.map(photo => hash(photo)) : []
          if (!latestRightsAcceptance || currentPhotoHashes.length !== latestRightsAcceptance.imageSha256?.length || currentPhotoHashes.some((photoHash, index) => photoHash !== latestRightsAcceptance.imageSha256[index])) return publicError(res, 409, 'NÃ£o Ã© possÃ­vel restaurar o anÃºncio sem registro de autorizaÃ§Ã£o para as fotos atuais.')
        }
        const restoredStatus = previousStatus === 'Aprovado' || previousStatus === 'Pausado pela anunciante' ? previousStatus : 'Ajustes solicitados'
        const { moderationPreviousStatus: _previous, moderationReportId: _reportId, ...restoredProfile } = profile.profile
        const restoredAt = new Date().toISOString()
        const history = Array.isArray(profile.profile.moderationHistory) ? profile.profile.moderationHistory : []
        profile.profile = { ...restoredProfile, status: restoredStatus, moderationRestoredAt: restoredAt, moderationRestoredBy: req.siteSession.email, moderationHistory: [...history, { action: 'restored', at: restoredAt, by: req.siteSession.email, reportId: report.id }].slice(-30), reviewFeedback: restoredStatus === 'Ajustes solicitados' ? 'A equipe solicitou ajustes apÃ³s uma denÃºncia. Atualize o anÃºncio e envie para nova revisÃ£o.' : '' }
        await profile.save()
      }
      res.json({ report: { ...report.toJSON(), profileStatus: profile.profile.status, moderationSuspendedAt: profile.profile.moderationSuspendedAt || null } })
    } catch (error) { next(error) }
  })

  app.get('/api/admin/vip-purchases', requireSession('admin'), async (_req, res, next) => {
    try {
      const rows = await VipPurchase.findAll({ where: { status: 'Pendente' }, order: [['createdAt', 'ASC']] })
      const owners = await Verification.findAll({ where: { id: rows.map(row => row.verificationId) }, attributes: ['id', 'profile'] })
      const ownerById = new Map(owners.map(owner => [owner.id, owner]))
      res.json({ purchases: rows.map(row => ({ id: row.id, verificationId: row.verificationId, buyerEmail: row.buyerEmail, amount: Number(row.amount), txid: row.txid, createdAt: row.createdAt, displayName: ownerById.get(row.verificationId)?.profile?.displayName || 'Anunciante' })) })
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/vip-purchases/:id', requireSession('admin'), async (req, res, next) => {
    try {
      const purchase = await VipPurchase.findByPk(req.params.id)
      if (!purchase) return publicError(res, 404, 'Compra VIP nÃ£o encontrada.')
      if (purchase.status !== 'Pendente') return publicError(res, 409, 'Esta compra jÃ¡ foi processada.')
      if (req.body?.status !== 'Pago') return publicError(res, 400, 'Confirme somente apÃ³s conferir o crÃ©dito na conta recebedora.')
      purchase.status = 'Pago'
      purchase.paidAt = new Date()
      purchase.paidBy = req.siteSession.email
      await purchase.save()
      res.json({ purchase: { id: purchase.id, status: purchase.status, paidAt: purchase.paidAt } })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/vip-photos', requireSession('admin'), async (req, res, next) => {
    try {
      const status = String(req.query.status || 'Em análise')
      if (!['Em análise', 'Aprovada', 'Reprovada', 'Suspensa', 'Todas'].includes(status)) return publicError(res, 400, 'Status de foto VIP invÃ¡lido.')
      const photos = await VipPhoto.findAll({ where: status === 'Todas' ? {} : { status }, order: [['createdAt', 'ASC']] })
      const owners = await Verification.findAll({ where: { id: photos.map(photo => photo.verificationId) }, attributes: ['id', 'applicant', 'profile'] })
      const ownerById = new Map(owners.map(owner => [owner.id, owner]))
      res.json({ photos: photos.map(photo => {
        const owner = ownerById.get(photo.verificationId)
        return { id: photo.id, verificationId: photo.verificationId, applicant: owner?.applicant || 'Anunciante', displayName: owner?.profile?.displayName || '', mimeType: photo.mimeType, status: photo.status, reviewFeedback: photo.reviewFeedback, reviewedBy: photo.reviewedBy, reviewedAt: photo.reviewedAt, rightsAcceptedAt: photo.rightsAcceptedAt, rightsPolicyVersion: photo.rightsPolicyVersion, rightsDeclaration: photo.rightsDeclaration, imageSha256: photo.imageSha256, createdAt: photo.createdAt }
      }) })
    } catch (error) { next(error) }
  })
  app.get('/api/admin/vip-photos/:id/image', requireSession('admin'), async (req, res, next) => {
    try {
      const photo = await VipPhoto.findByPk(req.params.id)
      if (!photo) return publicError(res, 404, 'Foto VIP nÃ£o encontrada.')
      if (!vipPhotoEncryptionKey) return publicError(res, 503, 'A chave de criptografia nÃ£o estÃ¡ configurada.')
      privateImageResponse(res, decryptImage(photo.imageEncrypted, vipPhotoEncryptionKey), photo.mimeType)
    } catch (error) { next(error) }
  })
  app.patch('/api/admin/vip-photos/:id', requireSession('admin'), async (req, res, next) => {
    try {
      const { status, feedback = '' } = req.body || {}
      if (!['Aprovada', 'Reprovada', 'Suspensa'].includes(status) || typeof feedback !== 'string' || feedback.length > 1000) return publicError(res, 400, 'Informe uma decisÃ£o e um retorno vÃ¡lidos.')
      const photo = await VipPhoto.findByPk(req.params.id)
      if (!photo) return publicError(res, 404, 'Foto VIP nÃ£o encontrada.')
      await photo.update({ status, reviewFeedback: feedback.trim(), reviewedBy: req.siteSession.email, reviewedAt: new Date() })
      res.json({ photo: { id: photo.id, verificationId: photo.verificationId, status: photo.status, reviewFeedback: photo.reviewFeedback, reviewedBy: photo.reviewedBy, reviewedAt: photo.reviewedAt } })
    } catch (error) { next(error) }
  })
  app.get('/api/advertiser/invitations/:token', async (req, res, next) => {
    try {
      const row = await Verification.findOne({ where: { invitationTokenHash: hash(req.params.token), status: 'Aprovada', invitationExpiresAt: { [Op.gt]: new Date() }, activatedAt: null } })
      if (!row) return publicError(res, 404, 'Este convite expirou ou jÃ¡ foi utilizado.')
      res.json({ invitation: { id: row.id, applicant: row.applicant, invitationExpiresAt: row.invitationExpiresAt } })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/activate', authLimiter, async (req, res, next) => {
    try {
      const token = String(req.body?.token || '')
      const password = String(req.body?.password || '')
      if (password.length < 8 || password.length > 200) return publicError(res, 400, 'A senha deve ter entre 8 e 200 caracteres.')
      const row = await Verification.findOne({ where: { invitationTokenHash: hash(token), status: 'Aprovada', invitationExpiresAt: { [Op.gt]: new Date() }, activatedAt: null } })
      if (!row) return publicError(res, 400, 'Este convite expirou ou jÃ¡ foi utilizado.')
      row.passwordHash = await bcrypt.hash(password, 12)
      row.activatedAt = new Date()
      row.invitationTokenHash = null
      row.invitationTokenEncrypted = null
      row.invitationExpiresAt = null
      await row.save()
      await setSession(res, { userType: 'advertiser', userId: row.id, email: row.email })
      res.json({ id: row.id })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/login', authLimiter, async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase()
      const password = String(req.body?.password || '')
      const row = await Verification.findOne({ where: { email, status: 'Aprovada', activatedAt: { [Op.ne]: null }, passwordHash: { [Op.ne]: null } } })
      if (!row || !await bcrypt.compare(password, row.passwordHash)) return publicError(res, 401, 'E-mail ou senha invÃ¡lidos, ou cadastro ainda nÃ£o aprovado.')
      await setSession(res, { userType: 'advertiser', userId: row.id, email: row.email })
      res.json({ id: row.id })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/google/identity', authLimiter, async (req, res, next) => {
    try {
      if (!config.googleClientId) return publicError(res, 503, 'Cadastro com Google nÃ£o configurado no servidor.')
      const credential = String(req.body?.credential || '')
      if (credential.length < 100 || credential.length > 10000) return publicError(res, 400, 'Credencial Google invÃ¡lida. Selecione sua conta novamente.')
      const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(5000) })
      if (!response.ok) return publicError(res, 401, 'NÃ£o foi possÃ­vel confirmar sua conta Google. Selecione sua conta novamente.')
      const claims = await response.json()
      if (claims.aud !== config.googleClientId || claims.email_verified !== 'true' || !validEmail(claims.email)) return publicError(res, 401, 'O Google nÃ£o confirmou o e-mail desta conta.')
      res.json({ email: claims.email.toLowerCase(), name: String(claims.name || '').slice(0, 100) })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/login/google', authLimiter, async (req, res, next) => {
    try {
      if (!config.googleClientId) return publicError(res, 503, 'Login Google nÃ£o configurado no servidor.')
      const credential = String(req.body?.credential || '')
      if (credential.length < 100 || credential.length > 10000) return publicError(res, 400, 'Credencial Google invÃ¡lida.')
      const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(5000) })
      if (!response.ok) return publicError(res, 401, 'NÃ£o foi possÃ­vel validar sua conta Google.')
      const claims = await response.json()
      if (claims.aud !== config.googleClientId || claims.email_verified !== 'true' || !validEmail(claims.email)) return publicError(res, 401, 'A conta Google nÃ£o pÃ´de ser confirmada.')
      const row = await Verification.findOne({ where: { email: claims.email.toLowerCase(), status: 'Aprovada', activatedAt: { [Op.ne]: null } } })
      if (!row) return publicError(res, 401, 'NÃ£o hÃ¡ um cadastro aprovado com este e-mail.')
      await setSession(res, { userType: 'advertiser', userId: row.id, email: row.email })
      res.json({ id: row.id })
    } catch (error) { next(error) }
  })
  app.get('/api/advertiser/me', requireSession('advertiser'), async (req, res, next) => {
    try { res.set({ 'Cache-Control': 'private, no-store, max-age=0', Pragma: 'no-cache' }); const row = await Verification.findByPk(req.siteSession.userId); if (!row) return publicError(res, 404, 'Conta nÃ£o encontrada.'); res.json({ advertiser: { ...safeVerification(row), email: row.email, hasSelfieImage: Boolean(row.selfieImage), mediaPurgedAt: row.mediaPurgedAt } }) }
    catch (error) { next(error) }
  })
  app.put('/api/advertiser/identity/selfie', requireSession('advertiser'), submitLimiter, async (req, res, next) => {
    try {
      if (!encryptionKey) return publicError(res, 503, 'O armazenamento protegido nÃ£o estÃ¡ configurado.')
      const image = req.body?.image
      if (!validImage(image)) return publicError(res, 400, 'Envie uma selfie JPEG, PNG ou WebP de atÃ© 3 MB.')
      const row = await Verification.findByPk(req.siteSession.userId)
      if (!row || row.status !== 'Aprovada' || !row.activatedAt) return publicError(res, 403, 'A conta precisa estar aprovada e ativada.')
      if (row.selfieImage) return publicError(res, 409, 'JÃ¡ existe uma selfie vÃ¡lida aguardando comparaÃ§Ã£o ou ainda dentro do prazo de retenÃ§Ã£o.')
      row.selfieImage = encryptImage(image, encryptionKey)
      row.selfieCapturedAt = new Date()
      row.selfieRetentionExpiresAt = new Date(Date.now() + (config.identityMediaRetentionDays || 30) * 86400000)
      row.mediaPurgedAt = null
      await row.save()
      res.json({ hasSelfieImage: true, selfieRetentionExpiresAt: row.selfieRetentionExpiresAt })
    } catch (error) { next(error) }
  })
  app.get('/api/advertiser/vip-photos', requireSession('advertiser'), async (req, res, next) => {
    try {
      const photos = await VipPhoto.findAll({ where: { verificationId: req.siteSession.userId }, order: [['createdAt', 'ASC']] })
      res.json({ photos: photos.map(photo => ({ id: photo.id, mimeType: photo.mimeType, status: photo.status, reviewFeedback: photo.reviewFeedback, rightsAcceptedAt: photo.rightsAcceptedAt, rightsPolicyVersion: photo.rightsPolicyVersion, rightsDeclaration: photo.rightsDeclaration, imageSha256: photo.imageSha256, createdAt: photo.createdAt })) })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/vip-photos', requireSession('advertiser'), submitLimiter, async (req, res, next) => {
    try {
      if (!vipPhotoEncryptionKey) return publicError(res, 503, 'O armazenamento protegido de fotos VIP nÃ£o estÃ¡ configurado.')
      const imageData = req.body?.image
      if (!validImage(imageData)) return publicError(res, 400, 'Envie uma foto JPEG, PNG ou WebP de atÃ© 3 MB.')
      if (req.body?.rightsAccepted !== true) return publicError(res, 400, 'Confirme que possui autorizaÃ§Ã£o de uso para esta imagem e que todas as pessoas retratadas consentiram com a publicaÃ§Ã£o.')
      const advertiser = await Verification.findByPk(req.siteSession.userId)
      if (!advertiser || advertiser.status !== 'Aprovada' || !advertiser.activatedAt) return publicError(res, 403, 'A conta precisa estar aprovada e ativada para enviar fotos VIP.')
      const photoCount = await VipPhoto.count({ where: { verificationId: advertiser.id } })
      if (photoCount >= 8) return publicError(res, 400, 'O limite Ã© de oito fotos VIP por anunciante.')
      const mimeType = imageData.slice(5, imageData.indexOf(';'))
      const photo = await VipPhoto.create({ verificationId: advertiser.id, mimeType, imageEncrypted: encryptImage(imageData, vipPhotoEncryptionKey), rightsAcceptedAt: new Date(), rightsPolicyVersion: photoRightsPolicyVersion, rightsDeclaration: photoRightsDeclaration, imageSha256: hash(imageData), status: 'Em análise' })
      res.status(201).json({ photo: { id: photo.id, mimeType: photo.mimeType, status: photo.status, rightsAcceptedAt: photo.rightsAcceptedAt, rightsPolicyVersion: photo.rightsPolicyVersion, rightsDeclaration: photo.rightsDeclaration, imageSha256: photo.imageSha256, createdAt: photo.createdAt } })
    } catch (error) { next(error) }
  })
  app.get('/api/advertiser/vip-photos/:id/image', requireSession('advertiser'), async (req, res, next) => {
    try {
      const photo = await VipPhoto.findOne({ where: { id: req.params.id, verificationId: req.siteSession.userId } })
      if (!photo) return publicError(res, 404, 'Foto VIP nÃ£o encontrada.')
      if (!vipPhotoEncryptionKey) return publicError(res, 503, 'A chave de criptografia nÃ£o estÃ¡ configurada.')
      privateImageResponse(res, decryptImage(photo.imageEncrypted, vipPhotoEncryptionKey), photo.mimeType)
    } catch (error) { next(error) }
  })
  app.delete('/api/advertiser/vip-photos/:id', requireSession('advertiser'), async (req, res, next) => {
    try {
      const photo = await VipPhoto.findOne({ where: { id: req.params.id, verificationId: req.siteSession.userId } })
      if (!photo) return publicError(res, 404, 'Foto VIP nÃ£o encontrada.')
      await photo.destroy()
      res.json({ deleted: true })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/logout', requireSession('advertiser'), async (req, res, next) => {
    try { await clearSession(req, res, 'advertiser'); res.json({ authenticated: false }) } catch (error) { next(error) }
  })
  app.post('/api/advertiser/profile/confirm-active', requireSession('advertiser'), async (req, res, next) => {
    try {
      const row = await Verification.findByPk(req.siteSession.userId)
      if (!row?.profile || row.profile.status !== 'Aprovado') return publicError(res, 409, 'Seu anÃºncio precisa estar aprovado para confirmar que continua ativo.')
      const lastConfirmedAt = Date.parse(row.profile.lastConfirmedAt || '')
      if (Number.isFinite(lastConfirmedAt) && Date.now() - lastConfirmedAt < 7 * 24 * 60 * 60 * 1000) return publicError(res, 429, 'VocÃª jÃ¡ confirmou este anÃºncio nos Ãºltimos sete dias.')
      row.profile = { ...row.profile, lastConfirmedAt: new Date().toISOString() }
      await row.save()
      res.json({ profile: row.profile })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/profile/availability', requireSession('advertiser'), async (req, res, next) => {
    try {
      const row = await Verification.findByPk(req.siteSession.userId)
      if (!row?.profile || !['Aprovado', 'Pausado pela anunciante'].includes(row.profile.status)) return publicError(res, 409, 'Somente um anúncio aprovado pode ser pausado ou reativado.')
      const active = req.body?.active === true
      if (active && row.profile.publishedUntil && Date.parse(row.profile.publishedUntil) <= Date.now()) return publicError(res, 409, 'A publicação venceu. Renove o anúncio antes de reativá-lo.')
      row.profile = { ...row.profile, status: active ? 'Aprovado' : 'Pausado pela anunciante', ...(active ? { advertiserPausedAt: null, reactivatedAt: new Date().toISOString() } : { advertiserPausedAt: new Date().toISOString() }) }
      await row.save()
      res.json({ profile: row.profile })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/highlight', requireSession('advertiser'), async (req, res, next) => {
    try {
      const row = await Verification.findByPk(req.siteSession.userId)
      if (!row?.profile || row.status !== 'Aprovada' || row.profile.status !== 'Aprovado' || (row.profile.publishedUntil && Date.parse(row.profile.publishedUntil) <= Date.now())) return publicError(res, 409, 'O destaque estÃ¡ disponÃ­vel para anÃºncios aprovados e ativos.')
      const current = row.profile.featuredPromotion
      if (current?.status === 'Pendente') return publicError(res, 409, 'JÃ¡ existe um Pix de destaque aguardando confirmaÃ§Ã£o.')
      if (current?.status === 'Pago' && Date.parse(current.featuredUntil || '') > Date.now()) return publicError(res, 409, 'Seu anÃºncio jÃ¡ estÃ¡ em destaque.')
      if (!config.pixKey || !config.pixMerchantName || !config.pixMerchantCity) return publicError(res, 503, 'O Pix estÃ¡ temporariamente indisponÃ­vel.')
      const amount = Math.round(profileHighlightPriceBrl * 100) / 100
      const txid = `DEST${randomBytes(10).toString('hex').toUpperCase()}`
      const pix = createStaticPix({ merchantName: config.pixMerchantName, merchantCity: config.pixMerchantCity, pixKey: config.pixKey, infoAdicional: 'Destaque de anuncio Fogo e Paixao', transactionAmount: amount, txid, isTransactionUnique: true })
      if (hasError(pix)) return publicError(res, 503, 'NÃ£o foi possÃ­vel criar o Pix do destaque.')
      const promotion = { status: 'Pendente', amount, txid, pixCopiaECola: pix.toBRCode(), qrCode: await pix.toImage(), durationDays: profileHighlightDurationDays, requestedAt: new Date().toISOString() }
      row.profile = { ...row.profile, featuredPromotion: promotion }
      await row.save()
      res.status(201).json({ promotion })
    } catch (error) { next(error) }
  })
  app.put('/api/advertiser/profile', requireSession('advertiser'), async (req, res, next) => {
    try {
      const profile = req.body?.profile
      const submitForReview = Boolean(req.body?.submitForReview)
      const imageRightsAccepted = req.body?.imageRightsAccepted === true
      const { vipPhotos: _vipPhotos, privatePhotos: _privatePhotos, vipPhotoUrls: _vipPhotoUrls, photoRightsAcceptances: _photoRightsAcceptances, ...publicProfile } = profile || {}
      if (!profile || typeof profile !== 'object' || String(profile.displayName || '').length > 100 || String(profile.city || '').length > 100 || String(profile.neighborhood || '').length > 120 || String(profile.description || '').length > 1500 || String(profile.contact || '').length > 250 || String(profile.videoUrl || '').length > 500 || !Array.isArray(profile.photos) || profile.photos.length > 8 || profile.photos.some(photo => !validImage(photo))) return publicError(res, 400, 'Confira os limites dos campos e envie no mÃ¡ximo oito fotos vÃ¡lidas (atÃ© 3 MB cada).')
      if (submitForReview && (!String(profile.displayName || '').trim() || !String(profile.city || '').trim() || !String(profile.neighborhood || '').trim() || !String(profile.description || '').trim() || !String(profile.contact || '').trim() || Number(profile.age) < 18 || Number(profile.age) > 99 || !profile.gender || !Array.isArray(profile.serviceLocations) || !profile.serviceLocations.length || !Array.isArray(profile.paymentMethods) || !profile.paymentMethods.length || Number(profile.pricePerHour) <= 0 || Number(profile.pricePerNight) <= 0 || profile.photos.length < 3)) return publicError(res, 400, 'Preencha os campos obrigatÃ³rios, indique idade adulta, valores, atendimento e envie de trÃªs a oito fotos.')
      const vipBundlePrice = profile.vipBundlePrice === '' || profile.vipBundlePrice == null ? null : Number(profile.vipBundlePrice)
      if (vipBundlePrice !== null && (!Number.isFinite(vipBundlePrice) || vipBundlePrice < 1 || vipBundlePrice > 5000)) return publicError(res, 400, 'O pacote VIP deve custar entre R$ 1,00 e R$ 5.000,00.')
      const row = await Verification.findByPk(req.siteSession.userId)
      if (!row) return publicError(res, 404, 'Conta nÃ£o encontrada.')
      if (row.profile?.status === 'Aguardando pagamento') return publicError(res, 409, 'Existe um Pix pendente. Conclua o pagamento ou fale com a equipe antes de alterar o anÃºncio.')
      if (!submitForReview && ['Aprovado', 'Pausado pela anunciante'].includes(row.profile?.status)) {
        row.profile = { ...row.profile, draftProfile: { ...publicProfile, vipBundlePrice }, draftUpdatedAt: new Date().toISOString() }
        await row.save()
        return res.json({ profile: row.profile })
      }
      if (submitForReview && !row.selfieImage) return publicError(res, 409, 'Envie uma nova selfie de comparaÃ§Ã£o antes de solicitar a revisÃ£o do anÃºncio.')
      if (submitForReview && !imageRightsAccepted) return publicError(res, 400, 'Confirme a autorizaÃ§Ã£o de uso das imagens antes de enviar o anÃºncio para revisÃ£o.')
      const previousPublicationCount = Math.max(0, Number(row.profile?.publicationCount) || (row.profile?.status === 'Aprovado' ? 1 : 0))
      const moderationHistory = Array.isArray(row.profile?.moderationHistory) ? row.profile.moderationHistory : []
      const moderationAudit = Object.fromEntries(['moderationPreviousStatus', 'moderationSuspendedAt', 'moderationSuspendedBy', 'moderationReportId', 'moderationRestoredAt', 'moderationRestoredBy'].filter(key => row.profile?.[key] !== undefined).map(key => [key, row.profile[key]]))
      const photoRightsAcceptances = Array.isArray(row.profile?.photoRightsAcceptances) ? row.profile.photoRightsAcceptances : []
      const updatedPhotoRights = submitForReview ? [...photoRightsAcceptances, { policyVersion: photoRightsPolicyVersion, declaration: photoRightsDeclaration, acceptedAt: new Date().toISOString(), imageSha256: publicProfile.photos.map(photo => hash(photo)) }].slice(-50) : photoRightsAcceptances
      row.profile = { ...publicProfile, vipBundlePrice, featuredPromotion: row.profile?.featuredPromotion, ...moderationAudit, moderationHistory, photoRightsAcceptances: updatedPhotoRights, publicationCount: previousPublicationCount, payment: null, status: submitForReview ? 'Em revisÃ£o' : 'Rascunho', reviewFeedback: '', updatedAt: new Date().toISOString(), lastConfirmedAt: new Date().toISOString(), photoVerifiedAt: null }
      await row.save()
      res.json({ profile: row.profile })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/password-reset/request', authLimiter, async (req, res, next) => {
    try {
      if (!smtpReady) return publicError(res, 503, 'RecuperaÃ§Ã£o por e-mail indisponÃ­vel: configure o SMTP no servidor.')
      const email = String(req.body?.email || '').trim().toLowerCase()
      if (validEmail(email)) {
        const row = await Verification.findOne({ where: { email, status: 'Aprovada', activatedAt: { [Op.ne]: null } } })
        if (row) {
          const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
          await PasswordReset.create({ verificationId: row.id, purpose: 'password-reset', codeHash: hash(code), expiresAt: new Date(Date.now() + 15 * 60 * 1000) })
          await sendCodeEmail({ to: row.email, subject: 'Redefinição de senha | Fogo & Paixão', heading: 'Redefina sua senha', introduction: 'Recebemos um pedido para redefinir a senha da sua conta no Fogo & Paixão. Use o código abaixo para escolher uma nova senha.', code, expiryMinutes: 15, ignoreText: 'Se você não pediu esta redefinição, ignore esta mensagem.' })
        }
      }
      res.json({ requested: true, message: 'Se houver uma conta ativa com esse e-mail, enviaremos um cÃ³digo.' })
    } catch (error) { next(error) }
  })
  app.post('/api/advertiser/password-reset/confirm', authLimiter, async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase()
      const code = String(req.body?.code || '')
      const password = String(req.body?.password || '')
      if (!validEmail(email) || !/^\d{6}$/.test(code) || password.length < 8 || password.length > 200) return publicError(res, 400, 'Informe o e-mail, o cÃ³digo de seis dÃ­gitos e uma senha vÃ¡lida.')
      const row = await Verification.findOne({ where: { email, status: 'Aprovada', activatedAt: { [Op.ne]: null } } })
      const reset = row && await PasswordReset.findOne({ where: { verificationId: row.id, purpose: 'password-reset', usedAt: null, expiresAt: { [Op.gt]: new Date() } }, order: [['createdAt', 'DESC']] })
      const candidate = Buffer.from(hash(code), 'hex')
      const expected = reset ? Buffer.from(reset.codeHash, 'hex') : Buffer.alloc(32)
      if (!row || !reset || !timingSafeEqual(candidate, expected)) return publicError(res, 400, 'CÃ³digo invÃ¡lido ou expirado.')
      row.passwordHash = await bcrypt.hash(password, 12)
      await row.save()
      reset.usedAt = new Date()
      await reset.save()
      await Session.destroy({ where: { userType: 'advertiser', userId: row.id } })
      res.json({ changed: true })
    } catch (error) { next(error) }
  })
  app.get('/api/advertiser/metrics', requireSession('advertiser'), async (req, res, next) => {
    try { const metric = await Metric.findByPk(req.siteSession.userId); res.json({ metrics: metric || { profileViews: 0, contactClicks: 0 } }) }
    catch (error) { next(error) }
  })
  app.get('/api/advertiser/metrics/history', requireSession('advertiser'), async (req, res, next) => {
    try {
      const days = Math.min(90, Math.max(7, Number.parseInt(String(req.query.days || '30'), 10) || 30))
      const end = new Date()
      const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - days + 1))
      const rows = await MetricDaily.findAll({ where: { profileId: req.siteSession.userId, metricDate: { [Op.gte]: start.toISOString().slice(0, 10) } }, order: [['metricDate', 'ASC']] })
      const byDate = new Map(rows.map(row => [row.metricDate, { profileViews: Number(row.profileViews) || 0, contactClicks: Number(row.contactClicks) || 0 }]))
      const history = Array.from({ length: days }, (_, index) => {
        const day = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10)
        return { date: day, ...(byDate.get(day) || { profileViews: 0, contactClicks: 0 }) }
      })
      res.set({ 'Cache-Control': 'private, no-store, max-age=0', 'Pragma': 'no-cache' })
      res.json({ history })
    } catch (error) { next(error) }
  })
  app.post('/api/profiles/:id/metrics/:metric', rateLimit({ windowMs: 60 * 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }), async (req, res, next) => {
    try {
      if (!['profileViews', 'contactClicks'].includes(req.params.metric)) return publicError(res, 400, 'MÃ©trica invÃ¡lida.')
      const row = await Verification.findOne({ where: { id: req.params.id, status: 'Aprovada' } })
      if (!row?.profile || row.profile.status !== 'Aprovado') return publicError(res, 404, 'AnÃºncio nÃ£o encontrado.')
      await sequelize.transaction(async transaction => {
        const [metric] = await Metric.findOrCreate({ where: { profileId: row.id }, defaults: { profileId: row.id, profileViews: 0, contactClicks: 0 }, transaction })
        await metric.increment(req.params.metric, { transaction })
        const metricDate = new Date().toISOString().slice(0, 10)
        const [dailyMetric] = await MetricDaily.findOrCreate({ where: { profileId: row.id, metricDate }, defaults: { profileId: row.id, metricDate, profileViews: 0, contactClicks: 0 }, transaction })
        await dailyMetric.increment(req.params.metric, { transaction })
      })
      res.status(202).json({ recorded: true })
    } catch (error) { next(error) }
  })
  app.post('/api/reports', submitLimiter, async (req, res, next) => {
    try {
      const { profileId, reason, details = '' } = req.body || {}
      if (!reportReasons.includes(reason) || typeof details !== 'string' || details.length > 1500) return publicError(res, 400, 'Informe um motivo e detalhes com atÃ© 1.500 caracteres.')
      const row = await Verification.findOne({ where: { id: profileId, status: 'Aprovada' } })
      if (!row?.profile || row.profile.status !== 'Aprovado') return publicError(res, 404, 'AnÃºncio nÃ£o encontrado.')
      const report = await Report.create({ profileId: row.id, profileName: row.profile.displayName, city: row.profile.city, reason, details: details.trim() })
      res.status(201).json({ report })
    } catch (error) { next(error) }
  })

  let publicSiteOrigin = ''
  try {
    const parsedOrigin = new URL(config.appOrigin || '')
    if (['https:', 'http:'].includes(parsedOrigin.protocol)) publicSiteOrigin = parsedOrigin.origin
  } catch {}
  const brazilStateNames = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
  let localIndexCache = null
  let localIndexCacheUntil = 0
  const getLocalIndex = async () => {
    if (localIndexCache && localIndexCacheUntil > Date.now()) return localIndexCache
    const rows = await Verification.findAll({ where: { status: 'Aprovada' }, attributes: ['city', 'profile'] })
    const states = new Map()
    const cities = new Map()
    for (const row of rows) {
      const profile = row.profile
      if (!profile || profile.status !== 'Aprovado' || (profile.publishedUntil && Date.parse(profile.publishedUntil) <= Date.now())) continue
      const registeredLocation = String(row.city || '').split(' · ')
      const state = String(registeredLocation[1] || '').slice(0, 2).toUpperCase()
      if (!brazilStateNames[state]) continue
      const cityName = state === 'DF' ? profile.neighborhood || registeredLocation[2] || profile.city : profile.city || registeredLocation[0]
      const slug = localSlug(cityName)
      if (!slug) continue
      const key = `${state}/${slug}`
      cities.set(key, { state, stateName: brazilStateNames[state], city: cityName, slug, count: (cities.get(key)?.count || 0) + 1 })
      states.set(state, { state, stateName: brazilStateNames[state], count: (states.get(state)?.count || 0) + 1 })
    }
    localIndexCache = { states: [...states.values()].sort((a, b) => a.stateName.localeCompare(b.stateName, 'pt-BR')), cities: [...cities.values()].sort((a, b) => a.city.localeCompare(b.city, 'pt-BR')) }
    localIndexCacheUntil = Date.now() + 5 * 60 * 1000
    return localIndexCache
  }
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send([
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api/',
      ...(publicSiteOrigin ? [`Sitemap: ${publicSiteOrigin}/sitemap.xml`] : [])
    ].join('\n') + '\n')
  })
  app.get('/sitemap.xml', async (_req, res, next) => {
    if (!publicSiteOrigin) return publicError(res, 503, 'APP_ORIGIN precisa apontar para o domÃ­nio pÃºblico para gerar o sitemap.')
    try {
      const locations = await getLocalIndex()
      const urls = [new URL('/', publicSiteOrigin).href, ...locations.states.map(item => new URL(`/cidades/${item.state.toLowerCase()}`, publicSiteOrigin).href), ...locations.cities.map(item => new URL(`/cidades/${item.state.toLowerCase()}/${item.slug}`, publicSiteOrigin).href)]
      res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>${xmlEscape(url)}</loc></url>`).join('')}</urlset>`)
    } catch (error) { next(error) }
  })

  if (config.serveClient !== 'false') {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    const clientDist = path.join(root, 'front-end', 'dist')
    app.use(express.static(clientDist, {
      index: false,
      fallthrough: true,
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        const fileName = path.basename(filePath)
        if (/-[A-Za-z0-9_-]{8,}\.(?:js|css|map)$/.test(fileName)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        else if (fileName.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache')
        else res.setHeader('Cache-Control', 'public, max-age=3600')
      }
    }))
    app.get(/^\/cidades\/([a-z]{2})(?:\/([^/]+))?\/?$/i, async (req, res, next) => {
      try {
        const state = String(req.params[0] || '').toUpperCase()
        const slug = req.params[1] ? decodeURIComponent(req.params[1]) : ''
        const locations = await getLocalIndex()
        const stateLocation = locations.states.find(item => item.state === state)
        const cityLocation = slug ? locations.cities.find(item => item.state === state && item.slug === localSlug(slug)) : null
        if (!stateLocation || (slug && !cityLocation)) return res.status(404).type('text/plain').send('Localidade sem anúncios ativos.')
        const locationName = cityLocation?.city || stateLocation.stateName
        const title = `Anúncios em ${locationName} | Fogo & Paixão`
        const description = `Consulte anúncios independentes publicados em ${locationName}. A busca oferece filtros por localização, preço e atendimento; o acesso aos perfis requer verificação manual de maioridade.`
        const url = new URL(`/cidades/${state.toLowerCase()}${slug ? `/${localSlug(slug)}` : ''}`, publicSiteOrigin || config.appOrigin || 'http://localhost').href
        const structuredData = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url, about: { '@type': cityLocation ? (state === 'DF' ? 'AdministrativeArea' : 'City') : 'AdministrativeArea', name: locationName, containedInPlace: cityLocation ? { '@type': 'AdministrativeArea', name: stateLocation.stateName } : undefined } }
        const jsonLd = JSON.stringify(structuredData).replace(/</g, '\\u003c')
        const bootstrap = `<main class="local-page-bootstrap"><div class="eyebrow">BUSCA LOCAL · ${htmlEscape(stateLocation.state)}</div><h1>${htmlEscape(cityLocation ? `Anúncios em ${cityLocation.city}` : `Anúncios em ${stateLocation.stateName}`)}</h1><p>${htmlEscape(description)}</p><p>Os perfis e seus dados só são carregados após a verificação manual de maioridade.</p></main>`
        const indexPath = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'front-end', 'dist', 'index.html')
        let html = await readFile(indexPath, 'utf8')
        html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(title)}</title>`)
          .replace(/<meta name="description" content="[^"]*"\s*\/?\s*>/i, `<meta name="description" content="${htmlEscape(description)}" />`)
          .replace(/<meta property="og:title" content="[^"]*"\s*\/?\s*>/i, `<meta property="og:title" content="${htmlEscape(title)}" />`)
          .replace(/<meta property="og:description" content="[^"]*"\s*\/?\s*>/i, `<meta property="og:description" content="${htmlEscape(description)}" />`)
          .replace('</head>', `<link rel="canonical" href="${htmlEscape(url)}"><script id="local-page-structured-data" type="application/ld+json">${jsonLd}</script></head>`)
        html = html.replace('<div id="root"></div>', `<div id="root">${bootstrap}</div>`)
        res.set({ 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' }).type('html').send(html)
      } catch (error) { next(error) }
    })
    app.get(/.*/, (req, res, next) => {
      if (req.path.startsWith('/api/')) return next()
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(path.join(clientDist, req.path.startsWith('/admin') ? 'admin.html' : 'index.html'))
    })
  }
  app.use((error, _req, res, _next) => {
    if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 600) return publicError(res, error.status, error.message)
    if (error?.type === 'entity.parse.failed') return publicError(res, 400, 'Corpo JSON invalido.')
    if (['SequelizeConnectionError', 'SequelizeConnectionAcquireTimeoutError', 'ConnectionAcquireTimeoutError'].includes(error?.name)) return publicError(res, 503, 'Servico temporariamente indisponivel. Tente novamente.')
    if (error?.type === 'entity.too.large') return publicError(res, 413, 'Envio muito grande. Reduza o tamanho das imagens.')
    if (error?.name === 'SequelizeUniqueConstraintError') return publicError(res, 409, 'Este registro jÃ¡ existe.')
    console.error('API error:', error?.message || error)
    publicError(res, 500, 'Erro interno. Tente novamente.')
  })
  const cleanupExpiredIdentityMedia = async () => {
      const retentionDays = config.identityMediaRetentionDays || 30
      const cutoff = new Date(Date.now() - retentionDays * 86400000)
      const staleApplications = await Verification.findAll({ where: { status: 'Em análise', activatedAt: null, createdAt: { [Op.lt]: cutoff } }, attributes: ['id'] })
      for (const { id } of staleApplications) {
        await sequelize.transaction(async transaction => {
          const options = { where: { verificationId: id }, transaction }
          await Session.destroy({ where: { userId: id }, transaction })
          await PasswordReset.destroy(options)
          await Report.destroy({ where: { profileId: id }, transaction })
          await Metric.destroy({ where: { profileId: id }, transaction })
          await VipPhoto.destroy(options)
          await Verification.destroy({ where: { id }, transaction })
        })
      }
      await VipBuyerVerification.destroy({ where: { status: 'Em análise', createdAt: { [Op.lt]: cutoff } } })
      const rows = await Verification.findAll({ where: { [Op.or]: [{ documentImage: { [Op.ne]: null } }, { selfieImage: { [Op.ne]: null } }] } })
      for (const row of rows) {
        let changed = false
        if (row.status === 'Reprovada' || row.identityVerifiedAt || new Date(row.createdAt) < cutoff) {
          if (row.documentImage) { row.documentImage = null; changed = true }
        }
        const expiry = row.selfieRetentionExpiresAt || (row.identityVerifiedAt ? new Date(new Date(row.identityVerifiedAt).getTime() + retentionDays * 86400000) : cutoff)
        if (row.profile?.photoVerifiedAt || row.status === 'Reprovada' || new Date(expiry) <= new Date()) {
          if (row.selfieImage) { row.selfieImage = null; row.mediaPurgedAt = new Date(); changed = true }
        }
        if (changed) await row.save()
      }
  }
  const runCleanup = () => cleanupExpiredIdentityMedia().catch(error => console.error('Identity media retention cleanup failed:', error?.message || error))
  app.locals.startIdentityMediaRetention = () => {
    void runCleanup()
    const cleanupTimer = setInterval(runCleanup, 60 * 60 * 1000)
    cleanupTimer.unref?.()
    return cleanupTimer
  }
  return app
}
