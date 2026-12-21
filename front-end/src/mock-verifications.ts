import { queueOfflineSubmission } from './offline-queue'

export type VerificationStatus = 'Em análise' | 'Aprovada' | 'Reprovada'
export type AdvertiserProfileStatus = 'Rascunho' | 'Em revisão' | 'Aguardando pagamento' | 'Aprovado' | 'Pausado pela anunciante' | 'Ajustes solicitados' | 'Ocultado por moderação'
export type PublicationPayment = { status: 'Pendente' | 'Pago' | 'Cortesia'; amount: number; baseAmount?: number; campaignDiscountPercent?: number; campaignDiscountLabel?: string; specialDiscountPercent?: number; specialDiscountLabel?: string; txid?: string; pixCopiaECola?: string; qrCode?: string; createdAt: string; paidAt?: string; paidBy?: string }
export type PublicBillingConfig = { basePriceBrl: number; freePublications: number; campaignDiscountPercent: number; campaignDiscountLabel: string; chargesEnabled: boolean; effectivePriceBrl: number; profileHighlightPriceBrl?: number; profileHighlightDurationDays?: number }
export type FeaturedPromotion = { status: 'Pendente' | 'Pago'; amount: number; txid: string; pixCopiaECola?: string; qrCode?: string; durationDays: number; requestedAt: string; featuredUntil?: string; paidAt?: string }
export type AdminHighlight = { id: string; name: string; city: string; amount: number; txid: string; requestedAt: string }
export type VipPhotoStatus = 'Em análise' | 'Aprovada' | 'Reprovada' | 'Suspensa'
export type VipPhoto = { id: string; mimeType: string; status: VipPhotoStatus; reviewFeedback?: string; rightsAcceptedAt?: string | null; rightsPolicyVersion?: string | null; rightsDeclaration?: string | null; imageSha256?: string | null; createdAt: string }
export type AdminVipPhoto = VipPhoto & { verificationId: string; applicant: string; displayName: string; reviewedBy?: string | null; reviewedAt?: string | null }
export type VisitorAgeVerification = { id: string; name: string; email: string; status: VerificationStatus; ageVerifiedAt?: string | null; hasDocumentImage: boolean; hasSelfieImage: boolean; createdAt: string }
export type VipPurchase = { id: string; verificationId?: string; buyerEmail?: string; displayName?: string; amount: number; status: 'Pendente' | 'Pago' | 'Cancelado'; txid?: string; createdAt?: string; photos?: { id: string; mimeType: string }[]; paidAt?: string }

export type AdvertiserProfile = {
  displayName: string
  city: string
  publicState?: string
  neighborhood: string
  description: string
  contact: string
  photos: string[]
  videoUrl: string
  pricePerHour: string
  pricePerTwoHours: string
  pricePerNight: string
  priceAtAdvertiserLocation: string
  priceAtClientLocation: string
  serviceLocations: string[]
  paymentMethods: string[]
  heightCm: string
  weightKg: string
  age: string
  gender: string
  shoeSize: string
  ethnicity: string
  hairColor: string
  hairLength: string
  eyeColor: string
  orientation: string
  tattoos: string
  piercings: string
  anatomy: string
  availableForTravel: boolean
  languages: string[]
  services: Record<string, 'available' | 'upon-request' | 'unavailable'>
  status: AdvertiserProfileStatus
  updatedAt: string
  publishedUntil?: string
  lastConfirmedAt?: string
  photoVerifiedAt?: string | null
  identityVerifiedAt?: string | null
  ageVerifiedAt?: string | null
  photoRightsAcceptances?: { policyVersion: string; declaration: string; acceptedAt: string; imageSha256: string[] }[]
  reviewFeedback?: string
  publicationCount?: number
  payment?: PublicationPayment | null
  vipBundlePrice?: number | string | null
  vipPhotoCount?: number
  draftProfile?: Partial<AdvertiserProfile>
  draftUpdatedAt?: string
  featuredActive?: boolean
  featuredSince?: string
  featuredPromotion?: FeaturedPromotion
}

