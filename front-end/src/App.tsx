import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './app.css'
import './ad-plans.css'
import { createVipPurchase, fetchVipPurchasePhoto, getPublicBillingConfig, getPublicLegalContact, getVisitorAgeVerification, getVipPurchase, listMockProfiles, requestAdvertiserSignupEmailCode, saveMockReport, saveMockVerification, submitPrivacyRequest as createPrivacyRequest, submitVisitorAgeVerification, trackMockAdvertiserMetric, verifyAdvertiserSignupEmailCode, verifyGoogleAdvertiserIdentity } from './mock-verifications'
import type { AdvertiserProfile, PrivacyRequestType, PublishedAdvertiser, PublicBillingConfig, PublicLegalContact } from './mock-verifications'
import { mockProfiles } from './mocks/profiles'
import AdvertiserPortal from './AdvertiserPortal'
import BrandSignature from './BrandSignature'
import { renderGoogleIdentityButton } from './google-identity'
import { getOfflineQueueCount, offlineQueueChangedEvent } from './offline-queue'

type Profile = { id: number | string; name: string; age: number; gender: 'Mulheres' | 'Homens' | 'Trans'; city: string; state: string; area: string; price: string; rating: string; reviews: number; tag: string; image: string; gallery?: readonly string[]; color: string; details?: AdvertiserProfile }
const BRASILIA_ENTORNO = [
  { city: 'Brasília', state: 'DF' },
  ...["Abadiânia", "Água Fria de Goiás", "Águas Lindas de Goiás", "Alexânia", "Alto Paraíso de Goiás", "Alvorada do Norte", "Barro Alto", "Cabeceiras", "Cavalcante", "Cidade Ocidental", "Cocalzinho de Goiás", "Corumbá de Goiás", "Cristalina", "Flores de Goiás", "Formosa", "Goianésia", "Luziânia", "Mimoso de Goiás", "Niquelândia", "Novo Gama", "Padre Bernardo", "Pirenópolis", "Planaltina", "Santo Antônio do Descoberto", "São João d’Aliança", "Simolândia", "Valparaíso de Goiás", "Vila Boa", "Vila Propício"].map(city => ({ city, state: 'GO' })),
  ...['Arinos', 'Buritis', 'Cabeceira Grande', 'Unaí'].map(city => ({ city, state: 'MG' }))
]
const BRASILIA_ENTORNO_NAMES = BRASILIA_ENTORNO.map(item => item.city)
const BRAZIL_STATES = [['AC','Acre'],['AL','Alagoas'],['AP','Amapá'],['AM','Amazonas'],['BA','Bahia'],['CE','Ceará'],['DF','Distrito Federal'],['ES','Espírito Santo'],['GO','Goiás'],['MA','Maranhão'],['MT','Mato Grosso'],['MS','Mato Grosso do Sul'],['MG','Minas Gerais'],['PA','Pará'],['PB','Paraíba'],['PR','Paraná'],['PE','Pernambuco'],['PI','Piauí'],['RJ','Rio de Janeiro'],['RN','Rio Grande do Norte'],['RS','Rio Grande do Sul'],['RO','Rondônia'],['RR','Roraima'],['SC','Santa Catarina'],['SP','São Paulo'],['SE','Sergipe'],['TO','Tocantins']] as const
const BRASILIA_REGIONS = ["Água Quente","Águas Claras","Arapoanga","Arniqueira","Brazlândia","Candangolândia","Ceilândia","Cruzeiro","Fercal","Gama","Guará","Itapoã","Jardim Botânico","Lago Norte","Lago Sul","Núcleo Bandeirante","Park Way","Paranoá","Planaltina","Plano Piloto","Recanto das Emas","Riacho Fundo","Riacho Fundo II","Samambaia","Santa Maria","São Sebastião","SCIA/Estrutural","SIA","Sobradinho","Sobradinho II","Sol Nascente/Pôr do Sol","Sudoeste/Octogonal","Taguatinga","Varjão","Vicente Pires"]
const priceText = (value: string) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const trustDate = (value?: string | null) => value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : ''
const compressVerificationImage = async (file: File) => {
  if (!file.type.startsWith('image/') || file.size > 12_000_000) throw new Error('Escolha uma imagem válida de até 12 MB.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.78)
}
const profileCardFromRecord = (record: PublishedAdvertiser): Profile | null => {
  const details = record.profile
  if (details?.status !== 'Aprovado') return null
  const cityParts = details.city.split(' · ')
  const city = cityParts[0]
  const cityKey = details.city.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const state = details.publicState || (cityParts.length > 1 ? cityParts[1].slice(0, 2) : BRASILIA_ENTORNO.find(item => item.city === details.city)?.state || ({ 'Sao Paulo': 'SP', 'Rio de Janeiro': 'RJ', 'Belo Horizonte': 'MG', Curitiba: 'PR', Florianopolis: 'SC', Brasilia: 'DF', Salvador: 'BA' } as Record<string, string>)[cityKey] || '')
  const gender = details.gender.toLowerCase().includes('trans') ? 'Trans' : details.gender.toLowerCase().includes('mascul') ? 'Homens' : 'Mulheres'
  return { id: record.id, name: details.displayName, age: Number(details.age), gender, city, state, area: details.neighborhood || (cityParts[1] === 'DF' ? cityParts[2] || '' : ''), price: priceText(details.pricePerHour), rating: '—', reviews: 0, tag: 'Perfil revisado', image: details.photos[0] || '', color: 'advertiser', details }
}
type Screen = 'explorar' | 'cidades' | 'anunciar' | 'seguranca' | 'privacidade' | 'termos' | 'entrar' | 'perfil'
const photo = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=82`
const screens: Screen[] = ['explorar', 'cidades', 'anunciar', 'seguranca', 'privacidade', 'termos', 'entrar', 'perfil']
type LocalRoute = { state: string; slug?: string }
const slugLocalidade = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const localRouteFromPath = (pathname: string): LocalRoute | null => {
  const match = pathname.match(/^\/cidades\/([a-z]{2})(?:\/([^/]+))?\/?$/i)
  return match ? { state: match[1].toUpperCase(), ...(match[2] ? { slug: slugLocalidade(decodeURIComponent(match[2])) } : {}) } : null
}
const localRouteUrl = (state: string, city?: string) => `/cidades/${state.toLocaleLowerCase('pt-BR')}${city ? `/${slugLocalidade(city)}` : ''}`
const screenFromHash = (): Screen => {
  const value = window.location.hash.slice(1) as Screen
  return screens.includes(value) ? value : 'explorar'
}

function App() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0)
  const [localRoute, setLocalRoute] = useState<LocalRoute | null>(() => localRouteFromPath(window.location.pathname))
  const [publishedProfiles, setPublishedProfiles] = useState<Profile[]>([])
  const [carouselIndex, setCarouselIndex] = useState<Record<string, number>>({})
  const profiles: Profile[] = [...(import.meta.env.DEV ? mockProfiles : []), ...publishedProfiles]
  const [city, setCity] = useState('Todas as cidades')
  const [query, setQuery] = useState('')
  const [gender, setGender] = useState('Todos')
  const [verified, setVerified] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [neighborhood, setNeighborhood] = useState('')
  const [serviceLocation, setServiceLocation] = useState('')
  const [minAge, setMinAge] = useState('')
  const [maxAge, setMaxAge] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [sortBy, setSortBy] = useState('recent')
  const [liked, setLiked] = useState<number[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [selected, setSelected] = useState<Profile | null>(null)
  const [expandedPhoto, setExpandedPhoto] = useState<string | null>(null)
  const [contactTarget, setContactTarget] = useState<Profile | null>(null)
  const [reportTarget, setReportTarget] = useState<Profile | null>(null)
  const [reportReason, setReportReason] = useState('')
  const [reportDetails, setReportDetails] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [screen, setScreen] = useState<Screen>(() => localRouteFromPath(window.location.pathname) ? 'explorar' : screenFromHash())
  const [showVerification, setShowVerification] = useState(false)
  const [verificationStatus, setVerificationStatus] = useState<'Não enviada' | 'Em análise' | 'Aprovada' | 'Reprovada'>('Não enviada')
  const [verificationRequestId, setVerificationRequestId] = useState('')
  const [draftDocument, setDraftDocument] = useState('')
  const [applicantName, setApplicantName] = useState('')
  const [applicantEmail, setApplicantEmail] = useState('')
  const [signupStep, setSignupStep] = useState<'email' | 'code' | 'details'>('email')
  const [signupChallengeId, setSignupChallengeId] = useState('')
  const [signupEmailHint, setSignupEmailHint] = useState('')
  const [signupEmailCode, setSignupEmailCode] = useState('')
  const [signupEmailToken, setSignupEmailToken] = useState('')
  const [signupEmailBusy, setSignupEmailBusy] = useState(false)
  const [signupEmailError, setSignupEmailError] = useState('')
  const [googleSignupCredential, setGoogleSignupCredential] = useState('')
  const [googleSignupBusy, setGoogleSignupBusy] = useState(false)
  const [googleSignupError, setGoogleSignupError] = useState('')
  const [applicantWhatsapp, setApplicantWhatsapp] = useState('')
  const [applicantCity, setApplicantCity] = useState('')
  const [applicantState, setApplicantState] = useState('')
  const [applicantBrasiliaRegion, setApplicantBrasiliaRegion] = useState('')
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [cameraMode, setCameraMode] = useState<'document' | 'selfie' | null>(null)
  const [capturedSelfie, setCapturedSelfie] = useState('')
  const [submittingVerification, setSubmittingVerification] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [billingConfig, setBillingConfig] = useState<PublicBillingConfig>({ basePriceBrl: 29.9, freePublications: 0, campaignDiscountPercent: 33.45, campaignDiscountLabel: 'preço de lançamento', chargesEnabled: true, effectivePriceBrl: 19.9 })
  const [legalContact, setLegalContact] = useState<PublicLegalContact>({ businessName: '', businessDocument: '', businessAddress: '', privacyEmail: '' })
  const [privacyRequestType, setPrivacyRequestType] = useState<PrivacyRequestType>('Acesso')
  const [privacyRequestEmail, setPrivacyRequestEmail] = useState('')
  const [privacyRequestDetails, setPrivacyRequestDetails] = useState('')
  const [privacyRequestSubmitting, setPrivacyRequestSubmitting] = useState(false)
  const [privacyRequestFeedback, setPrivacyRequestFeedback] = useState('')
  const [visitorAgeVerified, setVisitorAgeVerified] = useState(false)
  const [visitorAgeDialogOpen, setVisitorAgeDialogOpen] = useState(false)
  const [pendingVipProfile, setPendingVipProfile] = useState<Profile | null>(null)
  const [visitorAgeStatus, setVisitorAgeStatus] = useState('Não enviada')
  const [visitorAgeName, setVisitorAgeName] = useState('')
  const [visitorAgeEmail, setVisitorAgeEmail] = useState('')
  const [visitorAgeDocument, setVisitorAgeDocument] = useState('')
  const [visitorAgeSelfie, setVisitorAgeSelfie] = useState('')
  const [visitorAgeBusy, setVisitorAgeBusy] = useState(false)
  const [visitorAgeMessage, setVisitorAgeMessage] = useState('')
  const [vipCheckoutBusy, setVipCheckoutBusy] = useState(false)
  const [vipCheckoutOpen, setVipCheckoutOpen] = useState(false)
  const [vipPurchase, setVipPurchase] = useState<{ id: string; amount: number; status: string; pixCopiaECola: string; qrCode: string; photos?: { id: string; mimeType: string }[] } | null>(null)
  const [vipPhotoUrls, setVipPhotoUrls] = useState<string[]>([])
  const videoRef = useRef<HTMLVideoElement>(null)
  const applicantGoogleButton = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (screen !== 'anunciar' || signupStep !== 'email' || verificationStatus === 'Em análise' || !applicantGoogleButton.current) return
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) return
    let active = true
    let timer = 0
    let removeButton: () => void = () => {}
    const setup = () => {
      if (!(window as Window & { google?: unknown }).google) { timer = window.setTimeout(setup, 100); return }
      if (!applicantGoogleButton.current) return
      removeButton = renderGoogleIdentityButton(applicantGoogleButton.current, clientId, credential => {
        setGoogleSignupBusy(true)
        setGoogleSignupError('')
        verifyGoogleAdvertiserIdentity(credential).then(identity => {
          if (!active) return
          setGoogleSignupCredential(credential)
          setSignupEmailToken('')
          setApplicantEmail(identity.email)
          if (identity.name) setApplicantName(current => current || identity.name.slice(0, 100))
          setSignupStep('details')
        }).catch(error => { if (active) { setGoogleSignupCredential(''); setGoogleSignupError(error instanceof Error ? error.message : 'Não foi possível confirmar sua conta Google.') } }).finally(() => { if (active) setGoogleSignupBusy(false) })
      })
    }
    setup()
    return () => { active = false; window.clearTimeout(timer); removeButton() }
  }, [screen, signupStep, verificationStatus])

  const beginAdvertiserSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (signupStep === 'details') {
      setDraftDocument('')
      setCapturedSelfie('')
      setShowVerification(true)
      return
    }
    setSignupEmailBusy(true)
    setSignupEmailError('')
    try {
      if (signupStep === 'email') {
        const result = await requestAdvertiserSignupEmailCode(applicantEmail)
        setSignupChallengeId(result.challengeId)
        setSignupEmailHint(result.emailHint)
        setSignupEmailCode('')
        setSignupStep('code')
      } else {
        const result = await verifyAdvertiserSignupEmailCode(signupChallengeId, signupEmailCode)
        setApplicantEmail(result.email)
        setSignupEmailToken(result.signupToken)
        setGoogleSignupCredential('')
        setSignupStep('details')
      }
    } catch (error) {
      setSignupEmailError(error instanceof Error ? error.message : 'Não foi possível confirmar o e-mail.')
    } finally { setSignupEmailBusy(false) }
  }

  const resendAdvertiserSignupCode = async () => {
    setSignupEmailBusy(true)
    setSignupEmailError('')
    try {
      const result = await requestAdvertiserSignupEmailCode(applicantEmail)
      setSignupChallengeId(result.challengeId)
      setSignupEmailHint(result.emailHint)
      setSignupEmailCode('')
      setSignupEmailError('Enviamos um novo código. O anterior deixou de valer.')
    } catch (error) {
      setSignupEmailError(error instanceof Error ? error.message : 'Não foi possível reenviar o código.')
    } finally { setSignupEmailBusy(false) }
  }

  useEffect(() => {
    try {
      const savedPurchase = localStorage.getItem('vip-purchase')
      if (savedPurchase) { setVipPurchase(JSON.parse(savedPurchase)); setVipCheckoutOpen(true) }
    } catch { localStorage.removeItem('vip-purchase') }
  }, [])

  useEffect(() => {
    if (!vipPurchase || vipPurchase.status === 'Pago' || vipPurchase.status === 'Preço não definido') return
    let active = true
    const refresh = async () => {
      try {
        const result = await getVipPurchase(vipPurchase.id)
        if (!active) return
        const updated = { ...vipPurchase, ...result.purchase }
        setVipPurchase(updated)
        localStorage.setItem('vip-purchase', JSON.stringify(updated))
      } catch { /* O pedido continua salvo; a próxima atualização tentará de novo. */ }
    }
    const timer = window.setInterval(() => void refresh(), 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [vipPurchase?.id, vipPurchase?.status])

  useEffect(() => {
    if (vipPurchase?.status !== 'Pago' || !vipPurchase.photos?.length) return
    let active = true
    const urls: string[] = []
    Promise.all(vipPurchase.photos.map(item => fetchVipPurchasePhoto(vipPurchase.id, item.id))).then(loaded => {
      if (!active) { loaded.forEach(url => URL.revokeObjectURL(url)); return }
      urls.push(...loaded)
      setVipPhotoUrls(loaded)
    }).catch(error => notify(error instanceof Error ? error.message : 'Não foi possível abrir as fotos VIP.'))
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); setVipPhotoUrls([]) }
  }, [vipPurchase?.id, vipPurchase?.status, vipPurchase?.photos?.length])

  useEffect(() => {
    let active = true
    const refreshStatus = () => getVisitorAgeVerification().then(result => {
      if (!active) return
      setVisitorAgeStatus(result.verification.status)
      if (result.verification.status === 'Aprovada' && result.verification.ageVerifiedAt) setVisitorAgeVerified(true)
    }).catch(() => { if (active) setVisitorAgeStatus('Não enviada') })
    void refreshStatus()
    const timer = window.setInterval(() => { if (visitorAgeStatus === 'Em análise') void refreshStatus() }, 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [visitorAgeStatus])

  const submitVisitorAge = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setVisitorAgeBusy(true)
    setVisitorAgeMessage('')
    try {
      if (!visitorAgeDocument || !visitorAgeSelfie) throw new Error('Envie uma foto do documento e uma selfie.')
      await submitVisitorAgeVerification({ name: visitorAgeName, email: visitorAgeEmail, documentImage: visitorAgeDocument, selfieImage: visitorAgeSelfie })
      setVisitorAgeStatus('Em análise')
      setVisitorAgeMessage('Solicitação enviada. A equipe revisará seu documento e sua selfie; o acesso será liberado após a aprovação.')
      setVisitorAgeDocument('')
      setVisitorAgeSelfie('')
    } catch (error) { setVisitorAgeMessage(error instanceof Error ? error.message : 'Não foi possível enviar a verificação.') }
    finally { setVisitorAgeBusy(false) }
  }

  const startVipCheckout = async (profile: Profile) => {
    if (!visitorAgeVerified) {
      setPendingVipProfile(profile)
      setVisitorAgeDialogOpen(true)
      return
    }
    if (Number(profile.details?.vipBundlePrice) <= 0) {
      setVipPurchase({ id: '', amount: 0, status: 'Preço não definido', pixCopiaECola: '', qrCode: '' })
      setVipCheckoutOpen(true)
      return
    }
    setVipCheckoutBusy(true)
    setVipPurchase(null)
    try {
      const result = await createVipPurchase(String(profile.id))
      const purchase = result.purchase
      localStorage.setItem('vip-purchase', JSON.stringify(purchase))
      setVipPurchase(purchase)
      setVipCheckoutOpen(true)
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível iniciar o pagamento VIP.') }
    finally { setVipCheckoutBusy(false) }
  }

  useEffect(() => {
    if (!visitorAgeVerified || !pendingVipProfile) return
    const profile = pendingVipProfile
    setPendingVipProfile(null)
    setVisitorAgeDialogOpen(false)
    void startVipCheckout(profile)
  }, [visitorAgeVerified, pendingVipProfile])

  useEffect(() => {
    getPublicBillingConfig().then(config => {
      if (
        Number.isFinite(config?.basePriceBrl) &&
        Number.isFinite(config?.freePublications) &&
        Number.isFinite(config?.campaignDiscountPercent) &&
        typeof config?.campaignDiscountLabel === 'string' &&
        typeof config?.chargesEnabled === 'boolean' &&
        Number.isFinite(config?.effectivePriceBrl)
      ) setBillingConfig(config)
    }).catch(() => undefined)
  }, [])
  useEffect(() => { getPublicLegalContact().then(setLegalContact).catch(() => undefined) }, [])
  useEffect(() => {
    const legalDocument = screen === 'privacidade' || screen === 'termos'
    document.body.classList.toggle('legal-document-open', legalDocument)
    return () => document.body.classList.remove('legal-document-open')
  }, [screen])

  useEffect(() => {
    const syncScreen = () => {
      const route = localRouteFromPath(window.location.pathname)
      setLocalRoute(route)
      const nextScreen = route && !window.location.hash ? 'explorar' : screenFromHash()
      setScreen(nextScreen)
      setMenuOpen(false)
      if (nextScreen === 'explorar') document.getElementById('perfis')?.scrollIntoView({ behavior: 'smooth' })
      else window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    window.addEventListener('hashchange', syncScreen)
    window.addEventListener('popstate', syncScreen)
    return () => { window.removeEventListener('hashchange', syncScreen); window.removeEventListener('popstate', syncScreen) }
  }, [])
  useEffect(() => {
    if (!visitorAgeVerified && !import.meta.env.DEV) return
    let active = true
    const refreshPublished = async () => {
      try {
        const rows = await listMockProfiles()
        if (active) setPublishedProfiles(rows.map(profileCardFromRecord).filter((profile): profile is Profile => profile !== null))
      } catch (error) {
        console.error('Não foi possível atualizar os anúncios aprovados.', error)
      }
    }
    void refreshPublished()
    const timer = window.setInterval(() => void refreshPublished(), 3000)
    return () => { active = false; window.clearInterval(timer) }
  }, [visitorAgeVerified])
  useEffect(() => {
    if (screen === 'explorar') return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') window.location.hash = 'explorar' }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [screen])
  useEffect(() => {
    if (!contactTarget) return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setContactTarget(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [contactTarget])
  useEffect(() => {
    if (!expandedPhoto) return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpandedPhoto(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [expandedPhoto])
  useEffect(() => { if (videoRef.current && cameraStream) videoRef.current.srcObject = cameraStream }, [cameraStream])
  useEffect(() => () => cameraStream?.getTracks().forEach(track => track.stop()), [cameraStream])
  const startDocumentCamera = async () => {
    setCameraError('')
    cameraStream?.getTracks().forEach(track => track.stop())
    setCameraMode('document')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable.')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      setCameraStream(stream)
    } catch {
      setCameraMode(null)
      setCameraError('Não foi possível abrir a cÃ¢mera. Verifique a permissão ou solicite revisão manual.')
    }
  }
  const startSelfieCamera = async () => {
    setCameraError('')
    if (!draftDocument) { setCameraError('Fotografe o documento antes da selfie.'); return }
    cameraStream?.getTracks().forEach(track => track.stop())
    setCapturedSelfie('')
    setCameraMode('selfie')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('CÃ¢mera indisponível neste navegador.')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      setCameraStream(stream)
    } catch {
      setCameraError('Não foi possível acessar a cÃ¢mera. Verifique a permissão do navegador ou solicite a alternativa de revisão manual.')
    }
  }
  const captureFrame = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return ''
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1200 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.84)
  }
  const stopCamera = () => {
    cameraStream?.getTracks().forEach(track => track.stop())
    setCameraStream(null)
    setCameraMode(null)
  }
  const captureDocument = () => {
    const image = captureFrame()
    if (!image) return
    setDraftDocument(image)
    stopCamera()
  }
  const captureSelfie = () => {
    const image = captureFrame()
    if (!image) return
    setCapturedSelfie(image)
    stopCamera()
  }
  const closeVerification = () => {
    stopCamera()
    setCapturedSelfie('')
    setDraftDocument('')
    setCameraError('')
    setShowVerification(false)
  }
  const neighborhoodOptions = [...new Set([...profiles.filter(profile => city === 'Todas as cidades' || profile.city === city || (city === 'Brasília e Entorno' && BRASILIA_ENTORNO_NAMES.includes(profile.city))).map(profile => profile.area).filter(Boolean), ...(['Brasília', 'Brasília e Entorno'].includes(city) ? BRASILIA_REGIONS : [])])].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const serviceLocationOptions = [...new Set(['No meu local', 'A domicílio', 'Hotel ou motel', 'Online', ...profiles.flatMap(profile => profile.details?.serviceLocations || [])])].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const isFeaturedInCurrentSearch = (profile: Profile) => {
    if (!profile.details?.featuredActive) return false
    const profileLocality = profile.state === 'DF' && profile.area ? profile.area : profile.city
    if (localRoute) return Boolean(localRoute.slug && profile.state === localRoute.state && slugLocalidade(profileLocality) === localRoute.slug)
    return city !== 'Todas as cidades' && city !== 'Brasília e Entorno' && slugLocalidade(profile.city) === slugLocalidade(city)
  }
  const visible = useMemo(() => {
    const filtered = profiles.filter(profile => {
      const price = Number(profile.details?.pricePerHour || profile.price.replace(/\D/g, ''))
      const matchesText = `${profile.name} ${profile.city} ${profile.state} ${profile.area}`.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'))
      const matchesServiceLocation = !serviceLocation || Boolean(profile.details?.serviceLocations.includes(serviceLocation))
      return (gender === 'Todos' || profile.gender === gender)
        && (localRoute ? profile.state === localRoute.state && (!localRoute.slug || slugLocalidade(profile.state === 'DF' && profile.area ? profile.area : profile.city) === localRoute.slug) : city === 'Todas as cidades' || profile.city === city || (profile.state === 'DF' && profile.area === city) || (city === 'Brasília e Entorno' && BRASILIA_ENTORNO_NAMES.includes(profile.city)))
        && (!verified || profile.details?.status === 'Aprovado')
        && matchesText
        && (!neighborhood || profile.area.toLocaleLowerCase('pt-BR').includes(neighborhood.toLocaleLowerCase('pt-BR')))
        && matchesServiceLocation
        && (!minAge || profile.age >= Number(minAge))
        && (!maxAge || profile.age <= Number(maxAge))
        && (!minPrice || price >= Number(minPrice))
        && (!maxPrice || price <= Number(maxPrice))
    })
    return filtered.sort((a, b) => {
      const featuredA = isFeaturedInCurrentSearch(a)
      const featuredB = isFeaturedInCurrentSearch(b)
      if (featuredA !== featuredB) return Number(featuredB) - Number(featuredA)
      if (featuredA && featuredB) return (Date.parse(b.details?.featuredSince || '') || 0) - (Date.parse(a.details?.featuredSince || '') || 0)
      if (sortBy === 'price-asc' || sortBy === 'price-desc') {
        const priceA = Number(a.details?.pricePerHour || a.price.replace(/\D/g, ''))
        const priceB = Number(b.details?.pricePerHour || b.price.replace(/\D/g, ''))
        return sortBy === 'price-asc' ? priceA - priceB : priceB - priceA
      }
      if (sortBy === 'age-asc' || sortBy === 'age-desc') return sortBy === 'age-asc' ? a.age - b.age : b.age - a.age
      if (sortBy === 'recent') return (Date.parse(b.details?.updatedAt || '') || 0) - (Date.parse(a.details?.updatedAt || '') || 0)
      return 0
    })
  }, [profiles, gender, city, localRoute, verified, query, neighborhood, serviceLocation, minAge, maxAge, minPrice, maxPrice, sortBy])
  const cityGroups = useMemo(() => {
    const groups = new Map<string, { state: string; stateName: string; cities: { city: string; state: string; count: number; neighborhood?: string }[] }>()
    const dfName = BRAZIL_STATES.find(([code]) => code === 'DF')?.[1] || 'Distrito Federal'
    groups.set('DF', { state: 'DF', stateName: dfName, cities: BRASILIA_REGIONS.map(city => ({ city, state: 'DF', count: 0 })) })
    profiles.filter(profile => profile.details?.status === 'Aprovado').forEach(profile => {
      const state = profile.state || ''
      const stateName = BRAZIL_STATES.find(([code]) => code === state)?.[1] || 'Outras localidades'
      const locality = state === 'DF' && profile.area ? profile.area : profile.city
      const group = groups.get(state) || { state, stateName, cities: [] }
      const found = group.cities.find(item => item.city === locality && (state !== 'DF' || item.neighborhood === undefined || item.neighborhood === profile.area))
      if (found) found.count += 1
      else group.cities.push({ city: locality, state, neighborhood: state === 'DF' ? profile.area : undefined, count: 1 })
      groups.set(state, group)
    })
    return [...groups.values()].sort((a, b) => a.stateName.localeCompare(b.stateName, 'pt-BR')).map(group => ({ ...group, cities: group.cities.sort((a, b) => a.city.localeCompare(b.city, 'pt-BR')) }))
  }, [profiles])
  const localRoutePage = useMemo(() => {
    if (!localRoute) return null
    const stateName = BRAZIL_STATES.find(([code]) => code === localRoute.state)?.[1] || localRoute.state
    const city = cityGroups.find(group => group.state === localRoute.state)?.cities.find(item => slugLocalidade(item.city) === localRoute.slug)
    const locationName = city?.city || (localRoute.slug ? localRoute.slug.split('-').map(part => part.charAt(0).toLocaleUpperCase('pt-BR') + part.slice(1)).join(' ') : stateName)
    return { stateName, city, locationName, title: `Anúncios em ${locationName} | Fogo & Paixão`, description: `Consulte anúncios independentes publicados em ${locationName}. Refine por região, preço e local de atendimento. O acesso aos perfis requer verificação manual de maioridade.` }
  }, [localRoute, cityGroups])
  useEffect(() => {
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    let structured = document.querySelector<HTMLScriptElement>('#local-page-structured-data')
    if (!localRoutePage || screen !== 'explorar' || !localRoute) {
      document.title = 'Anúncios de acompanhantes no Brasil | Fogo & Paixão'
      if (description) description.content = 'Anúncios de acompanhantes independentes no Brasil. Encontre perfis por cidade, consulte informações e fale diretamente com cada anunciante.'
      structured?.remove()
      if (window.location.pathname === '/' && canonical) canonical.remove()
      return
    }
    const url = `${window.location.origin}${localRouteUrl(localRoute.state, localRoute.slug ? localRoutePage.locationName : undefined)}`
    document.title = localRoutePage.title
    if (description) description.content = localRoutePage.description
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical) }
    canonical.href = url
    const mainEntityType = localRoute.slug ? (localRoute.state === 'DF' ? 'AdministrativeArea' : 'City') : 'AdministrativeArea'
    const placeName = localRoute.slug ? localRoutePage.locationName : localRoutePage.stateName
    const data = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: localRoutePage.title, description: localRoutePage.description, url, about: { '@type': mainEntityType, name: placeName, containedInPlace: localRoute.slug ? { '@type': 'AdministrativeArea', name: localRoutePage.stateName } : undefined } }
    if (!structured) { structured = document.createElement('script'); structured.id = 'local-page-structured-data'; structured.type = 'application/ld+json'; document.head.append(structured) }
    structured.textContent = JSON.stringify(data)
  }, [localRoutePage, localRoute, screen])
  const clearFilters = () => {
    setQuery(''); setGender('Todos'); setCity('Todas as cidades'); setVerified(false)
    setNeighborhood(''); setServiceLocation(''); setMinAge(''); setMaxAge(''); setMinPrice(''); setMaxPrice(''); setSortBy('recent')
  }
  const openLocalPage = (state: string, locality?: string) => {
    if (!state) return
    const route = { state, ...(locality ? { slug: slugLocalidade(locality) } : {}) }
    window.history.pushState({}, '', localRouteUrl(state, locality))
    setLocalRoute(route)
    setCity('Todas as cidades')
    setNeighborhood('')
    setScreen('explorar')
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const selectCity = (value: string) => {
    setLocalRoute(null)
    if (window.location.pathname.startsWith('/cidades/')) window.history.pushState({}, '', `/${window.location.hash}`)
    setCity(value)
    setNeighborhood('')
  }
  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }, [])
  const openProfile = (profile: Profile) => {
    setSelected(profile)
    if (profile.details) void trackMockAdvertiserMetric(String(profile.id), 'profileViews').catch(() => undefined)
  }
  const openContact = (profile: Profile) => {
    if (profile.details) void trackMockAdvertiserMetric(String(profile.id), 'contactClicks').catch(() => undefined)
    setContactTarget(profile)
  }
  const contactPhone = contactTarget?.details?.contact?.trim() || ''
  const contactDigits = contactPhone.replace(/\D/g, '')
  const whatsappHref = contactDigits ? `https://wa.me/${contactDigits.startsWith('55') ? contactDigits : `55${contactDigits}`}` : ''
  useEffect(() => {
    const updateOnline = () => setIsOnline(navigator.onLine)
    const updateQueue = (event: Event) => setPendingOfflineCount(Number((event as CustomEvent<{ pending: number }>).detail?.pending || 0))
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    window.addEventListener(offlineQueueChangedEvent, updateQueue)
    void getOfflineQueueCount().then(setPendingOfflineCount).catch(() => undefined)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
      window.removeEventListener(offlineQueueChangedEvent, updateQueue)
    }
  }, [])
  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!reportTarget || !reportReason) return
    setReportSubmitting(true)
    try {
      const report = await saveMockReport({ profileId: String(reportTarget.id), profileName: reportTarget.name, city: reportTarget.city, reason: reportReason, details: reportDetails.trim() })
      setReportTarget(null)
      setReportReason('')
      setReportDetails('')
      notify(`Denúncia registrada com protocolo ${report.id}. A equipe verá o protocolo na fila de moderação.`)
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível registrar a denúncia.') }
    finally { setReportSubmitting(false) }
  }
  const submitPrivacyRequestForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPrivacyRequestSubmitting(true)
    setPrivacyRequestFeedback('')
    try {
      const request = await createPrivacyRequest({ email: privacyRequestEmail, requestType: privacyRequestType, details: privacyRequestDetails.trim() })
      setPrivacyRequestFeedback(`Pedido ${request.id} recebido. A equipe confirmará sua identidade antes de fornecer dados ou concluir a exclusão.`)
      setPrivacyRequestDetails('')
    } catch (error) { setPrivacyRequestFeedback(error instanceof Error ? error.message : 'Não foi possível registrar o pedido.') }
    finally { setPrivacyRequestSubmitting(false) }
  }
  const submitSearch = (event: FormEvent) => { event.preventDefault(); document.getElementById('perfis')?.scrollIntoView({ behavior: 'smooth' }) }

  return <>
    <header className="site-header">
      <div className="header-portraits" aria-label="Retratos ilustrativos de mulheres, homens e pessoas trans">
        <img src="/portraits/header-man-1.jpg" alt="Retrato ilustrativo" />
        <img src="/portraits/header-woman-1.jpg" alt="Retrato ilustrativo" />
        <img src="/portraits/header-trans-1.jpg" alt="Retrato ilustrativo" />
        <img src="/portraits/header-man-2.jpg" alt="Retrato ilustrativo" />
        <img src="/portraits/header-woman-2.jpg" alt="Retrato ilustrativo" />
        <img src="/portraits/header-man-3.jpg" alt="Retrato ilustrativo" />
      </div>
      <a className="header-brand" href="#inicio" aria-label="Fogo & Paixão — início"><BrandSignature className="header-signature" /></a>
      <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Abrir navegação">?</button>
      <nav className={menuOpen ? 'nav open' : 'nav'}><a className={screen === 'explorar' ? 'active' : ''} href="#explorar" onClick={event => { if (window.location.hash === '#explorar') { event.preventDefault(); document.getElementById('perfis')?.scrollIntoView({ behavior: 'smooth' }); setMenuOpen(false) } }}><span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4.2 4.2"/></svg></span>Explorar</a><a className={screen === 'cidades' ? 'active' : ''} href="#cidades"><span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.2"/></svg></span>Cidades</a><a className={screen === 'seguranca' ? 'active' : ''} href="#seguranca"><span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21s8-4 8-10V5l-8-3-8 3v6c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg></span>Segurança</a><a className={screen === 'entrar' ? 'active login' : 'login'} href="#entrar"><span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>Entrar</a><a className="announce" href="#anunciar"><span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></svg></span>Publicar anúncio <span className="nav-arrow">?</span></a></nav>
      <img className="header-banner" src="/fogo-paixao-header.jpg" alt="Fogo & Paixão — plataforma de encontros exclusivos" />
    </header>
    {(!isOnline || pendingOfflineCount > 0) && <div className={`offline-status${isOnline ? ' is-syncing' : ''}`} role="status" aria-live="polite"><span aria-hidden="true">{isOnline ? '↻' : '!'}</span>{!isOnline ? 'Sem conexão. Envios ficam protegidos neste aparelho e serão sincronizados quando a conexão voltar.' : `${pendingOfflineCount} ${pendingOfflineCount === 1 ? 'envio aguardando' : 'envios aguardando'} confirmação do servidor.`}</div>}
    <main id="inicio">
      <div className="landing-content">
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="live-dot"/> CONEXÕES REAIS, DO SEU JEITO</div><h1>{localRoutePage && screen === 'explorar' ? <>Anúncios em <em>{localRoutePage.locationName}</em></> : <>Uma boa história<br/>começa com <em>atitude.</em></>}</h1><p>{localRoutePage && screen === 'explorar' ? `Explore anúncios ativos em ${localRoutePage.locationName}. Refine por bairro, preço e atendimento; os perfis aparecem após a verificação manual de maioridade.` : ''}</p>
        <form className="searchbar" onSubmit={submitSearch}><label className="search-field"><span>?</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nome, bairro ou cidade" aria-label="Buscar por nome, bairro ou cidade"/></label><label className="city-field"><span>?</span><select value={localRoute?.slug ? (localRoutePage?.locationName || city) : city} onChange={e => selectCity(e.target.value)} aria-label="Selecionar cidade"><option>Todas as cidades</option><option value="Brasília e Entorno">Brasília e Entorno · DF/GO/MG</option>{[...new Set([...BRASILIA_REGIONS, ...BRASILIA_ENTORNO_NAMES, ...profiles.map(p => p.city)])].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(c => <option key={c} value={c}>{c}{BRASILIA_ENTORNO.find(item => item.city === c) ? ` · ${BRASILIA_ENTORNO.find(item => item.city === c)?.state}` : ''}</option>)}</select></label><button className="search-button">Buscar <span>?</span></button></form>
        <div className="hero-foot"><span><b>?</b> Perfis independentes</span><span><b>?</b> Privacidade em primeiro lugar</span></div></div>
        <div className="hero-art"><div className="art-glow"/><img className="hero-photo" src="/portraits/header-woman-2.jpg" alt="Retrato ilustrativo de mulher"/><div className="hero-card"><span className="online"/> Novas conexões todos os dias <b>?</b></div><div className="hero-sticker">SEU PRÓXIMO<br/><strong>CAP�?TULO</strong></div><div className="hero-number">01 <span>— 08</span></div></div>
      </section>
      <section className="trust-strip"><div><span className="trust-icon">?</span><p><b>Anunciante no controle</b><small>Cada pessoa publica e administra o próprio perfil</small></p></div><div><span className="trust-icon">?</span><p><b>Privacidade valorizada</b><small>Navegue com mais tranquilidade</small></p></div><div><span className="trust-icon">?</span><p><b>Respeito sempre</b><small>Uma comunidade para adultos</small></p></div><div className="trust-note">PLATAFORMA DE ANÚNCIOS <span>·</span> FEITO NO BRASIL</div></section>
      <section className="directory" id="perfis"><div className="section-heading"><div><div className="eyebrow dark-eyebrow">{localRoutePage && localRoute && screen === 'explorar' ? `${localRoute.state} · BUSCA LOCAL` : 'ESCOLHA O SEU RITMO'}</div><h2>{localRoutePage && screen === 'explorar' ? <>Anúncios em <em>{localRoutePage.locationName}.</em></> : <>Descubra quem está <em>por perto.</em></>}</h2><p>{localRoutePage && screen === 'explorar' ? `Explore perfis publicados em ${localRoutePage.locationName}, com filtros por preço, região e atendimento.` : ''}</p></div><a href="#cidades" className="text-link">Ver todas as cidades <span>?</span></a></div>
        <div className="filters"><div className="tabs" role="group" aria-label="Tipo de perfil">{['Todos', 'Mulheres', 'Homens', 'Trans'].map(item => <button key={item} className={gender === item ? 'tab selected' : 'tab'} onClick={() => setGender(item)}>{item}</button>)}</div><div className="filter-actions"><button type="button" className="clear-filters" onClick={clearFilters}>Limpar filtros</button><button className="filter-button" aria-expanded={advancedOpen} aria-controls="advanced-search-panel" onClick={() => setAdvancedOpen(open => !open)}><span>{advancedOpen ? 'Fechar filtros' : 'Filtros avançados'}</span></button></div></div>
        {advancedOpen && <section className="advanced-search-panel" id="advanced-search-panel" aria-label="Filtros avançados de busca"><div className="advanced-search-heading"><div><strong>Refine sua busca</strong><small>Combine os critérios para encontrar perfis que atendam ao que procura.</small></div></div><div className="advanced-search-fields"><label>Bairro ou região<select value={neighborhood} onChange={event => setNeighborhood(event.target.value)}><option value="">Todos os bairros</option>{neighborhoodOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></label><label>Local de atendimento<select value={serviceLocation} onChange={event => setServiceLocation(event.target.value)}><option value="">Qualquer local</option>{serviceLocationOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></label><fieldset><legend>Faixa de idade</legend><div className="advanced-range"><input aria-label="Idade mínima" type="number" min="18" max="99" placeholder="Mín." value={minAge} onChange={event => setMinAge(event.target.value)}/><span>até</span><input aria-label="Idade máxima" type="number" min="18" max="99" placeholder="Máx." value={maxAge} onChange={event => setMaxAge(event.target.value)}/></div></fieldset><fieldset><legend>Preço por hora (R$)</legend><div className="advanced-range"><input aria-label="Preço mínimo por hora" type="number" min="0" step="50" placeholder="Mín." value={minPrice} onChange={event => setMinPrice(event.target.value)}/><span>até</span><input aria-label="Preço máximo por hora" type="number" min="0" step="50" placeholder="Máx." value={maxPrice} onChange={event => setMaxPrice(event.target.value)}/></div></fieldset><label>Ordenar por<select value={sortBy} onChange={event => setSortBy(event.target.value)}><option value="recent">Atualizados recentemente</option><option value="price-asc">Menor preço</option><option value="price-desc">Maior preço</option><option value="age-asc">Menor idade</option><option value="age-desc">Maior idade</option></select></label></div><div className="advanced-search-footer"><span>{visible.length} {visible.length === 1 ? 'perfil encontrado' : 'perfis encontrados'}</span><button type="button" className="apply-filters" onClick={() => setAdvancedOpen(false)}>Ver resultados</button></div></section>}
        <div className="results-note">{visible.length} anúncios para explorar</div><div className="listing-demo-note">Os perfis de exemplo e as avaliações são fictícios. Anúncios de anunciantes só aparecem depois da aprovação da maioridade e do perfil pela equipe.</div>{visible.some(isFeaturedInCurrentSearch) && <p className="sponsored-order-note">Nesta busca local, os destaques da cidade/região pesquisada aparecem antes dos outros anúncios após os filtros. Entre os destaques, a ativação mais recente vem primeiro. O rótulo patrocinado identifica publicidade paga, não verificação.</p>}
        {visible.length ? <div className="profile-grid">{visible.map(p => {
          const gallery = p.details?.photos?.filter(Boolean).length ? p.details.photos.filter(Boolean) : [photo(p.image), ...(p.gallery || []).map(image => image.startsWith('/') ? image : photo(image))]
          const fallbackImage = p.gender === 'Homens' ? '/portraits/header-man-1.jpg' : p.gender === 'Trans' ? '/portraits/header-trans-1.jpg' : '/portraits/header-woman-1.jpg'
          const vipCount = Number(p.details?.vipPhotoCount) > 0 ? Math.min(Number(p.details?.vipPhotoCount), 8) : 0
          const slideCount = gallery.length + vipCount
          const index = Math.min(carouselIndex[String(p.id)] || 0, slideCount - 1)
          const move = (delta: number) => setCarouselIndex(current => ({ ...current, [String(p.id)]: (index + delta + slideCount) % slideCount }))
          return <article className="profile-card" key={p.id}>
            <div className="profile-carousel">
              {index < gallery.length ? <button className="profile-carousel-photo" onClick={() => openProfile(p)} aria-label={"Abrir perfil de " + p.name}><img src={gallery[index] || fallbackImage} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImage }} alt={"Foto " + (index + 1) + " de " + p.name} loading="lazy"/></button> : <button className="profile-carousel-vip" onClick={() => void startVipCheckout(p)} aria-label={`Ver ${vipCount} fotos VIP de ${p.name}`}><span aria-hidden="true">VIP</span><strong>FOTOS VIP</strong><small>{vipCount} bloqueadas{Number(p.details?.vipBundlePrice) > 0 ? " · toque para desbloquear" : " · preço não definido"}</small></button>}
              <button className="profile-carousel-heart" aria-label={liked.includes(Number(p.id)) ? "Remover dos favoritos" : "Adicionar aos favoritos"} onClick={() => setLiked(liked.includes(Number(p.id)) ? liked.filter(x => x !== Number(p.id)) : [...liked, Number(p.id)])}>{liked.includes(Number(p.id)) ? '♥' : '♡'}</button>
              {vipCount > 0 && <button type="button" className="profile-carousel-vip-badge" onClick={() => void startVipCheckout(p)} aria-label={`Ver ${vipCount} fotos VIP de ${p.name}`}>VIP · {vipCount} fotos</button>}
              {slideCount > 1 && <><button className="carousel-arrow previous" aria-label="Foto anterior" onClick={() => move(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button className="carousel-arrow next" aria-label="Próxima foto" onClick={() => move(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></>}
              <span className="carousel-count">{index + 1} / {slideCount}</span><span className="carousel-dots">{Array.from({ length: slideCount }, (_, dot) => <button key={dot} aria-label={dot < gallery.length ? `Ver foto ${dot + 1}` : `Ver foto VIP ${dot - gallery.length + 1}`} className={dot === index ? "active" : ""} onClick={() => setCarouselIndex(current => ({ ...current, [String(p.id)]: dot }))}/>)}</span>
            </div>
            <div className="profile-info"><div className="name-line"><h3>{p.name}, {p.age}</h3><strong className="listing-price">1 hora: {p.price}</strong></div>
              {p.details?.featuredActive && <span className="sponsored-profile-badge">Destaque patrocinado</span>}
              <p className="location">? {p.area}, {p.city}</p>
              {p.details?.updatedAt && <small className="listing-updated-at">Atualizado em {trustDate(p.details.updatedAt)}</small>}
              {p.details && <div className="card-trust-summary"><span>{p.details.identityVerifiedAt ? `Identidade conferida em ${trustDate(p.details.identityVerifiedAt)}` : 'Identidade sem conferência registrada'} · {p.details.ageVerifiedAt ? `idade conferida em ${trustDate(p.details.ageVerifiedAt)}` : 'idade sem conferência registrada'}</span><span>{p.details.photoVerifiedAt ? `Fotos comparadas manualmente com selfie em ${trustDate(p.details.photoVerifiedAt)}` : 'Fotos sem conferência registrada'}</span></div>}
              <div className="listing-tags">{(p.details?.serviceLocations || ["Perfil demonstrativo"]).slice(0, 3).map(tag => <span key={tag}>{tag}</span>)}</div>
              <div className="listing-actions"><button className="contact-button" onClick={() => openContact(p)}>? Ver telefone</button><button className="listing-profile-button" onClick={() => openProfile(p)}>Perfil ?</button></div>
            </div>
          </article>
        })}</div> : <div className="empty-state">N?o encontramos perfis com esses filtros. Tente outra busca.</div>}
        <button className="load-more" onClick={() => notify('Você está vendo todos os perfis disponíveis')}>Explorar mais perfis <span>?</span></button>
      </section>
      <section className="cities-section" id="cidades-resumo"><div><div className="eyebrow">POR TODO O BRASIL</div><h2>Qual é o seu <em>lugar?</em></h2><p>Veja estados e cidades com anúncios ativos. A busca local mantém os filtros de preço, região e atendimento.</p><a href="#cidades" className="text-link">Abrir diretório por estado</a></div><div className="city-pills">{cityGroups.flatMap(group => group.cities.map(item => ({ ...item, stateName: group.stateName }))).slice(0, 8).map(item => <a key={`${item.state}-${item.city}`} href={localRouteUrl(item.state, item.city)} onClick={event => { event.preventDefault(); openLocalPage(item.state, item.city) }}>{item.city} · {item.state} <span>›</span></a>)}</div></section>
      <section className="safety" id="seguranca-resumo"><div className="safety-icon">?</div><div><div className="eyebrow dark-eyebrow">INFORMAÇ�O TAMBÉM É AUTOCUIDADO</div><h2>Curta com segurança.<br/><em>Escolha com confiança.</em></h2><p>Converse, combine os detalhes com clareza e respeite sempre os limites de cada pessoa. Nunca faça pagamentos antecipados sem ter certeza.</p></div><a href="#seguranca" className="safety-link">Acesse nossas dicas <span>?</span></a></section>
      <section className="ad-plans" id="anuncios"><div className="eyebrow">PARA QUEM QUER ANUNCIAR</div><h2>Seu anúncio.<br/><em>Suas regras.</em></h2><p>O Fogo &amp; Paixão é uma plataforma de divulgação. Cada anunciante cria e administra o próprio anúncio. {billingConfig.chargesEnabled ? (billingConfig.freePublications > 0 ? `As primeiras ${billingConfig.freePublications} publicação${billingConfig.freePublications === 1 ? '' : 'ões'} aprovada${billingConfig.freePublications === 1 ? '' : 's'} são gratuitas. Depois, a taxa por publicação é ${billingConfig.effectivePriceBrl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}${billingConfig.campaignDiscountPercent > 0 && billingConfig.campaignDiscountLabel ? ` com ${billingConfig.campaignDiscountLabel}` : ''}, após a revisão do anúncio.` : `Todas as publicações aprovadas têm taxa de ${billingConfig.effectivePriceBrl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`) : 'As publicações estão temporariamente sem cobrança.'}</p><p className="ad-plan-term">{billingConfig.campaignDiscountPercent > 0 ? <>Preço regular: {billingConfig.basePriceBrl.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}; {billingConfig.campaignDiscountLabel || "promoção"}: {billingConfig.effectivePriceBrl.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por ciclo de 30 dias.</> : <>Preço: {billingConfig.effectivePriceBrl.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por ciclo de 30 dias.</>} A renovação é manual, com novo Pix e confirmação da equipe.</p><p className="ad-boundary">A tarifa remunera somente a publicação do anúncio. Não agenciamos, representamos ou empregamos anunciantes; não marcamos encontros, não encaminhamos contatos, não processamos pagamentos de serviços e não recebemos comissão por atendimentos.</p><a className="announce ad-cta" href="#anunciar">Conhecer cadastro pago <span>?</span></a><small>A publicação é liberada depois da aprovação e da confirmação manual do Pix pela equipe.</small><div className="highlight-plan-public"><strong>Destaque patrocinado · {billingConfig.profileHighlightDurationDays || 7} dias · {(billingConfig.profileHighlightPriceBrl || 9.9).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong><p>Válido somente nas buscas específicas da cidade/região do perfil. Nessas buscas, aparece no início após os filtros; entre os patrocinados, a ativação mais recente vem primeiro. Em buscas gerais, não recebe prioridade. O rótulo patrocinado não representa verificação.</p></div></section>
      </div>

      <section className="inner-page city-page" hidden={screen !== 'cidades'}><div className="inner-page-head"><div className="eyebrow">ANÚNCIOS EM TODO O BRASIL</div><h1>Encontre por <em>cidade.</em></h1><p>Escolha uma cidade para ver os anúncios ativos publicados naquela região.</p></div>{cityGroups.length ? cityGroups.map(group => <section className="city-state-group" key={group.state || 'local'}><a className="region-label city-state-link" href={localRouteUrl(group.state)} onClick={event => { event.preventDefault(); openLocalPage(group.state) }}>{group.stateName}{group.state ? ` · ${group.state}` : ''} · Ver anúncios no estado</a><div className="city-directory">{group.cities.map(item => <a key={`${item.city}-${item.state}`} href={localRouteUrl(item.state, item.city)} onClick={event => { event.preventDefault(); openLocalPage(item.state, item.city) }}><span className="city-pin" aria-hidden="true">⌖</span><span><b>{item.city}</b><small>{item.state} · {item.count} {item.count === 1 ? 'anúncio ativo' : 'anúncios ativos'}</small></span><span className="city-arrow" aria-hidden="true">›</span></a>)}</div></section>) : <div className="empty-state">Ainda não há anúncios ativos no diretório de cidades.</div>}</section>

      <section className="inner-page announce-page" id="anunciar" hidden={screen !== 'anunciar'}><div className="inner-page-head"><div className="eyebrow">PUBLICIDADE PARA ADULTOS</div><h1>Seu espaço.<br/><em>Sua presença.</em></h1><p>Publique e gerencie seu próprio anúncio. Você decide as informações, fotos e formas de contato que quer exibir.</p></div><div className="ad-page-grid"><div className="ad-benefits"><article><span>01</span><h3>Você administra</h3><p>Edite ou remova seu anúncio e mantenha suas informações atualizadas.</p></article><article><span>02</span><h3>Tarifa de publicação</h3><p>A tarifa fixa da publicidade será exibida antes do pagamento. Sem comissão sobre seus atendimentos.</p></article><article><span>03</span><h3>Revisão manual antes de publicar</h3><p>A equipe confere o documento, a selfie e depois compara a selfie com as fotos do anúncio.</p></article><div className="agency-boundary">A plataforma divulga anúncios. Não representa, emprega, agenda ou intermedeia anunciantes.</div></div><form className="ad-form" onSubmit={beginAdvertiserSignup}>
  <div className="form-eyebrow">COMECE SEU ANÚNCIO</div>
  <h2>Cadastro de anunciante</h2>
  <p>{signupStep === 'email' ? 'Etapa 1 de 3 · confirme seu e-mail para começar.' : signupStep === 'code' ? 'Etapa 1 de 3 · digite o código que enviamos para confirmar seu e-mail.' : 'Etapa 2 de 3 · preencha seus dados e envie documento e selfie para revisão.'}</p>
  {signupStep === 'email' && <>
    <label>E-mail de acesso<input type="email" autoComplete="email" required value={applicantEmail} onChange={event => setApplicantEmail(event.target.value)} placeholder="voce@exemplo.com"/></label>
    {signupEmailError && <p className="portal-alert" role="alert">{signupEmailError}</p>}
    <button className="announce" disabled={signupEmailBusy || !applicantEmail}>{signupEmailBusy ? 'Enviando código…' : 'Próximo'}</button>
    <div className="signup-google-divider">ou continue com Google</div>
    <div ref={applicantGoogleButton} className="signup-google-button" aria-label="Continuar com Google" aria-busy={googleSignupBusy}/>
    {googleSignupBusy && <p className="google-signup-status" role="status">Confirmando o e-mail Google…</p>}
    {googleSignupError && <p className="portal-alert" role="alert">{googleSignupError}</p>}
    {!import.meta.env.VITE_GOOGLE_CLIENT_ID && <small>Login Google indisponível: configure VITE_GOOGLE_CLIENT_ID.</small>}
    <small>Com Google, o servidor confirma o e-mail. Com outro provedor, enviamos um código para sua caixa de entrada.</small>
  </>}
  {signupStep === 'code' && <>
    <p>Enviamos um código de seis dígitos para {signupEmailHint}. Ele expira em 10 minutos.</p>
    <label>Código recebido por e-mail<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={signupEmailCode} onChange={event => setSignupEmailCode(event.target.value.replace(/\D/g, '').slice(0, 6))}/></label>
    {signupEmailError && <p className="portal-alert" role="alert">{signupEmailError}</p>}
    <button className="announce" disabled={signupEmailBusy || signupEmailCode.length !== 6}>{signupEmailBusy ? 'Confirmando…' : 'Confirmar e continuar'}</button>
    <button type="button" className="recovery-link" disabled={signupEmailBusy} onClick={() => void resendAdvertiserSignupCode()}>Reenviar código</button>
    <button type="button" className="recovery-link" disabled={signupEmailBusy} onClick={() => { setSignupStep('email'); setSignupEmailCode(''); setSignupEmailError(''); setSignupChallengeId('') }}>Trocar e-mail</button>
  </>}
  {signupStep === 'details' && <>
    <div className="verified-signup-email" role="status">E-mail confirmado: <strong>{applicantEmail}</strong>{googleSignupCredential ? ' · Google' : ' · código por e-mail'}</div>
    <label>Nome para exibição<input required maxLength={100} value={applicantName} onChange={event => setApplicantName(event.target.value)} placeholder="Como aparecerá no anúncio"/></label>
    <label>WhatsApp com DDI e DDD<input type="tel" required autoComplete="tel" value={applicantWhatsapp} onChange={event => setApplicantWhatsapp(event.target.value)} placeholder="+55 11 99999-9999"/></label>
    <label>Estado<select required value={applicantState} onChange={event => { setApplicantState(event.target.value); setApplicantCity(''); setApplicantBrasiliaRegion('') }}><option value="">Selecione seu estado</option>{BRAZIL_STATES.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}</select></label>
    {applicantState === 'DF' ? <label>Cidade satélite / região administrativa<select required value={applicantBrasiliaRegion} onChange={event => setApplicantBrasiliaRegion(event.target.value)}><option value="">Selecione sua região</option>{BRASILIA_REGIONS.map(region => <option key={region}>{region}</option>)}</select></label> : <label>Cidade<input required maxLength={100} value={applicantCity} onChange={event => setApplicantCity(event.target.value)} placeholder={applicantState ? 'Digite sua cidade' : 'Selecione primeiro seu estado'} disabled={!applicantState}/></label>}
    <div className="age-verification"><div className="age-verification-icon" aria-hidden="true">18+</div><div><strong>{verificationStatus === 'Não enviada' ? 'Revisão de identidade e idade' : `Revisão ${verificationStatus.toLowerCase()}`}</strong><p>Envie documento oficial e selfie para revisão manual. Depois da aprovação, você completa o restante do perfil do anúncio.</p>{verificationStatus === 'Em análise' && <div className="verification-confirmation" role="status">Solicitação {verificationRequestId} enviada à equipe. Após a aprovação, você receberá um convite para criar seu acesso.</div>}<button type="button" className="verification-button" onClick={() => { setDraftDocument(''); setCapturedSelfie(''); setShowVerification(true) }}>{verificationStatus === 'Não enviada' ? 'Enviar documento e selfie' : 'Ver detalhes'} <span>?</span></button></div></div>
    <label className="consent-check"><input type="checkbox" required/> Confirmo que sou maior de 18 anos e que publicarei meu próprio anúncio. Esta declaração não substitui a revisão do documento.</label>
    <button className="announce" disabled={verificationStatus === 'Em análise'}>{verificationStatus === 'Em análise' ? 'Cadastro enviado para análise' : 'Continuar para revisão de identidade'} <span>↗</span></button>
    <button type="button" className="recovery-link" onClick={() => { setSignupStep('email'); setSignupEmailToken(''); setSignupEmailCode(''); setSignupEmailError(''); setSignupChallengeId(''); setGoogleSignupCredential('') }}>Alterar e-mail ou método de confirmação</button>
    <small>Depois da revisão, você cria a senha e completa as demais informações do perfil.</small>
  </>}
</form></div></section>


      <section className="inner-page safety-page" id="seguranca" hidden={screen !== 'seguranca'}><div className="inner-page-head"><div className="eyebrow">CONHECIMENTO É PODER</div><h1>Segurança começa<br/>com <em>informação.</em></h1><p>Orientações para navegar, anunciar e conversar com mais autonomia e atenção.</p></div><div className="safety-grid"><article><span>01 / ANÚNCIOS</span><h2>Observe o perfil</h2><p>Confira se as fotos, a descrição e as formas de contato são coerentes. Selos de verificação só devem ser considerados quando o processo for explicado e realmente realizado.</p></article><article><span>02 / PAGAMENTOS</span><h2>Evite depósitos antecipados</h2><p>O Fogo &amp; Paixão cobra somente a tarifa de publicação anunciada no cadastro. Não fazemos cobranças em nome de anunciantes, nem processamos pagamentos de encontros.</p></article><article><span>03 / AUTONOMIA</span><h2>Combine diretamente</h2><p>O site é um diretório de anúncios. Não agenda, intermedeia contatos ou negocia condições. Respeite limites, privacidade e decisões de cada pessoa.</p></article><article><span>04 / CUIDADO</span><h2>Procure apoio se necessário</h2><p>Se notar coerção, exploração, menores de idade ou risco imediato, não prossiga. Registre o anúncio para revisão e procure as autoridades locais em caso de perigo.</p></article><article><span>05 / AVALIAÇÕES</span><h2>Leia com senso crítico</h2><p>Avaliações devem ser autênticas e moderadas. As notas desta vitrine são fictícias e não representam relatos reais.</p></article></div><div className="demo-disclaimer">Os perfis, avaliações e selos exibidos no protótipo são dados fictícios. Nenhuma verificação ou avaliação real está ativa nesta demonstração.</div></section>

      <section className="inner-page safety-page legal-page" id="privacidade" hidden={screen !== 'privacidade'}><a className="legal-return" href="#explorar">Voltar ao aviso de acesso</a><div className="inner-page-head"><div className="eyebrow">DADOS E PRIVACIDADE</div><h1>Aviso de <em>privacidade.</em></h1><p>Quais dados o site utiliza, para que servem e como pedir acesso ou exclusão.</p></div><div className="legal-content"><section><h2>Quem administra os dados</h2><p>Responsável informado para este site: <strong>{legalContact.businessName || 'identificação da pessoa ou empresa responsável ainda não configurada'}</strong>.</p><p>Documento: {legalContact.businessDocument || 'não informado'} · Endereço: {legalContact.businessAddress || 'não informado'}.</p></section><section><h2>Dados e finalidades</h2><ul><li>Cadastro de anunciantes: nome, e-mail, cidade, WhatsApp e, quando enviado, documento e selfie para revisão manual de identidade e comparação das fotos. Verificação de visitantes: nome, e-mail, documento e selfie para revisão manual de idade, além de um código de acesso protegido.</li><li>Anúncios: nome de exibição, idade declarada, cidade, contato, descrição, características, fotos e registros de autorização declarados para cada conjunto de imagens. O sistema guarda a versão da declaração, a data e o hash SHA-256 dos arquivos; isso documenta o envio, mas não comprova por si só a autorização de terceiros.</li><li>Denúncias: perfil indicado, motivo e detalhes que a pessoa denunciante decidir escrever. Evite incluir dados pessoais desnecessários.</li><li>Pedidos de privacidade: e-mail, tipo do pedido, detalhes, protocolo, status e registros de análise e resposta, na fila administrativa.</li><li>Compras VIP: anunciante, valor, identificador Pix, estado da compra e e-mail informado na verificação de idade para liberar o pacote adquirido.</li><li>Operação: sessão de acesso e contagens de visualização e cliques para funcionamento e acompanhamento do anúncio.</li></ul><p>Documentos, selfies e fotos VIP são criptografados no banco. Nas verificações de visitantes, documento e selfie são apagados após a decisão manual; nas de anunciantes, o documento é apagado após a revisão e a selfie após a comparação das fotos ou em até 30 dias. Cadastros de visitantes sem decisão são eliminados após o prazo configurado de retenção, 30 dias por padrão. Cadastros de anunciantes sem análise são apagados após 30 dias. A rotina automática processa as exclusões de hora em hora e pode levar até uma hora após o fim do prazo. Os dados do perfil ficam enquanto a conta estiver ativa; denúncias, pedidos de privacidade e dados financeiros não têm descarte automático configurado. Cópias de segurança seguem prazo próprio ainda não definido.</p><p>Documentos e selfies ficam restritos à equipe autorizada, são criptografados no banco e não são usados para reconhecimento facial automatizado nem para criar modelos ou templates biométricos. A revisão de identidade, idade e semelhança das fotos é humana e manual; isso não transforma o selo em garantia da pessoa ou do anúncio. A ANPD explica que dados biométricos usados para identificar uma pessoa são dados pessoais sensíveis e discute riscos de privacidade; consulte o <a href="https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/radar-tecnologico-biometria-anpd-1.pdf" target="_blank" rel="noreferrer">Radar Tecnológico sobre Biometria</a>.</p><p>As finalidades e bases legais específicas, especialmente para dados sensíveis, precisam ser definidas pelo responsável antes do lançamento.</p></section><section><h2>Compartilhamento e proteção</h2><p>O acesso é limitado à operação do site e à equipe administrativa autorizada. Provedores de hospedagem, banco de dados e e-mail podem processar dados necessários para prestar esses serviços. A localização desses fornecedores e eventuais transferências internacionais devem ser confirmadas pelo responsável. Não venda informações pessoais. Imagens públicas do anúncio são exibidas a visitantes; fotos VIP ficam criptografadas e só são entregues após idade aprovada, pagamento confirmado e autorização registrada para aquele pacote.</p></section><section><h2>Seus pedidos e contato</h2><p>Você pode solicitar confirmação, acesso, correção e exclusão quando aplicável. Escreva para {legalContact.privacyEmail ? <a href={`mailto:${legalContact.privacyEmail}`}>{legalContact.privacyEmail}</a> : <strong>o canal de privacidade ainda não foi configurado</strong>} e identifique sua relação com o site. Não envie documentos por e-mail sem orientação.</p><p>Para denunciar um anúncio, use o botão “Denunciar este perfil?. A denúncia entra na fila administrativa; a equipe pode ocultar preventivamente o anúncio durante a análise. Se houver perigo imediato, procure as autoridades.</p><form className="privacy-request-form" onSubmit={submitPrivacyRequestForm}><h3>Registrar um pedido de privacidade</h3><label>Tipo de pedido<select required value={privacyRequestType} onChange={event => setPrivacyRequestType(event.target.value as PrivacyRequestType)}><option value="Acesso">Acesso aos dados</option><option value="Correção">Correção de dados</option><option value="Eliminação ou bloqueio">Eliminação ou bloqueio</option><option value="Outra">Outro pedido</option></select></label><label>Seu e-mail<input type="email" required maxLength={254} autoComplete="email" value={privacyRequestEmail} onChange={event => setPrivacyRequestEmail(event.target.value)}/></label><label>Detalhes<textarea required minLength={10} maxLength={1500} rows={4} value={privacyRequestDetails} onChange={event => setPrivacyRequestDetails(event.target.value)} placeholder="Explique o que deseja. Não envie documentos nem imagens por este formulário."/></label><button className="announce" disabled={privacyRequestSubmitting}>{privacyRequestSubmitting ? "Enviando..." : "Registrar pedido"}</button>{privacyRequestFeedback && <p role="status">{privacyRequestFeedback}</p>}</form><small>Atualizado em 17 de dezembro de 2026. Este texto descreve o funcionamento atual do projeto e precisa ser validado pelo responsável e por assessoria jurídica antes da operação comercial.</small></section></div></section>

      <section className="inner-page safety-page legal-page" id="termos" hidden={screen !== 'termos'}><a className="legal-return" href="#explorar">Voltar ao aviso de acesso</a><div className="inner-page-head"><div className="eyebrow">REGRAS DA PLATAFORMA</div><h1>Termos de <em>uso.</em></h1><p>Regras para anúncios, conteúdo, pagamentos e denúncias.</p></div><div className="legal-content"><section><h2>Serviço de divulgação</h2><p>O site funciona como diretório de anúncios publicados e administrados por anunciantes. A tarifa cobrada da anunciante remunera a publicação do anúncio; o site não agenda encontros, não negocia condições, não encaminha contatos e não recebe pagamento por atendimentos.</p><p>O preço, a quantidade de publicações gratuitas e os descontos aplicáveis são mostrados na área de cadastro antes de a cobrança ser emitida. A equipe confirma o recebimento manualmente. Os pacotes de fotos VIP são compras avulsas, não assinaturas. O valor e o conjunto de imagens são exibidos antes do Pix. A compra só pode ocorrer após aprovação manual da maioridade; a equipe confirma o pagamento antes de liberar o acesso protegido. Pedidos de suporte, cancelamento ou reembolso devem ser enviados ao canal informado nesta página.</p></section><section><h2>Conteúdo e autorização</h2><p>A pessoa que publica deve ter direito de usar cada imagem e autorizacao das pessoas adultas retratadas. No envio, o sistema registra a declaracao, a versao das regras, a data e o SHA-256 de cada arquivo. Esse registro documenta o que foi declarado, mas nao verifica por conta propria o consentimento de terceiros. Sao proibidos conteudo de menor, coercao, exploracao, identidade falsa e imagem intima sem consentimento.</p><p>A equipe pode ocultar preventivamente um anúncio denunciado e solicitar esclarecimentos ou ajustes. Denúncias de risco, exploração ou imagem sem consentimento devem ser analisadas com prioridade.</p></section><section><h2>Revisão e limites</h2><p>A revisão administrativa é manual e limitada ao que foi conferido. Ela não garante a identidade em todos os contextos, a segurança de um encontro, a veracidade de toda informação do anúncio ou a conduta de terceiros. Visitantes e anunciantes devem combinar diretamente e respeitar os limites de cada pessoa.</p><p>O site pode recusar, suspender ou remover anúncios que violem estas regras ou apresentem risco. A anunciante pode pedir revisão pelo canal de privacidade/atendimento informado no aviso de privacidade.</p></section><section><h2>Responsável e suporte</h2><p>{legalContact.businessName || 'A identificação legal do responsável ainda precisa ser configurada'} · {legalContact.businessDocument || 'Documento não informado'} · {legalContact.businessAddress || 'Endereço não informado'}.</p><p>Contato: {legalContact.privacyEmail ? <a href={`mailto:${legalContact.privacyEmail}`}>{legalContact.privacyEmail}</a> : 'canal ainda não configurado'}.</p></section><small>Texto-base atualizado em 14 de dezembro de 2026. Preencher os dados do responsável e validar regras de cobrança, cancelamento, reembolso e operação com assessoria jurídica antes do lançamento.</small></div></section>

      <AdvertiserPortal screen={screen} notify={notify}/>
    </main>
    {screen !== 'explorar' && !showVerification && <button className="screen-modal-close" onClick={() => { window.location.hash = 'explorar' }} aria-label="Fechar janela">×</button>}
    <footer id="sobre"><a href="#inicio" className="brand footer-brand" aria-label="Fogo & Paixão"><BrandSignature className="footer-signature" /></a><p>Plataforma de encontros exclusivos para adultos.</p><div className="footer-links"><a href="#seguranca">Segurança</a><a href="#privacidade">Privacidade</a><a href="#termos">Termos de uso</a><span>© 2026 Fogo &amp; Paixão</span></div><small>Este site é destinado exclusivamente a maiores de 18 anos. Todos os perfis e imagens desta demonstração são fictícios e ilustrativos.</small></footer>
    {((!import.meta.env.DEV && !visitorAgeVerified && !['privacidade', 'termos'].includes(screen)) || visitorAgeDialogOpen) && <div className="age-overlay"><div className="age-dialog" role="alertdialog" aria-modal="true" aria-labelledby="age-block-title"><BrandSignature className="age-signature"/>{visitorAgeDialogOpen && import.meta.env.DEV && <button type="button" className="modal-close" aria-label="Fechar verificação de idade" onClick={() => { setVisitorAgeDialogOpen(false); setPendingVipProfile(null) }}>×</button>}<div className="eyebrow dark-eyebrow">ACESSO PARA MAIORES DE 18 ANOS</div><h2 id="age-block-title">Verificação manual de idade</h2><p>{pendingVipProfile ? `Para desbloquear as fotos VIP de ${pendingVipProfile.name}, primeiro confirme sua idade. Envie um documento oficial e uma selfie; a equipe confere a data de nascimento antes de liberar a compra.` : 'Para acessar os perfis e comprar fotos VIP, envie um documento oficial e uma selfie. A equipe confere a data de nascimento antes de liberar o acesso.'}</p>{visitorAgeStatus === 'Em análise' ? <div className="age-verification-pending" role="status"><strong>Solicitação em análise</strong><p>{visitorAgeMessage || 'Aguarde a revisão da equipe. Você pode fechar esta página e voltar mais tarde neste dispositivo.'}</p></div> : <form className="visitor-age-form" onSubmit={submitVisitorAge}><label>Nome<input required maxLength={100} value={visitorAgeName} onChange={event => setVisitorAgeName(event.target.value)}/></label><label>E-mail<input required type="email" autoComplete="email" value={visitorAgeEmail} onChange={event => setVisitorAgeEmail(event.target.value)}/></label><label>Documento oficial com foto<input required type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event => void (async () => { try { setVisitorAgeDocument(event.target.files?.[0] ? await compressVerificationImage(event.target.files[0]) : '') } catch (error) { setVisitorAgeMessage(error instanceof Error ? error.message : 'Imagem inválida.') } })()}/></label><label>Selfie atual<input required type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={event => void (async () => { try { setVisitorAgeSelfie(event.target.files?.[0] ? await compressVerificationImage(event.target.files[0]) : '') } catch (error) { setVisitorAgeMessage(error instanceof Error ? error.message : 'Imagem inválida.') } })()}/></label><small>As imagens são criptografadas durante a análise e apagadas após a decisão. Não envie conteúdo íntimo. A aprovação é manual; a equipe precisa conferir os dados e a imagem.</small>{visitorAgeMessage && <p className="age-verification-message" role="status">{visitorAgeMessage}</p>}<button className="announce" disabled={visitorAgeBusy || !visitorAgeDocument || !visitorAgeSelfie}>{visitorAgeBusy ? 'Enviando…' : 'Enviar para verificação'}</button></form>}<nav className="age-legal-links"><a href="#privacidade">Aviso de privacidade</a><a href="#termos">Termos de uso</a></nav></div></div>}
    {contactTarget && <div className="modal-backdrop contact-backdrop" onClick={() => setContactTarget(null)}><section className="contact-modal" role="dialog" aria-modal="true" aria-labelledby="contact-modal-title" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setContactTarget(null)} aria-label="Fechar">&times;</button><div className="contact-modal-icon" aria-hidden="true">☎</div><div className="eyebrow dark-eyebrow">CONTATO DO ANÚNCIO</div><h2 id="contact-modal-title">Fale com {contactTarget.name}</h2><p className="contact-modal-location">{contactTarget.area}, {contactTarget.city}{contactTarget.state ? ` · ${contactTarget.state}` : ''}</p>{contactPhone ? <><div className="contact-phone-display"><small>Telefone / WhatsApp</small><strong>{contactPhone}</strong></div><div className="contact-modal-actions"><a className="contact-call-action" href={`tel:${contactPhone.replace(/[^+\d]/g, '')}`}>Ligar</a>{whatsappHref && <a className="contact-whatsapp-action" href={whatsappHref} target="_blank" rel="noreferrer">Abrir WhatsApp</a>}</div><p className="contact-modal-note">Contato publicado pelo anunciante. Combine diretamente e confirme as informações com atenção.</p></> : <div className="contact-unavailable"><strong>Telefone não disponível</strong><p>Este perfil demonstrativo ainda não publicou um número de contato.</p></div>}</section></div>}
    {selected && <div className="modal-backdrop profile-detail-backdrop" onClick={() => setSelected(null)}><div className="profile-modal advertiser-detail-modal" role="dialog" aria-modal="true" aria-label={`Perfil de ${selected.name}`} onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setSelected(null)} aria-label="Fechar">&times;</button>
      {selected.details ? <><div className="detail-gallery">{selected.details.photos.map((image, index) => <img key={index} src={image} alt={"Foto " + (index + 1) + " de " + selected.name} role="button" tabIndex={0} aria-label={"Ampliar foto " + (index + 1) + " de " + selected.name} onClick={() => setExpandedPhoto(image)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setExpandedPhoto(image) }}/>)}{Number(selected.details.vipPhotoCount) > 0 && <section className="vip-profile-gallery" aria-label="Fotos VIP bloqueadas"><strong>Fotos VIP · {selected.details.vipPhotoCount}</strong><div className="vip-profile-tiles">{Array.from({ length: Math.min(Number(selected.details.vipPhotoCount), 8) }, (_, index) => <button type="button" className="vip-profile-tile" key={index} aria-label={`Comprar foto VIP ${index + 1}`} onClick={() => void startVipCheckout(selected)}><span>?</span><small>TOQUE PARA VER</small></button>)}</div>{Number(selected.details.vipBundlePrice) > 0 ? <button type="button" onClick={() => void startVipCheckout(selected)} disabled={vipCheckoutBusy}>Desbloquear por {Number(selected.details.vipBundlePrice).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</button> : <small>A anunciante ainda não definiu o preço do pacote VIP.</small>}</section>}</div><div className="detail-content"><div className="eyebrow dark-eyebrow">PERFIL E TRANSPARÊNCIA</div><h2>{selected.name}, {selected.age}</h2><p>{selected.city} &middot; {selected.area} &middot; {selected.state}</p><section className="public-trust-panel"><header><span className="trust-panel-icon" aria-hidden="true">✦</span><div><strong>Sinais de confiança</strong><small>Veja o que foi conferido pela equipe</small></div></header><div className="public-trust-grid">{([{ label: 'Identidade', date: selected.details.identityVerifiedAt, note: 'Documento conferido manualmente' }, { label: 'Maioridade', date: selected.details.ageVerifiedAt, note: 'Idade conferida no documento' }, { label: 'Fotos', date: selected.details.photoVerifiedAt, note: 'Comparadas com a selfie' }] as const).map(item => <article className={`public-trust-check${item.date ? ' is-verified' : ''}`} key={item.label}><span className="trust-check-icon" aria-hidden="true">{item.date ? '✓' : '·'}</span><div><strong>{item.label}</strong><small>{item.date ? item.note : 'Sem registro de conferência'}</small>{item.date && <time dateTime={item.date}>Conferido em {trustDate(item.date)}</time>}</div><span className="trust-check-state">{item.date ? 'Conferido' : 'Sem registro'}</span></article>)}</div><footer className="public-trust-update"><span className="update-symbol" aria-hidden="true">↻</span><div><strong>Atualização do anúncio</strong><small>{selected.details.updatedAt ? `Editado em ${trustDate(selected.details.updatedAt)}` : 'Data de edição indisponível'}{selected.details.lastConfirmedAt ? ` · Ativo em ${trustDate(selected.details.lastConfirmedAt)}` : ' · Atividade ainda não confirmada'}</small></div></footer><p className="trust-panel-note">As conferências são manuais e indicam apenas as etapas registradas pela plataforma.</p></section><p>{selected.details.description}</p><p><strong>A partir de {priceText(selected.details.pricePerHour)} / hora</strong></p><p>Contato: {selected.details.contact}</p><button className="profile-report-trigger" onClick={() => setReportTarget(selected)}>Denunciar este perfil</button>
      {Number(selected.details.vipPhotoCount) > 0 && Number(selected.details.vipBundlePrice) > 0 && <section className="vip-bundle-offer" aria-labelledby="vip-gallery-title"><div className="form-eyebrow">CONTEÚDO VIP</div><h3 id="vip-gallery-title">Galeria privada · {selected.details.vipPhotoCount} {Number(selected.details.vipPhotoCount) === 1 ? 'foto' : 'fotos'}</h3><p>As fotos VIP ficam protegidas e não aparecem na galeria pública. Toque em desbloquear para comprar o pacote; o acesso é liberado após a confirmação do Pix e a aprovação manual da sua idade.</p><div className="vip-preview-grid" aria-label={`${selected.details.vipPhotoCount} fotos VIP bloqueadas`}>{Array.from({ length: Math.min(Number(selected.details.vipPhotoCount), 8) }, (_, index) => <div className="vip-preview-tile" key={index} aria-label={`Foto VIP ${index + 1} bloqueada`}><span aria-hidden="true">?</span><small>VIP</small></div>)}</div><div className="vip-offer-footer"><strong>{Number(selected.details.vipBundlePrice).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong><button type="button" className="announce" onClick={() => void startVipCheckout(selected)} disabled={vipCheckoutBusy}>{vipCheckoutBusy ? 'Preparando seu acesso…' : 'Desbloquear fotos VIP'}</button></div></section>}
      <h3>Valores</h3><p>1 hora: {priceText(selected.details.pricePerHour)} · 2 horas: {selected.details.pricePerTwoHours ? priceText(selected.details.pricePerTwoHours) : "Não informado"} · Pernoite: {priceText(selected.details.pricePerNight)}</p><p>No meu local: {selected.details.priceAtAdvertiserLocation ? priceText(selected.details.priceAtAdvertiserLocation) : "Não informado"} · Atendimento externo: {selected.details.priceAtClientLocation ? priceText(selected.details.priceAtClientLocation) : "Não informado"}</p><p>Última atualização: {trustDate(selected.details.updatedAt) || "Sem data registrada"}</p><p>Locais: {selected.details.serviceLocations.join(" · ")}</p><p>Pagamento: {selected.details.paymentMethods.join(" · ")}</p>
      <h3>Caracter&#237;sticas</h3><p>G&#234;nero: {selected.details.gender} · Idade: {selected.details.age} · Altura: {selected.details.heightCm || "—"} cm · Peso: {selected.details.weightKg || "—"} kg</p><p>Etnia: {selected.details.ethnicity || "—"} · Cabelo: {selected.details.hairColor || "—"} ({selected.details.hairLength || "—"}) · Olhos: {selected.details.eyeColor || "—"}</p>
      <p>Orienta&#231;&#227;o: {selected.details.orientation || "—"} · Cal&#231;ado: {selected.details.shoeSize || "—"} · Tatuagens: {selected.details.tattoos || "—"} · Piercings: {selected.details.piercings || "—"} · Caracter&#237;sticas f&#237;sicas: {selected.details.anatomy || "—"}</p><p>Idiomas: {selected.details.languages.join(", ") || "—"} · Dispon&#237;vel para viagens: {selected.details.availableForTravel ? "Sim" : "Não"}</p>
      <h3>Servi&#231;os</h3><div className="detail-service-list">{Object.entries(selected.details.services).map(([service, status]) => <span key={service}>{service} · {status === "available" ? "Disponível" : status === "upon-request" ? "A combinar" : "Indisponível"}</span>)}</div>{selected.details.videoUrl && <a href={selected.details.videoUrl} target="_blank" rel="noreferrer">Assistir ao v&#237;deo</a>}<p className="contact-note">Contato publicado pelo pr&#243;prio anunciante. A plataforma n&#227;o agenda nem intermedeia atendimentos.</p></div></> : <><img src={photo(selected.image)} alt=""/><div><div className="eyebrow dark-eyebrow">{selected.tag.toUpperCase()}</div><h2>{selected.name}, {selected.age}</h2><p>{selected.area}, {selected.city} · {selected.state}</p><p>An&#250;ncio demonstrativo. O Fogo &amp; Paix&#227;o n&#227;o organiza nem intermedeia encontros.</p><strong>{selected.price} <small>/ hora</small></strong></div></>}</div></div>}
    {vipPurchase && !vipCheckoutOpen && <button type="button" className="vip-resume-button" onClick={() => setVipCheckoutOpen(true)}>Retomar compra VIP</button>}
    {vipPurchase && vipCheckoutOpen && <div className="modal-backdrop vip-checkout-backdrop" onClick={() => setVipCheckoutOpen(false)}><section className="report-modal vip-checkout-modal" role="dialog" aria-modal="true" aria-labelledby="vip-checkout-title" onClick={event => event.stopPropagation()}><button type="button" className="modal-close" aria-label="Fechar" onClick={() => setVipCheckoutOpen(false)}>×</button><div className="form-eyebrow">SUA EXPERIÊNCIA VIP</div><h2 id="vip-checkout-title">{vipPurchase.status === 'Pago' ? 'A galeria está aberta para você' : vipPurchase.status === 'Preço não definido' ? 'Pacote VIP em configuração' : 'Seu convite está à espera'}</h2>{vipPurchase.status === 'Pago' ? <><p>Pix confirmado. Aproveite com calma esta seleção privada, preparada para despertar sua imaginação.</p><div className="purchased-vip-grid">{vipPhotoUrls.map((url, index) => <img key={url} src={url} alt={`Foto VIP comprada ${index + 1}`}/>)}</div></> : vipPurchase.status === 'Preço não definido' ? <><p>Este pacote ainda não está disponível para compra porque a anunciante não definiu o preço das fotos.</p><p role="status">Volte quando o pacote VIP estiver configurado.</p></> : <><p>Finalize o Pix de {Number(vipPurchase.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} para abrir sua galeria reservada. A equipe confirma o pagamento e libera as fotos assim que o crédito for identificado.</p>{vipPurchase.qrCode && <img className="publication-payment-qr" src={vipPurchase.qrCode} alt="QR Code Pix do pacote VIP"/>}<label>Pix Copia e Cola<input readOnly value={vipPurchase.pixCopiaECola}/></label><button type="button" className="announce" onClick={async () => { try { await navigator.clipboard.writeText(vipPurchase.pixCopiaECola); notify('Código Pix copiado.') } catch { notify('Selecione e copie o código Pix.') } }}>Copiar Pix</button><p role="status">{vipPurchase.status === 'Pendente' ? 'Aguardando a confirmação do pagamento…' : vipPurchase.status}</p><small>Esta compra inclui as fotos aprovadas que aparecem no pacote. O acesso abre após a aprovação manual da idade e a confirmação do Pix.</small></>}</section></div>}
    {expandedPhoto && <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setExpandedPhoto(null)}><button type="button" className="photo-lightbox-close" aria-label="Fechar foto ampliada" onClick={() => setExpandedPhoto(null)}>×</button><img src={expandedPhoto} alt="Foto ampliada do perfil" onClick={event => event.stopPropagation()}/></div>}
    {reportTarget && <div className="modal-backdrop report-backdrop" onClick={() => setReportTarget(null)}><section className="report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setReportTarget(null)} aria-label="Fechar">×</button><div className="form-eyebrow">DENÚNCIA DE CONTEÚDO</div><h2 id="report-title">Ajude a revisar este perfil</h2><p>Informe o motivo e os detalhes necessários para a equipe localizar e analisar a ocorrência. Não inclua dados pessoais desnecessários.</p><form className="ad-form" onSubmit={submitReport}><label>Motivo<select required value={reportReason} onChange={event => setReportReason(event.target.value)}><option value="">Selecione</option><option>Suspeita de menoridade</option><option>Imagem publicada sem autorização</option><option>Coerção ou exploração</option><option>Perfil falso ou fotos não correspondem</option><option>Fraude ou informação enganosa</option><option>Outro problema</option></select></label><label>Detalhes<textarea rows={4} maxLength={1000} value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="Descreva objetivamente o que deve ser analisado."/></label><div className="report-target-note">Perfil: {reportTarget.name} · {reportTarget.city}</div><button className="announce" disabled={reportSubmitting || !reportReason}>{reportSubmitting ? 'Registrando…' : 'Enviar denúncia'}</button><small>A denúncia é registrada no servidor e encaminhada à fila de moderação. Não é canal de emergência; em risco imediato, procure os serviços locais de emergência.</small></form></section></div>}    {showVerification && <div className="modal-backdrop verification-backdrop" onClick={closeVerification}><div className="verification-modal" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={closeVerification} aria-label="Fechar">×</button><div className="form-eyebrow">REVISÃƒO DE IDENTIDADE DO ANUNCIANTE</div><h2>Envie documento e selfie para análise</h2><p>Capture pela cÃ¢mera a frente do documento e depois uma selfie segurando o mesmo documento. A equipe revisará manualmente a idade indicada no documento e comparará a selfie com as fotos do perfil antes de aprovar o anúncio.</p><form onSubmit={async event => { event.preventDefault(); if (!draftDocument || !capturedSelfie) return; setSubmittingVerification(true); try { const saved = await saveMockVerification({ applicant: applicantName || 'Anunciante', email: applicantEmail, city: applicantState === 'DF' ? `Brasília · DF · ${applicantBrasiliaRegion}` : applicantCity ? `${applicantCity} · ${applicantState}` : 'Não informada', whatsapp: applicantWhatsapp, documentImage: draftDocument, selfieImage: capturedSelfie, googleCredential: googleSignupCredential || undefined, emailVerificationToken: signupEmailToken || undefined }); setVerificationStatus('Em análise'); setVerificationRequestId(saved.id); closeVerification(); notify(`Solicitação ${saved.id} salva para análise.`) } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível salvar a solicitação.') } finally { setSubmittingVerification(false) } }}>      <div className="verification-step"><div className="verification-step-heading"><span>1</span><div><strong>Fotografe seu documento</strong><small>Use a cÃ¢mera para capturar a frente de um documento oficial com foto.</small></div></div>{draftDocument ? <img className="selfie-capture" src={draftDocument} alt="Prévia da foto do documento"/> : cameraStream && cameraMode === 'document' ? <video ref={videoRef} autoPlay playsInline muted aria-label="CÃ¢mera para fotografar o documento"/> : <div className="camera-placeholder">A prévia do documento aparecerá aqui</div>}<div className="camera-actions">{cameraStream && cameraMode === 'document' ? <button type="button" onClick={captureDocument}>Capturar documento</button> : <button type="button" onClick={startDocumentCamera}>{draftDocument ? 'Refazer foto do documento' : 'Abrir cÃ¢mera para documento'}</button>}</div></div>
      <div className="verification-step"><div className="verification-step-heading"><span>2</span><div><strong>Tire uma selfie segurando o documento</strong><small>Deixe seu rosto e os dados do documento visíveis na mesma foto.</small></div></div>{capturedSelfie ? <img className="selfie-capture" src={capturedSelfie} alt="Prévia da selfie segurando o documento"/> : cameraStream && cameraMode === 'selfie' ? <video ref={videoRef} autoPlay playsInline muted aria-label="CÃ¢mera para selfie segurando o documento"/> : <div className="camera-placeholder">A prévia da selfie aparecerá aqui</div>}<div className="camera-actions">{cameraStream && cameraMode === 'selfie' ? <button type="button" onClick={captureSelfie}>Capturar selfie</button> : <button type="button" onClick={startSelfieCamera}>{capturedSelfie ? 'Refazer selfie' : 'Abrir cÃ¢mera para selfie'}</button>}</div></div>
      {cameraError && <p className="camera-error" role="alert">{cameraError}</p>}<label className="privacy-consent"><input type="checkbox" required/> Declaro que tenho 18 anos ou mais, sou a pessoa identificada no documento e anuncio meus próprios serviços.</label><label className="privacy-consent"><input type="checkbox" required/> Autorizo o uso destas imagens para revisão manual do cadastro e comparação com as fotos do anúncio, conforme o aviso de privacidade.</label><p className="verification-privacy-note">As imagens são enviadas ao servidor e criptografadas em repouso para revisão restrita. O operador precisa publicar aviso de privacidade, prazo de retenção e canal de exclusão antes de receber dados reais. Use apenas uma conexão HTTPS.</p><button className="announce" disabled={submittingVerification || !capturedSelfie || !draftDocument}>{submittingVerification ? 'Enviando com segurança…' : 'Enviar para análise'}</button></form><button className="manual-review" type="button" onClick={() => { closeVerification(); notify('Alternativa de revisão manual: solicite suporte para análise.') }}>Não consigo usar a cÃ¢mera — solicitar alternativa</button><small>A revisão manual não é reconhecimento biométrico automatizado nem, sozinha, garante prevenção de fraude ou conformidade legal.</small></div></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </>
}
export default App














