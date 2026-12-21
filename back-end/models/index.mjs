import { DataTypes } from 'sequelize'

export const defineModels = sequelize => {
  const Verification = sequelize.define('Verification', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    applicant: { type: DataTypes.STRING(100), allowNull: false },
    email: { type: DataTypes.STRING(254), allowNull: false },
    emailVerifiedAt: { type: DataTypes.DATE },
    emailVerificationMethod: { type: DataTypes.STRING(20) },
    whatsapp: { type: DataTypes.STRING(20), allowNull: true },
    city: { type: DataTypes.STRING(100), allowNull: false },
    status: { type: DataTypes.ENUM('Em análise', 'Aprovada', 'Reprovada'), allowNull: false, defaultValue: 'Em análise' },
    identityVerifiedAt: { type: DataTypes.DATE },
    ageVerifiedAt: { type: DataTypes.DATE },
    documentImage: { type: DataTypes.TEXT, allowNull: true },
    selfieImage: { type: DataTypes.TEXT, allowNull: true },
    selfieCapturedAt: { type: DataTypes.DATE },
    selfieRetentionExpiresAt: { type: DataTypes.DATE },
    mediaPurgedAt: { type: DataTypes.DATE },
    invitationTokenHash: { type: DataTypes.STRING(64) },
    invitationTokenEncrypted: { type: DataTypes.STRING(512) },
    invitationExpiresAt: { type: DataTypes.DATE },
    activatedAt: { type: DataTypes.DATE },
    passwordHash: { type: DataTypes.STRING(100) },
    profile: { type: DataTypes.JSONB }
  }, { indexes: [{ fields: ['email'] }, { fields: ['status'] }] })

  const Report = sequelize.define('Report', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    profileId: { type: DataTypes.UUID, allowNull: false },
    profileName: { type: DataTypes.STRING(100), allowNull: false },
    city: { type: DataTypes.STRING(100), allowNull: false },
    reason: { type: DataTypes.STRING(100), allowNull: false },
    details: { type: DataTypes.STRING(1500), allowNull: false, defaultValue: '' },
    status: { type: DataTypes.ENUM('Recebida', 'Em análise', 'Resolvida'), allowNull: false, defaultValue: 'Recebida' }
  }, { indexes: [{ fields: ['status'] }, { fields: ['createdAt'] }] })

  const Metric = sequelize.define('Metric', {
    profileId: { type: DataTypes.UUID, primaryKey: true },
    profileViews: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    contactClicks: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  })

  const MetricDaily = sequelize.define('MetricDaily', {
    profileId: { type: DataTypes.UUID, primaryKey: true },
    metricDate: { type: DataTypes.DATEONLY, primaryKey: true },
    profileViews: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    contactClicks: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  }, { indexes: [{ unique: true, fields: ['profileId', 'metricDate'] }, { fields: ['metricDate'] }] })

  const Session = sequelize.define('Session', {
    tokenHash: { type: DataTypes.STRING(64), primaryKey: true },
    userType: { type: DataTypes.ENUM('admin', 'advertiser'), allowNull: false },
    userId: { type: DataTypes.UUID },
    email: { type: DataTypes.STRING(254) },
    expiresAt: { type: DataTypes.DATE, allowNull: false }
  }, { indexes: [{ fields: ['expiresAt'] }] })

  const PasswordReset = sequelize.define('PasswordReset', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    verificationId: { type: DataTypes.UUID, allowNull: false },
    purpose: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'password-reset' },
    codeHash: { type: DataTypes.STRING(64), allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    usedAt: { type: DataTypes.DATE },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  }, { indexes: [{ fields: ['verificationId', 'expiresAt'] }] })

  const AdvertiserSignupChallenge = sequelize.define('AdvertiserSignupChallenge', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    email: { type: DataTypes.STRING(254), allowNull: false },
    codeHash: { type: DataTypes.STRING(64), allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    usedAt: { type: DataTypes.DATE },
    verifiedAt: { type: DataTypes.DATE },
    signupTokenHash: { type: DataTypes.STRING(64) },
    signupTokenExpiresAt: { type: DataTypes.DATE },
    submittedAt: { type: DataTypes.DATE }
  }, { indexes: [{ fields: ['email', 'expiresAt'] }, { fields: ['signupTokenHash'] }] })

  const VipPhoto = sequelize.define('VipPhoto', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    verificationId: { type: DataTypes.UUID, allowNull: false },
    mimeType: { type: DataTypes.STRING(40), allowNull: false },
    imageEncrypted: { type: DataTypes.TEXT, allowNull: false },
    rightsAcceptedAt: { type: DataTypes.DATE },
    rightsPolicyVersion: { type: DataTypes.STRING(40) },
    rightsDeclaration: { type: DataTypes.STRING(500) },
    imageSha256: { type: DataTypes.STRING(64) },
    status: { type: DataTypes.ENUM('Em análise', 'Aprovada', 'Reprovada', 'Suspensa'), allowNull: false, defaultValue: 'Em análise' },
    reviewFeedback: { type: DataTypes.STRING(1000), allowNull: false, defaultValue: '' },
    reviewedBy: { type: DataTypes.STRING(254) },
    reviewedAt: { type: DataTypes.DATE }
  }, { indexes: [{ fields: ['verificationId', 'status'] }, { fields: ['createdAt'] }] })

  const VipPurchase = sequelize.define('VipPurchase', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    verificationId: { type: DataTypes.UUID, allowNull: false },
    buyerEmail: { type: DataTypes.STRING(254), allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    photoIds: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    status: { type: DataTypes.ENUM('Pendente', 'Pago', 'Cancelado'), allowNull: false, defaultValue: 'Pendente' },
    txid: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    pixCopiaECola: { type: DataTypes.TEXT, allowNull: false },
    qrCode: { type: DataTypes.TEXT, allowNull: false },
    accessTokenHash: { type: DataTypes.STRING(64), allowNull: false },
    paidAt: { type: DataTypes.DATE },
    paidBy: { type: DataTypes.STRING(254) }
  }, { indexes: [{ fields: ['verificationId', 'status'] }, { fields: ['buyerEmail'] }, { fields: ['createdAt'] }] })

  const VipBuyerVerification = sequelize.define('VipBuyerVerification', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    buyerName: { type: DataTypes.STRING(100), allowNull: false },
    buyerEmail: { type: DataTypes.STRING(254), allowNull: false },
    documentImage: { type: DataTypes.TEXT },
    selfieImage: { type: DataTypes.TEXT },
    accessTokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    status: { type: DataTypes.ENUM('Em análise', 'Aprovada', 'Reprovada'), allowNull: false, defaultValue: 'Em análise' },
    ageVerifiedAt: { type: DataTypes.DATE },
    reviewedAt: { type: DataTypes.DATE },
    reviewedBy: { type: DataTypes.STRING(254) }
  }, { indexes: [{ fields: ['buyerEmail'] }, { fields: ['status'] }, { fields: ['createdAt'] }] })

  const PrivacyRequest = sequelize.define('PrivacyRequest', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    email: { type: DataTypes.STRING(254), allowNull: false },
    requestType: { type: DataTypes.ENUM('Acesso', 'Correção', 'Eliminação ou bloqueio', 'Outra'), allowNull: false },
    details: { type: DataTypes.STRING(1500), allowNull: false },
    status: { type: DataTypes.ENUM('Recebida', 'Em análise', 'Aguardando confirmação', 'Atendida', 'Não atendida'), allowNull: false, defaultValue: 'Recebida' },
    responseSummary: { type: DataTypes.STRING(1500), allowNull: false, defaultValue: '' },
    handledBy: { type: DataTypes.STRING(254) },
    handledAt: { type: DataTypes.DATE },
    identityConfirmedAt: { type: DataTypes.DATE },
    identityConfirmedBy: { type: DataTypes.STRING(254) },
    closedAt: { type: DataTypes.DATE }
  }, { indexes: [{ fields: ['status'] }, { fields: ['email'] }, { fields: ['createdAt'] }] })

  const OfflineSubmission = sequelize.define('OfflineSubmission', {
    id: { type: DataTypes.UUID, primaryKey: true },
    fingerprint: { type: DataTypes.STRING(64), allowNull: false },
    responseStatus: { type: DataTypes.INTEGER, allowNull: false },
    responseBody: { type: DataTypes.JSONB, allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false }
  }, { indexes: [{ fields: ['expiresAt'] }] })

  Verification.hasMany(Report, { foreignKey: 'profileId', onDelete: 'CASCADE' })
  Verification.hasOne(Metric, { foreignKey: 'profileId', onDelete: 'CASCADE' })
  Verification.hasMany(VipPhoto, { foreignKey: 'verificationId', onDelete: 'CASCADE' })
  VipPhoto.belongsTo(Verification, { foreignKey: 'verificationId' })
  Verification.hasMany(VipPurchase, { foreignKey: 'verificationId', onDelete: 'CASCADE' })
  VipPurchase.belongsTo(Verification, { foreignKey: 'verificationId' })
  return { Verification, Report, Metric, MetricDaily, Session, PasswordReset, AdvertiserSignupChallenge, VipPhoto, VipPurchase, VipBuyerVerification, PrivacyRequest, OfflineSubmission }
}