export type ReportStatus = 'Recebida' | 'Em análise' | 'Resolvida'
export type MockReport = { id: string; profileId: string; profileName: string; city: string; reason: string; details: string; status: ReportStatus; createdAt: string; updatedAt?: string; profileStatus?: string; moderationSuspendedAt?: string | null; moderationSuspendedBy?: string | null }
export type PrivacyRequestStatus = 'Recebida' | 'Em análise' | 'Aguardando confirmação' | 'Atendida' | 'Não atendida'
export type PrivacyRequestType = 'Acesso' | 'Correção' | 'Eliminação ou bloqueio' | 'Outra'
export type PrivacyRequest = { id: string; email: string; requestType: PrivacyRequestType; details: string; status: PrivacyRequestStatus; responseSummary: string; handledBy?: string | null; handledAt?: string | null; identityConfirmedAt?: string | null; identityConfirmedBy?: string | null; closedAt?: string | null; createdAt: string; updatedAt: string }
export type PrivacyRequestSubmission = Pick<PrivacyRequest, 'email' | 'requestType' | 'details'>
export type PublicLegalContact = { businessName: string; businessDocument: string; businessAddress: string; privacyEmail: string }
export type AdvertiserMetrics = { profileViews: number; contactClicks: number }
export type AdvertiserMetricDay = AdvertiserMetrics & { date: string }
export type AdminMetrics = { total: AdvertiserMetrics; byProfile: Record<string, AdvertiserMetrics> }
export type MockVerification = {
  id: string
  applicant: string
  email: string
  emailVerifiedAt?: string | null
  emailVerificationMethod?: 'google' | 'email-code' | null
  whatsapp?: string
  city: string
  status: VerificationStatus
  createdAt: string
  documentImage?: string
  selfieImage?: string
  hasDocumentImage?: boolean
  hasSelfieImage?: boolean
  invitationToken?: string
  invitationExpiresAt?: string
  activatedAt?: string
  identityVerifiedAt?: string | null
  ageVerifiedAt?: string | null
  mediaPurgedAt?: string | null
  profile?: AdvertiserProfile
}
export type PublishedAdvertiser = { id: string; status: 'Aprovada'; profile: AdvertiserProfile }
export type AdminVerification = MockVerification & { hasDocumentImage: boolean; hasSelfieImage: boolean }
export type VerificationSubmission = Pick<MockVerification, 'applicant' | 'email' | 'city' | 'whatsapp'> & { documentImage: string; selfieImage: string; googleCredential?: string; emailVerificationToken?: string }

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')
  const readOnly = !init.method || init.method.toUpperCase() === 'GET'
  const attempts = readOnly ? 3 : 1
  let response: Response | undefined
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      response = await fetch(path, {
        ...init,
        credentials: 'include',
        headers,
        signal: init.signal || AbortSignal.timeout(15_000)
      })
      if (!readOnly || ![502, 503, 504].includes(response.status) || attempt === attempts - 1) break
    } catch (error) {
      if (!readOnly) {
        if (typeof init.body === 'string' && !init.signal?.aborted) {
          try { throw await queueOfflineSubmission(path, (init.method || 'POST').toUpperCase(), init.body) }
          catch (queueError) { if (queueError instanceof Error && queueError.name === 'OfflineSubmissionQueuedError') throw queueError }
        }
        throw error
      }
      if (attempt === attempts - 1 || init.signal?.aborted) throw error
    }
    await new Promise(resolve => window.setTimeout(resolve, 250 * (2 ** attempt) + Math.floor(Math.random() * 100)))
  }
  if (!response) throw new Error('Serviço indisponível. Tente novamente.')
  const result = await response.json().catch(() => ({})) as { error?: string | { code?: string; message?: string } } & T
  if (!response.ok) {
    const error = result.error
    const message = typeof error === 'string' ? error : error?.message
    if ([502, 503, 504].includes(response.status) && typeof init.body === 'string') throw await queueOfflineSubmission(path, (init.method || 'POST').toUpperCase(), init.body)
    const apiError = new Error(message || `Falha na API (${response.status}).`)
    if (typeof error === 'object' && error?.code) Object.assign(apiError, { code: error.code })
    throw apiError
  }
  return result
}
const json = (value: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(value) })

export const saveMockVerification = async (entry: VerificationSubmission) => {
  const result = await request<{ request: Pick<MockVerification, 'id' | 'status' | 'createdAt'> }>('/api/verifications', json(entry))
  return result.request
}
export const requestAdvertiserSignupEmailCode = (email: string) => request<{ challengeId: string; emailHint: string }>('/api/advertiser/signup/email/request-code', json({ email }))
export const verifyAdvertiserSignupEmailCode = (challengeId: string, code: string) => request<{ email: string; signupToken: string }>('/api/advertiser/signup/email/verify-code', json({ challengeId, code }))
export const listMockVerifications = async () => (await request<{ requests: AdminVerification[] }>('/api/admin/verifications')).requests
export const listMockProfiles = async () => (await request<{ profiles: PublishedAdvertiser[] }>('/api/profiles')).profiles
export const submitVisitorAgeVerification = async (data: { name: string; email: string; documentImage: string; selfieImage: string }) => request<{ verification: { id: string; status: VerificationStatus } }>('/api/visitor/age-verification', json(data))
export const getVisitorAgeVerification = async () => request<{ verification: { id: string; status: VerificationStatus; ageVerifiedAt?: string | null } }>('/api/visitor/age-verification')
export const createVipPurchase = async (profileId: string) => request<{ purchase: VipPurchase & { pixCopiaECola: string; qrCode: string } }>(`/api/profiles/${encodeURIComponent(profileId)}/vip-purchases`, json({}))
export const getVipPurchase = async (id: string) => request<{ purchase: VipPurchase }>(`/api/vip-purchases/${encodeURIComponent(id)}`)
export const vipPurchasePhotoUrl = (id: string, photoId: string) => `/api/vip-purchases/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`
export const fetchVipPurchasePhoto = async (id: string, photoId: string) => {
  const response = await fetch(vipPurchasePhotoUrl(id, photoId), { credentials: 'include', signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('Não foi possível carregar uma foto comprada.')
  return URL.createObjectURL(await response.blob())
}
export const adminSession = () => request<{ authenticated: boolean; email: string | null }>('/api/admin/session')
export const adminLogin = (email: string, password: string) => request<{ authenticated: boolean; email: string }>('/api/admin/login', json({ email, password }))
export const adminLogout = () => request<{ authenticated: boolean }>('/api/admin/logout', { method: 'POST' })
export const advertiserLogout = () => request<{ authenticated: boolean }>('/api/advertiser/logout', { method: 'POST' })
export const confirmMockAdvertiserActive = async () => (await request<{ profile: AdvertiserProfile }>('/api/advertiser/profile/confirm-active', { method: 'POST' })).profile
export const setMockAdvertiserAvailability = async (active: boolean) => (await request<{ profile: AdvertiserProfile }>('/api/advertiser/profile/availability', { method: 'POST', body: JSON.stringify({ active }) })).profile
export const createAdvertiserHighlight = async () => (await request<{ promotion: FeaturedPromotion }>('/api/advertiser/highlight', { method: 'POST', body: JSON.stringify({}) })).promotion
export const listAdminHighlights = async () => (await request<{ highlights: AdminHighlight[] }>('/api/admin/highlights')).highlights
export const confirmAdminHighlight = async (id: string) => request<{ confirmed: boolean }>(`/api/admin/highlights/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({}) })

export const findMockInvitation = async (token: string) => (await request<{ invitation: Pick<MockVerification, 'id' | 'applicant'> & { invitationExpiresAt: string } }>(`/api/advertiser/invitations/${encodeURIComponent(token)}`)).invitation
export const approveMockVerification = async (id: string) => (await request<{ request: MockVerification; invitationToken?: string }>(`/api/admin/verifications/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'Aprovada' }) })).request
export const updateMockVerification = async (id: string, status: VerificationStatus) => (await request<{ request: MockVerification }>(`/api/admin/verifications/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) })).request
export const activateMockAdvertiser = async (token: string, password: string) => (await request<{ id: string }>('/api/advertiser/activate', json({ token, password }))).id
export const verifyGoogleAdvertiserIdentity = (credential: string) => request<{ email: string; name: string }>('/api/advertiser/google/identity', json({ credential }))
export const authenticateMockAdvertiser = (email: string, password: string) => request<{ id: string }>('/api/advertiser/login', json({ email, password }))
export const authenticateAdvertiserWithGoogle = (credential: string) => request<{ id: string }>('/api/advertiser/login/google', json({ credential }))
export const requestMockPasswordReset = (email: string) => request<{ requested: boolean; message: string }>('/api/advertiser/password-reset/request', json({ email }))
export const resetMockAdvertiserPassword = async (email: string, code: string, password: string) => {
  await request<{ changed: boolean }>('/api/advertiser/password-reset/confirm', json({ email, code, password }))
}
export const getMockAdvertiser = async (_id: string) => (await request<{ advertiser: MockVerification }>('/api/advertiser/me')).advertiser
export const uploadAdvertiserComparisonSelfie = async (image: string) => request<{ hasSelfieImage: boolean; selfieRetentionExpiresAt: string }>('/api/advertiser/identity/selfie', json({ image }))
export const saveMockAdvertiserProfile = async (_id: string, profile: Omit<AdvertiserProfile, 'status' | 'updatedAt' | 'lastConfirmedAt' | 'photoVerifiedAt' | 'identityVerifiedAt' | 'ageVerifiedAt'>, submitForReview: boolean, imageRightsAccepted = false) =>
  (await request<{ profile: AdvertiserProfile }>('/api/advertiser/profile', { method: 'PUT', body: JSON.stringify({ profile, submitForReview, imageRightsAccepted }) })).profile
export const reviewMockAdvertiserProfile = async (id: string, status: Extract<AdvertiserProfileStatus, 'Aprovado' | 'Ajustes solicitados'>, feedback = '') => {
  await request<{ profile: AdvertiserProfile }>(`/api/admin/profiles/${encodeURIComponent(id)}/review`, { method: 'PATCH', body: JSON.stringify({ status, feedback }) })
}
export const getPublicBillingConfig = () => request<PublicBillingConfig>('/api/billing/config')
export const listAdvertiserVipPhotos = async () => (await request<{ photos: VipPhoto[] }>('/api/advertiser/vip-photos')).photos
export const uploadAdvertiserVipPhoto = async (image: string, rightsAccepted: boolean) => (await request<{ photo: VipPhoto }>('/api/advertiser/vip-photos', json({ image, rightsAccepted }))).photo
export const deleteAdvertiserVipPhoto = async (id: string) => request<{ deleted: boolean }>(`/api/advertiser/vip-photos/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const listAdminVipPhotos = async () => (await request<{ photos: AdminVipPhoto[] }>('/api/admin/vip-photos')).photos
export const listAdminVisitorAgeVerifications = async () => (await request<{ verifications: VisitorAgeVerification[] }>('/api/admin/visitor-age-verifications')).verifications
export const reviewAdminVisitorAgeVerification = async (id: string, status: Extract<VerificationStatus, 'Aprovada' | 'Reprovada'>) => request<{ verification: { id: string; status: VerificationStatus; ageVerifiedAt?: string | null } }>(`/api/admin/visitor-age-verifications/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) })
export const adminVisitorVerificationImageUrl = (id: string, kind: 'document' | 'selfie') => `/api/admin/visitor-age-verifications/${encodeURIComponent(id)}/${kind}`
export const listAdminVipPurchases = async () => (await request<{ purchases: VipPurchase[] }>('/api/admin/vip-purchases')).purchases
export const confirmAdminVipPurchase = async (id: string) => request<{ purchase: VipPurchase }>(`/api/admin/vip-purchases/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'Pago' }) })
export const reviewAdminVipPhoto = async (id: string, status: Extract<VipPhotoStatus, 'Aprovada' | 'Reprovada' | 'Suspensa'>, feedback = '') => request<{ photo: Pick<VipPhoto, 'id' | 'status' | 'reviewFeedback'> }>(`/api/admin/vip-photos/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status, feedback }) })
export const confirmMockPublicationPayment = async (id: string) => {
  return (await request<{ profile: AdvertiserProfile }>(`/api/admin/profiles/${encodeURIComponent(id)}/payment`, { method: 'PATCH' })).profile
}
export const saveMockReport = async (entry: Pick<MockReport, 'profileId' | 'profileName' | 'city' | 'reason' | 'details'>) =>
  (await request<{ report: MockReport }>('/api/reports', json(entry))).report
export const listMockReports = async () => (await request<{ reports: MockReport[] }>('/api/admin/reports')).reports
export const updateMockReportStatus = async (id: string, status: ReportStatus) => {
  await request<{ report: MockReport }>(`/api/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) })
}
export const moderateReportedProfile = async (id: string, action: 'hide' | 'restore') => (await request<{ report: MockReport }>(`/api/admin/reports/${encodeURIComponent(id)}/moderation`, { method: 'PATCH', body: JSON.stringify({ action }) })).report
export const getPublicLegalContact = () => request<PublicLegalContact>('/api/legal/contact')
export const submitPrivacyRequest = async (entry: PrivacyRequestSubmission) => (await request<{ request: Pick<PrivacyRequest, 'id' | 'status' | 'requestType' | 'createdAt'> }>('/api/privacy/requests', json(entry))).request
export const listPrivacyRequests = async () => (await request<{ requests: PrivacyRequest[] }>('/api/admin/privacy/requests')).requests
export const updatePrivacyRequest = async (id: string, update: Pick<PrivacyRequest, 'status' | 'responseSummary'> & { identityConfirmed: boolean }) => (await request<{ request: PrivacyRequest }>(`/api/admin/privacy/requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(update) })).request
export const trackMockAdvertiserMetric = async (profileId: string, metric: keyof AdvertiserMetrics) => {
  await request<{ recorded: boolean }>(`/api/profiles/${encodeURIComponent(profileId)}/metrics/${metric}`, { method: 'POST' })
}
export const getMockAdvertiserMetrics = async (_profileId: string) => (await request<{ metrics: AdvertiserMetrics }>('/api/advertiser/metrics')).metrics
export const getMockAdvertiserMetricsHistory = async (days = 30) => (await request<{ history: AdvertiserMetricDay[] }>(`/api/advertiser/metrics/history?days=${days}`)).history
export const getAdminMetrics = async () => (await request<{ metrics: AdminMetrics }>('/api/admin/metrics')).metrics
export const deleteMockVerification = async (id: string) => {
  await request<{ deleted: boolean }>(`/api/admin/verifications/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

