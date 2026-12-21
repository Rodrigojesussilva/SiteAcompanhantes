import { useEffect, useRef, useState } from 'react'
import { activateMockAdvertiser, authenticateMockAdvertiser, authenticateAdvertiserWithGoogle, confirmMockAdvertiserActive, createAdvertiserHighlight, deleteAdvertiserVipPhoto, findMockInvitation, getMockAdvertiser, getMockAdvertiserMetrics, getMockAdvertiserMetricsHistory, getPublicBillingConfig, listAdvertiserVipPhotos, requestMockPasswordReset, resetMockAdvertiserPassword, saveMockAdvertiserProfile, setMockAdvertiserAvailability, uploadAdvertiserComparisonSelfie, uploadAdvertiserVipPhoto } from './mock-verifications'
import type { AdvertiserMetricDay, AdvertiserMetrics, AdvertiserProfile, MockVerification, VipPhoto } from './mock-verifications'
import BrandSignature from './BrandSignature'
import { renderGoogleIdentityButton } from './google-identity'
import { authenticateOfflineLocalUser, createOfflineLocalUser, getOfflineLocalUser, saveOfflineLocalUserProfile } from './offline-local-user'

type Props = { screen: string; notify: (message: string) => void }
type ProfileDraft = Omit<AdvertiserProfile, 'status' | 'updatedAt' | 'lastConfirmedAt' | 'photoVerifiedAt' | 'identityVerifiedAt' | 'ageVerifiedAt'>
const serviceGroups: Record<string, string[]> = {
  'Serviços': ['Sexo anal com preservativo', 'Sexo vaginal com preservativo', 'Sexo oral com preservativo', 'Sexo oral sem preservativo', 'Beijo na boca', 'Beijo grego', 'Masturbação', 'Brinquedos eróticos'],
  'Massagens': ['Massagem relaxante', 'Massagem sensual', 'Massagem nuru', 'Massagem tÃ¢ntrica', 'Massagem tradicional'],
  'Experiências': ['Acompanhante para eventos', 'Jantar ou passeio', 'Fantasias e encenações', 'Striptease', 'Aceita filmagem']
}
const allServices = Object.values(serviceGroups).flat()
const MetricHistoryChart = ({ history, days, onDaysChange }: { history: AdvertiserMetricDay[]; days: 7 | 30 | 90; onDaysChange: (days: 7 | 30 | 90) => void }) => {
  const maxValue = Math.max(1, ...history.map(day => Math.max(day.profileViews, day.contactClicks)))
  const points = (key: keyof AdvertiserMetrics) => history.map((day, index) => `${history.length < 2 ? 50 : (index / (history.length - 1)) * 100},${94 - (day[key] / maxValue) * 82}`).join(' ')
  const hasData = history.some(day => day.profileViews || day.contactClicks)
  return <section className="advertiser-metrics-history" aria-label={`Desempenho nos últimos ${days} dias`}>
    <div className="metrics-history-heading"><div><strong>Desempenho do anúncio</strong><span>Últimos {days} dias</span></div><div className="metrics-history-controls" role="group" aria-label="Período do gráfico">{([7, 30, 90] as const).map(period => <button type="button" key={period} aria-pressed={days === period} onClick={() => onDaysChange(period)}>{period} dias</button>)}</div><div className="metrics-history-legend"><span><i className="views-legend"/> Visitas</span><span><i className="clicks-legend"/> Cliques</span></div></div>
    {hasData ? <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Gráfico diário de visitas ao perfil e cliques para ver contato">
      {[20, 45, 70, 95].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} className="metrics-grid-line"/>)}
      <polyline points={points('profileViews')} className="metrics-line metrics-line-views"/>
      <polyline points={points('contactClicks')} className="metrics-line metrics-line-clicks"/>
    </svg> : <p className="metrics-history-empty">Os gráficos aparecem conforme os perfis recebem visitas e cliques.</p>}
    <div className="metrics-history-axis"><span>{history[0]?.date ? new Date(`${history[0].date}T00:00:00`).toLocaleDateString('pt-BR') : ''}</span><span>Hoje</span></div>
  </section>
}
const getProfileCompleteness = (profile: ProfileDraft) => {
  const photoPoints = profile.photos.length >= 5 ? 20 : profile.photos.length >= 3 ? 15 : 0
  const items = [
    ['Nome de exibição', Boolean(profile.displayName.trim()), 8],
    ['Idade e gênero', Boolean(Number(profile.age) >= 18 && profile.gender), 10],
    ['Cidade e bairro', Boolean(profile.city.trim() && profile.neighborhood.trim()), 10],
    ['Descrição do anúncio', Boolean(profile.description.trim()), 15],
    ['Contato', Boolean(profile.contact.trim()), 8],
    ['Pelo menos três fotos', photoPoints >= 15, 15],
    ['Cinco fotos para um perfil mais completo', profile.photos.length >= 5, 5],
    ['Preços principais', Boolean(Number(profile.pricePerHour) > 0 && Number(profile.pricePerNight) > 0), 10],
    ['Locais e formas de pagamento', Boolean(profile.serviceLocations.length && profile.paymentMethods.length), 10],
    ['Serviços informados', Object.values(profile.services).some(value => value !== 'unavailable'), 4],
    ['Idiomas', profile.languages.length > 0, 2],
    ['Vídeo de apresentação', Boolean(profile.videoUrl.trim()), 3]
  ] as const
  const score = items.reduce((total, [, complete, points]) => total + (complete ? points : 0), 0)
  return { score, suggestions: items.filter(([, complete]) => !complete).map(([label]) => label) }
}
const emptyProfile = (record?: MockVerification): ProfileDraft => ({
  displayName: record?.applicant || '', city: record?.city?.split(' · ')[0] || '', neighborhood: (record?.city?.split(' · ')[1] === 'DF' ? record.city.split(' · ')[2] : '') || '', description: '', contact: '', photos: [], videoUrl: '',
  pricePerHour: '', pricePerTwoHours: '', pricePerNight: '', priceAtAdvertiserLocation: '', priceAtClientLocation: '',
  serviceLocations: [], paymentMethods: [], heightCm: '', weightKg: '', age: '', gender: '', shoeSize: '', ethnicity: '', vipBundlePrice: '14.90',
  hairColor: '', hairLength: '', eyeColor: '', orientation: '', tattoos: '', piercings: '', anatomy: '',
  availableForTravel: false, languages: [], services: Object.fromEntries(allServices.map(service => [service, 'unavailable']))
})

const photoData = async (file: File) => {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.78)
}

export default function AdvertiserPortal({ screen, notify }: Props) {
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [accountId, setAccountId] = useState(sessionStorage.getItem('mock-advertiser-session') || localStorage.getItem('offline-advertiser-session') || '')
  const [loginError, setLoginError] = useState('')
  const [offlineRegistrationOpen, setOfflineRegistrationOpen] = useState(false)
  const [offlineName, setOfflineName] = useState('')
  const [offlinePassword, setOfflinePassword] = useState('')
  const [offlinePasswordConfirmation, setOfflinePasswordConfirmation] = useState('')
  const [offlineAccountError, setOfflineAccountError] = useState('')
  const [googleLoginError, setGoogleLoginError] = useState('')
  const googleButton = useRef<HTMLDivElement>(null)
  const [recoveringPassword, setRecoveringPassword] = useState(false)
  const [recoveryAccountId, setRecoveryAccountId] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [working, setWorking] = useState(false)
  const [activationToken, setActivationToken] = useState(() => new URLSearchParams(window.location.search).get('convite') || '')
  const [invitation, setInvitation] = useState<(Pick<MockVerification, 'id' | 'applicant'> & { invitationExpiresAt: string }) | null>(null)
  const [activationError, setActivationError] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [record, setRecord] = useState<MockVerification | null>(null)
  const [profile, setProfile] = useState<ProfileDraft>(emptyProfile())
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileStatus, setProfileStatus] = useState<AdvertiserProfile['status'] | ''>('')
  const [profileSaveMessage, setProfileSaveMessage] = useState('')
  const [paymentCopied, setPaymentCopied] = useState(false)
  const [highlightBusy, setHighlightBusy] = useState(false)
  const [highlightPix, setHighlightPix] = useState<{ amount: number; durationDays: number; pixCopiaECola?: string; qrCode?: string } | null>(null)
  const [highlightPrice, setHighlightPrice] = useState({ amount: 9.9, days: 7 })
  const [metrics, setMetrics] = useState<AdvertiserMetrics>({ profileViews: 0, contactClicks: 0 })
  const [metricsHistory, setMetricsHistory] = useState<AdvertiserMetricDay[]>([])
  const [metricsPeriod, setMetricsPeriod] = useState<7 | 30 | 90>(30)
  const fileInput = useRef<HTMLInputElement>(null)
  const selfieInput = useRef<HTMLInputElement>(null)
  const vipFileInput = useRef<HTMLInputElement>(null)
  const [vipPhotos, setVipPhotos] = useState<VipPhoto[]>([])
  const [vipPhotoBusy, setVipPhotoBusy] = useState(false)
  const [vipRightsAccepted, setVipRightsAccepted] = useState(false)
  const [photoRightsAccepted, setPhotoRightsAccepted] = useState(false)
  const [selfieBusy, setSelfieBusy] = useState(false)
  const completion = getProfileCompleteness(profile)
  const highlightPromotion = record?.profile?.featuredPromotion
  const highlightActive = highlightPromotion?.status === 'Pago' && Date.parse(highlightPromotion.featuredUntil || '') > Date.now()

  useEffect(() => { getPublicBillingConfig().then(config => setHighlightPrice({ amount: config.profileHighlightPriceBrl || 9.9, days: config.profileHighlightDurationDays || 7 })).catch(() => undefined) }, [])

  useEffect(() => {
    if (screen !== 'entrar' || recoveringPassword || !googleButton.current) return
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) return
    let active = true
    let timer = 0
    let removeButton: () => void = () => {}
    const setup = () => {
      if (!window.google) { timer = window.setTimeout(setup, 100); return }
      if (!googleButton.current) return
      removeButton = renderGoogleIdentityButton(googleButton.current, clientId, credential => {
        setWorking(true)
        setLoginError('')
        setGoogleLoginError('')
        authenticateAdvertiserWithGoogle(credential).then(result => {
          if (!active) return
          sessionStorage.setItem('mock-advertiser-session', result.id)
          setAccountId(result.id)
          window.location.hash = 'perfil'
        }).catch(error => { if (active) setGoogleLoginError(error instanceof Error ? error.message : 'Não foi possível entrar com Google.') }).finally(() => { if (active) setWorking(false) })
      })
    }
    setup()
    return () => { active = false; window.clearTimeout(timer); removeButton() }
  }, [screen, recoveringPassword])

  useEffect(() => {
    if (!activationToken) return
    findMockInvitation(activationToken).then(found => {
      if (!found || !found.invitationExpiresAt || new Date(found.invitationExpiresAt).getTime() < Date.now()) {
        setActivationError('Este link expirou ou já foi utilizado. Peça um novo link à equipe.')
        return
      }
      setInvitation(found)
    }).catch(error => setActivationError(error instanceof Error ? error.message : 'Não foi possível abrir o convite.'))
  }, [activationToken])

  useEffect(() => {
    if (screen !== 'perfil' || !accountId) return
    let mounted = true
    setProfileLoading(true)
    if (accountId.startsWith('offline:')) {
      getOfflineLocalUser(accountId).then(user => {
        if (!mounted) return
        if (!user) {
          sessionStorage.removeItem('mock-advertiser-session')
          localStorage.removeItem('offline-advertiser-session')
          setAccountId('')
          setProfileLoading(false)
          return
        }
        setRecord({ id: user.id, applicant: user.displayName, email: user.email, city: '', status: 'Em análise', createdAt: user.createdAt })
        const savedProfile = user.profile as Partial<ProfileDraft> | null
        setProfile({ ...emptyProfile({ applicant: user.displayName, email: user.email, city: '', id: user.id, status: 'Em análise', createdAt: user.createdAt }), ...savedProfile, vipBundlePrice: savedProfile?.vipBundlePrice ? String(savedProfile.vipBundlePrice) : '14.90', services: { ...emptyProfile().services, ...savedProfile?.services } })
        setProfileStatus('Rascunho')
        setMetrics({ profileViews: 0, contactClicks: 0 })
        setMetricsHistory([])
        setVipPhotos([])
        setProfileLoading(false)
      }).catch(error => {
        if (mounted) { notify(error instanceof Error ? error.message : 'Não foi possível abrir a conta local.'); setProfileLoading(false) }
      })
      return () => { mounted = false }
    }
    getMockAdvertiserMetrics(accountId).then(setMetrics).catch(() => setMetrics({ profileViews: 0, contactClicks: 0 }))
    const metricsRefresh = window.setInterval(() => getMockAdvertiserMetrics(accountId).then(value => { if (mounted) setMetrics(value) }).catch(() => undefined), 10000)
    const paymentRefresh = window.setInterval(() => getMockAdvertiser(accountId).then(found => {
      if (!mounted || !found.profile) return
      setProfileStatus(found.profile.status)
      setRecord(current => current ? { ...current, ...found, profile: found.profile } : found)
    }).catch(() => undefined), 5000)
    getMockAdvertiser(accountId).then(found => {
      if (!mounted) return
      if (!found) {
        sessionStorage.removeItem('mock-advertiser-session')
        setAccountId('')
        setProfileLoading(false)
        return
      }
      setRecord(found)
      listAdvertiserVipPhotos().then(photos => { if (mounted) setVipPhotos(photos) }).catch(() => { if (mounted) setVipPhotos([]) })
      const editableProfile = found.profile?.draftProfile || found.profile
      setProfile({ ...emptyProfile(found), ...editableProfile, vipBundlePrice: editableProfile?.vipBundlePrice ? String(editableProfile.vipBundlePrice) : '14.90', services: { ...emptyProfile(found).services, ...editableProfile?.services } })
      setProfileStatus(found.profile?.status || '')
      setProfileLoading(false)
    }).catch(error => {
      if (mounted) { notify(error instanceof Error ? error.message : 'Não foi possível abrir seu perfil.'); setProfileLoading(false) }
    })
    return () => { mounted = false; window.clearInterval(metricsRefresh); window.clearInterval(paymentRefresh) }
  }, [screen, accountId, notify])

  useEffect(() => {
    if (screen !== 'perfil' || !accountId) return
    if (accountId.startsWith('offline:')) { setMetricsHistory([]); return }
    let mounted = true
    const refresh = () => getMockAdvertiserMetricsHistory(metricsPeriod).then(value => { if (mounted) setMetricsHistory(value) }).catch(() => undefined)
    refresh()
    const timer = window.setInterval(refresh, 60000)
    return () => { mounted = false; window.clearInterval(timer) }
  }, [screen, accountId, metricsPeriod])

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setWorking(true)
    setLoginError('')
    try {
      const { id } = await authenticateMockAdvertiser(loginEmail, loginPassword)
      sessionStorage.setItem('mock-advertiser-session', id)
      setAccountId(id)
      setLoginPassword('')
      window.location.hash = 'perfil'
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'N\u00e3o foi poss\u00edvel entrar.') }
    finally { setWorking(false) }
  }
  const loginOffline = async () => {
    setWorking(true)
    setOfflineAccountError('')
    try {
      const user = await authenticateOfflineLocalUser(loginEmail, loginPassword)
      sessionStorage.setItem('mock-advertiser-session', user.id)
      localStorage.setItem('offline-advertiser-session', user.id)
      setAccountId(user.id)
      setLoginPassword('')
      window.location.hash = 'perfil'
    } catch (error) { setOfflineAccountError(error instanceof Error ? error.message : 'Não foi possível entrar na conta local.') }
    finally { setWorking(false) }
  }

  const createOfflineAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setOfflineAccountError('')
    if (offlinePassword !== offlinePasswordConfirmation) { setOfflineAccountError('As senhas não coincidem.'); return }
    setWorking(true)
    try {
      const initialProfile = emptyProfile({ applicant: offlineName, city: '', email: loginEmail, id: '', status: 'Em análise', createdAt: new Date().toISOString() })
      const user = await createOfflineLocalUser(offlineName, loginEmail, offlinePassword, initialProfile)
      sessionStorage.setItem('mock-advertiser-session', user.id)
      localStorage.setItem('offline-advertiser-session', user.id)
      setAccountId(user.id)
      setLoginPassword('')
      setOfflinePassword('')
      setOfflinePasswordConfirmation('')
      setOfflineRegistrationOpen(false)
      window.location.hash = 'perfil'
      notify('Conta local criada. Ela e o rascunho ficam somente neste aparelho.')
    } catch (error) { setOfflineAccountError(error instanceof Error ? error.message : 'Não foi possível criar a conta local.') }
    finally { setWorking(false) }
  }
  const findRecoveryAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setWorking(true)
    setRecoveryError('')
    try {
      const result = await requestMockPasswordReset(loginEmail)
      setRecoveryAccountId('requested')
      setRecoveryError(result.message)
    } catch (error) { setRecoveryError(error instanceof Error ? error.message : 'Não foi possível solicitar o código.') }
    finally { setWorking(false) }
  }

  const saveRecoveryPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRecoveryError('')
    if (newPassword.length < 8) { setRecoveryError('A nova senha deve ter pelo menos 8 caracteres.'); return }
    if (newPassword !== passwordConfirmation) { setRecoveryError('As senhas não coincidem.'); return }
    setWorking(true)
    try {
      await resetMockAdvertiserPassword(loginEmail, recoveryCode, newPassword)
      setRecoveringPassword(false)
      setRecoveryAccountId('')
      setRecoveryCode('')
      setNewPassword('')
      setPasswordConfirmation('')
      setLoginError('Senha atualizada. Entre com sua nova senha.')
    } catch (error) { setRecoveryError(error instanceof Error ? error.message : 'Não foi possível atualizar a senha.') }
    finally { setWorking(false) }
  }

  const activate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (newPassword.length < 8) { setActivationError('Crie uma senha com pelo menos 8 caracteres.'); return }
    if (newPassword !== passwordConfirmation) { setActivationError('As senhas não coincidem.'); return }
    setWorking(true)
    setActivationError('')
    try {
      const id = await activateMockAdvertiser(activationToken, newPassword)
      sessionStorage.setItem('mock-advertiser-session', id)
      setAccountId(id)
      setActivationToken('')
      setInvitation(null)
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`)
      window.location.hash = 'perfil'
    } catch (error) { setActivationError(error instanceof Error ? error.message : 'Não foi possível ativar seu acesso.') }
    finally { setWorking(false) }
  }

  const saveProfile = async (submitForReview: boolean) => {
    setProfileSaveMessage('')
    if (submitForReview && !photoRightsAccepted) {
      setProfileSaveMessage('Confirme a autorização de uso de cada foto antes de enviar o anúncio para revisão.')
      return
    }
    if (!accountId) {
      setProfileSaveMessage('Sua sessão expirou. Saia e entre novamente para enviar o perfil.')
      return
    }
    const missingFields = submitForReview ? [
      [!profile.displayName.trim(), 'nome de exibição'],
      [!profile.city.trim(), 'cidade'],
      [!profile.neighborhood.trim(), 'bairro ou região'],
      [!profile.description.trim(), 'descrição'],
      [!profile.contact.trim(), 'telefone ou WhatsApp'],
      [profile.photos.length < 3, 'pelo menos três fotos'],
      [Number(profile.age) < 18, 'idade de 18 anos ou mais'],
      [!profile.gender, 'gênero'],
      [!profile.serviceLocations.length, 'local de atendimento'],
      [!profile.paymentMethods.length, 'forma de pagamento'],
      [Number(profile.pricePerHour) <= 0, 'preço de uma hora'],
      [Number(profile.pricePerNight) <= 0, 'preço de pernoite']
    ].filter(([missing]) => missing).map(([, label]) => label as string) : []
    if (missingFields.length) {
      setProfileSaveMessage(`Antes de enviar, preencha: ${missingFields.join(', ')}.`)
      return
    }    setWorking(true)
    try {
      if (accountId.startsWith('offline:')) {
        await saveOfflineLocalUserProfile(accountId, profile)
        setProfileStatus('Rascunho')
        setProfileSaveMessage('Rascunho criptografado salvo neste aparelho. Ele ainda não foi enviado ao servidor.')
        notify('Rascunho local salvo neste aparelho.')
        return
      }
      const saved = await saveMockAdvertiserProfile(accountId, profile, submitForReview, photoRightsAccepted)
      setProfileStatus(saved.status)
      setRecord(current => current ? { ...current, profile: saved } : current)
      if (submitForReview) setPhotoRightsAccepted(false)
      setProfileSaveMessage(submitForReview ? 'Perfil enviado para revisão da equipe.' : 'Rascunho salvo no servidor.')
      notify(submitForReview ? 'Perfil enviado para revisão da equipe.' : 'Rascunho salvo no servidor.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível salvar o perfil.'
      setProfileSaveMessage(`Falha ao enviar: ${message}`)
      notify(message)
    } finally { setWorking(false) }
  }
  const confirmProfileActive = async () => {
    setWorking(true)
    try {
      const saved = await confirmMockAdvertiserActive()
      setRecord(current => current ? { ...current, profile: { ...current.profile!, ...saved } } : current)
      notify('Anúncio confirmado como ativo.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível confirmar o anúncio.') }
    finally { setWorking(false) }
  }
  const changeProfileAvailability = async (active: boolean) => {
    setWorking(true)
    try {
      const saved = await setMockAdvertiserAvailability(active)
      setProfileStatus(saved.status)
      setRecord(current => current ? { ...current, profile: saved } : current)
      notify(active ? 'Anúncio reativado.' : 'Anúncio pausado e removido da vitrine.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível alterar a disponibilidade do anúncio.') }
    finally { setWorking(false) }
  }

  const requestHighlight = async () => {
    setHighlightBusy(true)
    try { const promotion = await createAdvertiserHighlight(); setHighlightPix(promotion); setRecord(current => current?.profile ? { ...current, profile: { ...current.profile, featuredPromotion: promotion } } : current) }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível preparar o destaque.') }
    finally { setHighlightBusy(false) }
  }
  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    try {
      const images = await Promise.all(Array.from(files).slice(0, 8 - profile.photos.length).map(photoData))
      setProfile(current => ({ ...current, photos: [...current.photos, ...images] }))
      setPhotoRightsAccepted(false)
    } catch { notify('Não foi possível carregar uma das fotos. Escolha outro arquivo.') }
    if (fileInput.current) fileInput.current.value = ''
  }

  const refreshComparisonSelfie = async (file?: File) => {
    if (!file) return
    setSelfieBusy(true)
    try {
      await uploadAdvertiserComparisonSelfie(await photoData(file))
      setRecord(current => current ? { ...current, hasSelfieImage: true, mediaPurgedAt: null } : current)
      notify('Selfie enviada com segurança. Ela será removida após a comparação das fotos ou ao fim do prazo de retenção.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível enviar a selfie.') }
    finally { setSelfieBusy(false); if (selfieInput.current) selfieInput.current.value = '' }
  }

  const addVipPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    if (!vipRightsAccepted) { notify('Confirme a autorização de uso destas fotos VIP antes do envio.'); if (vipFileInput.current) vipFileInput.current.value = ''; return }
    setVipPhotoBusy(true)
    try {
      const remaining = Math.max(0, 8 - vipPhotos.length)
      if (!remaining) { notify('O limite de oito fotos VIP já foi atingido.'); return }
      for (const file of Array.from(files).slice(0, remaining)) await uploadAdvertiserVipPhoto(await photoData(file), vipRightsAccepted)
      setVipPhotos(await listAdvertiserVipPhotos())
      setVipRightsAccepted(false)
      notify('Fotos VIP enviadas para revisão em armazenamento protegido.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível enviar as fotos VIP.') }
    finally { setVipPhotoBusy(false); if (vipFileInput.current) vipFileInput.current.value = '' }
  }

  const removeVipPhoto = async (id: string) => {
    try { await deleteAdvertiserVipPhoto(id); setVipPhotos(current => current.filter(photo => photo.id !== id)); notify('Foto VIP removida.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível remover a foto VIP.') }
  }

  return <>
    <section className={`inner-page login-page${screen === 'perfil' ? ' profile-screen' : ''}`} hidden={screen !== 'entrar' && screen !== 'perfil'}>
      {screen === 'perfil' && accountId ? <div className="profile-builder">
        <div className="profile-builder-heading"><BrandSignature className="portal-inline-signature"/><div><div className="eyebrow">�?REA DO ANUNCIANTE</div><h1>Seu perfil, <em>suas regras.</em></h1><p>{accountId.startsWith('offline:') ? 'Complete as informações e salve o rascunho neste aparelho.' : 'Complete as informações e envie o anúncio para revisão.'}</p></div></div>
        {accountId.startsWith('offline:') && <p className="offline-local-notice" role="status">Conta local temporária: conta e rascunho criptografados neste aparelho. Nada foi publicado ou enviado ao servidor.</p>}
        {profileLoading ? <div className="profile-builder-card">Carregando seu perfil…</div> : <>
      <div className="profile-completion"><div className="profile-completion-heading"><strong>Completude do anúncio</strong><span>{completion.score}%</span></div><progress max="100" value={completion.score} aria-label={`Completude do anúncio: ${completion.score}%`}/>{completion.suggestions.length > 0 && <div className="profile-improvement-guide"><strong>Próximas melhorias</strong><ul>{completion.suggestions.slice(0, 5).map(item => <li key={item}><a href="#profile-editor">{item}</a></li>)}</ul><p>Complete essas informações para que visitantes encontrem detalhes importantes no seu anúncio.</p></div>}</div>
<div className="profile-review-status"><strong>{profileStatus || 'Rascunho'}</strong><span>{profileStatus === 'Em revisão' ? 'Sua publicação será analisada pela equipe.' : profileStatus === 'Aguardando pagamento' ? 'Seu anúncio foi aprovado e aguarda a confirmação do Pix pela equipe.' : profileStatus === 'Pausado pela anunciante' ? 'Seu anúncio está pausado e não aparece na busca.' : profileStatus === 'Aprovado' ? record?.profile?.publishedUntil ? `Seu anúncio está publicado até ${new Date(record.profile.publishedUntil).toLocaleDateString('pt-BR')}.` : 'Seu anúncio foi aprovado pela equipe.' : profileStatus === 'Ajustes solicitados' ? 'Revise as informações e envie novamente.' : 'Seu anúncio ainda não está publicado.'}</span></div>
          {record?.profile?.status === 'Aguardando pagamento' && record.profile.payment?.status === 'Pendente' && <section className="publication-payment-panel"><div><div className="form-eyebrow">LIBERAÇÃO DO ANÚNCIO</div><h2>Seu anúncio foi aprovado</h2><p>Faça o Pix abaixo para concluir a publicação. A equipe confirma o crédito manualmente e libera o perfil após a conferência.</p><strong className="publication-payment-amount">{Number(record.profile.payment.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong></div><img className="publication-payment-qr" src={record.profile.payment.qrCode || ''} alt="QR Code Pix para pagar a publicação"/><label>Pix Copia e Cola<input readOnly aria-label="Pix Copia e Cola da publicação" value={record.profile.payment.pixCopiaECola || ''}/></label><button type="button" className="announce" onClick={async () => { try { await navigator.clipboard.writeText(record.profile!.payment!.pixCopiaECola || ''); setPaymentCopied(true); notify('Código Pix copiado.') } catch { notify('Não foi possível copiar o código Pix. Selecione e copie o campo.') } }}>{paymentCopied ? 'Pix copiado' : 'Copiar código Pix'}</button><small>O QR usa o recebedor oficial da plataforma. A publicação só fica visível depois da confirmação da equipe.</small></section>}
          {profileStatus === 'Aprovado' && <section className="profile-trust-panel" aria-label="Status das verificações e atualização do anúncio"><strong>Transparência do anúncio</strong><ul><li>{record?.identityVerifiedAt ? `Identidade conferida pela equipe em ${new Date(record.identityVerifiedAt).toLocaleDateString('pt-BR')}` : 'Identidade ainda sem data de conferência registrada'}</li><li>{record?.ageVerifiedAt ? `Idade conferida pela equipe em ${new Date(record.ageVerifiedAt).toLocaleDateString('pt-BR')}` : 'Idade ainda sem data de conferência registrada'}</li><li>{record?.profile?.photoVerifiedAt ? `Fotos comparadas com a selfie em ${new Date(record.profile.photoVerifiedAt).toLocaleDateString('pt-BR')}` : 'As fotos atuais ainda não foram aprovadas pela equipe'}</li><li>{record?.profile?.lastConfirmedAt ? `Anúncio confirmado ativo em ${new Date(record.profile.lastConfirmedAt).toLocaleDateString('pt-BR')}` : 'Anúncio ainda não confirmado como ativo'}</li></ul>{record?.profile?.lastConfirmedAt && Date.now() - Date.parse(record.profile.lastConfirmedAt) < 30 * 24 * 60 * 60 * 1000 ? <small>Obrigado por manter seu anúncio atualizado.</small> : <><p>Confirme que seu anúncio continua ativo. O lembrete aparece após 30 dias.</p><button type="button" className="profile-save-draft" disabled={working || Boolean(record?.profile?.lastConfirmedAt && Date.now() - Date.parse(record.profile.lastConfirmedAt) < 7 * 24 * 60 * 60 * 1000)} onClick={() => void confirmProfileActive()}>{working ? 'Salvando…' : 'Confirmar que meu anúncio está ativo'}</button></>}</section>}
          {record?.profile?.draftProfile && <div className="draft-saved-notice" role="status"><strong>Alterações salvas como rascunho</strong><span>O anúncio publicado continua igual até você enviar as alterações para revisão.</span></div>}
          {(profileStatus === 'Aprovado' || profileStatus === 'Pausado pela anunciante') && <section className="profile-availability-panel"><div><strong>{profileStatus === 'Aprovado' ? 'Seu anúncio está visível' : 'Seu anúncio está pausado'}</strong><p>{profileStatus === 'Aprovado' ? 'Pausar oculta o perfil da busca sem apagar seus dados.' : 'Reative quando quiser voltar a aparecer na busca.'}</p></div><button type="button" className={profileStatus === 'Aprovado' ? 'profile-save-draft' : 'announce'} disabled={working} onClick={() => void changeProfileAvailability(profileStatus !== 'Aprovado')}>{working ? 'Atualizando…' : profileStatus === 'Aprovado' ? 'Pausar anúncio' : 'Reativar anúncio'}</button></section>}
          {profileStatus === 'Aprovado' && <section className="profile-highlight-panel">
            <div><strong>{highlightActive ? 'Anúncio em destaque patrocinado' : 'Destaque patrocinado'}</strong><p>{highlightPromotion?.status === 'Pendente' ? 'Pix aguardando conferência manual da equipe.' : highlightActive ? `Ativo até ${new Date(highlightPromotion.featuredUntil!).toLocaleDateString('pt-BR')}.` : `Destaque local por ${highlightPrice.days} dias · ${highlightPrice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`}</p></div>
            <p className="sponsored-placement-rules">Prioridade somente nas buscas específicas da cidade/região informada no seu perfil. Nessas buscas, aparece no início após os filtros; entre os patrocinados, a ativação mais recente vem primeiro. Em buscas gerais, o perfil mantém o rótulo patrocinado sem ganhar prioridade. Patrocínio não é verificação.</p>
            {(!highlightPromotion || (highlightPromotion.status === 'Pago' && !highlightActive)) && <button type="button" className="announce" disabled={highlightBusy} onClick={() => void requestHighlight()}>{highlightBusy ? 'Preparando Pix…' : 'Contratar destaque'}</button>}
            {highlightPromotion?.status === 'Pendente' && (highlightPix || highlightPromotion.qrCode) && <div className="highlight-pix"><img src={highlightPix?.qrCode || highlightPromotion.qrCode} alt="QR Code Pix para contratar destaque"/><div><strong>{Number(highlightPromotion.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} · {highlightPromotion.durationDays} dias</strong><p>O destaque só será ativado após a equipe confirmar o crédito.</p><button type="button" onClick={() => { void navigator.clipboard.writeText(highlightPix?.pixCopiaECola || highlightPromotion.pixCopiaECola || '').then(() => notify('Código Pix copiado.')).catch(() => notify('Não foi possível copiar o código Pix.')) }}>Copiar código Pix</button></div></div>}
          </section>}
          {['Aprovado', 'Pausado pela anunciante'].includes(profileStatus) && record?.profile?.updatedAt && Date.now() - Date.parse(record.profile.updatedAt) >= 30 * 24 * 60 * 60 * 1000 && <div className="profile-stale-notice" role="status"><strong>Seu anúncio pode estar desatualizado</strong><span>Confira preços, fotos e formas de contato. A última atualização foi em {new Date(record.profile.updatedAt).toLocaleDateString('pt-BR')}.</span><a href="#profile-editor">Revisar anúncio</a></div>}
          {record?.profile?.reviewFeedback && <div className="profile-review-feedback"><strong>{profileStatus === 'Ajustes solicitados' ? 'O que precisa ser ajustado' : 'Retorno da revisão'}</strong><p>{record.profile.reviewFeedback}</p></div>}
          <div className="advertiser-performance"><div><strong>{metrics.profileViews.toLocaleString('pt-BR')}</strong><span>Visitas ao perfil</span></div><div><strong>{metrics.contactClicks.toLocaleString('pt-BR')}</strong><span>Cliques para ver contato</span></div><small>Contagem do sistema; pode incluir visitas repetidas e não identifica pessoas únicas.</small></div><MetricHistoryChart history={metricsHistory} days={metricsPeriod} onDaysChange={setMetricsPeriod}/>
          {record?.activatedAt && !record.hasSelfieImage && <section className="profile-trust-panel"><strong>Nova selfie para comparar suas fotos</strong><p>A selfie anterior foi removida conforme o prazo de retenção. Envie uma nova imagem para a equipe poder revisar este anúncio.</p><button type="button" className="profile-save-draft" disabled={selfieBusy} onClick={() => selfieInput.current?.click()}>{selfieBusy ? 'Enviando…' : 'Enviar selfie de comparação'}</button><input ref={selfieInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={event => void refreshComparisonSelfie(event.target.files?.[0])}/></section>}
          <form id="profile-editor" className="ad-form profile-builder-card" onSubmit={event => { event.preventDefault(); void saveProfile(false) }}>
            <div className="form-eyebrow">1 · FOTOS DO PERFIL</div><p>Adicione até oito imagens. A primeira será a capa do seu anúncio.</p>
            <div className="profile-photo-grid">{profile.photos.map((photo, index) => <figure key={`${index}-${photo.slice(0, 32)}`}><img src={photo} alt={`Foto ${index + 1} do perfil`}/><button type="button" aria-label={`Remover foto ${index + 1}`} onClick={() => { setProfile(current => ({ ...current, photos: current.photos.filter((_, photoIndex) => photoIndex !== index) })); setPhotoRightsAccepted(false) }}>Remover</button></figure>)}<button type="button" className="add-profile-photo" onClick={() => fileInput.current?.click()}>+ Adicionar fotos</button></div>
            <input ref={fileInput} className="visually-hidden" type="file" accept="image/*" multiple onChange={event => void addPhotos(event.target.files)}/>
            <label className="photo-rights-confirmation"><input type="checkbox" checked={photoRightsAccepted} onChange={event => setPhotoRightsAccepted(event.target.checked)}/> Confirmo que tenho autorização para usar todas as fotos do anúncio, que todas as pessoas retratadas são adultas e consentiram com a publicação, e que não estou enviando imagem íntima sem consentimento. Esta confirmação será registrada com a versão das regras e a impressão digital de cada arquivo.</label>
            <section className="vip-photo-manager"><div className="form-eyebrow">PACOTE DE FOTOS VIP</div><p>Monte uma galeria que revele um pouco mais de você e deixe o restante à imaginação. Suas fotos passam por revisão; só visitantes com idade aprovada podem comprar o acesso.</p><label>Preço da sua galeria VIP (R$)<input type="number" min="1" max="5000" step="0.01" value={profile.vipBundlePrice ?? ''} onChange={event => setProfile(current => ({ ...current, vipBundlePrice: event.target.value }))} placeholder="14,90 para o pacote completo"/></label><small>Preço do pacote completo, não por foto. Valor padrão recomendado: R$ 14,90.</small><label className="photo-rights-confirmation"><input type="checkbox" checked={vipRightsAccepted} onChange={event => setVipRightsAccepted(event.target.checked)}/> Confirmo que tenho autorização para cada foto VIP enviada, que todas as pessoas retratadas são adultas e consentiram com esse uso. O sistema registrará esta confirmação por arquivo.</label><div className="vip-photo-grid">{vipPhotos.map(photo => <figure key={photo.id}><img src={`/api/advertiser/vip-photos/${encodeURIComponent(photo.id)}/image`} alt="Prévia privada de foto VIP"/><figcaption>{photo.status}{photo.reviewFeedback ? ` · ${photo.reviewFeedback}` : ''}</figcaption><button type="button" onClick={() => void removeVipPhoto(photo.id)}>Remover</button></figure>)}{vipPhotos.length < 8 && <button type="button" className="add-profile-photo" disabled={vipPhotoBusy} onClick={() => vipFileInput.current?.click()}>{vipPhotoBusy ? 'Enviando…' : '+ Adicionar fotos VIP'}</button>}</div><input ref={vipFileInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => void addVipPhotos(event.target.files)}/><small>Envie apenas imagens suas, de pessoas adultas e com autorização de uso. Até oito fotos. Quem comprar recebe acesso ao conjunto aprovado no momento da compra.</small></section>
            <div className="form-eyebrow">2 · SOBRE O ANÚNCIO</div>
            <label>Nome para exibição<input required value={profile.displayName} onChange={event => setProfile(current => ({ ...current, displayName: event.target.value }))}/></label>
            <div className="profile-prices"><label>Cidade<input required value={profile.city} onChange={event => setProfile(current => ({ ...current, city: event.target.value }))}/></label><label>Bairro ou região<input required value={profile.neighborhood} onChange={event => setProfile(current => ({ ...current, neighborhood: event.target.value }))}/></label></div>
            <label>Sobre mim<textarea required rows={5} maxLength={1500} value={profile.description} onChange={event => setProfile(current => ({ ...current, description: event.target.value }))} placeholder="Apresente-se e conte o que as pessoas precisam saber sobre seu anúncio."/></label>
            <div className="profile-prices"><label>Telefone ou WhatsApp<input required value={profile.contact} onChange={event => setProfile(current => ({ ...current, contact: event.target.value }))}/></label><label>Link de vídeo (opcional)<input type="url" value={profile.videoUrl} onChange={event => setProfile(current => ({ ...current, videoUrl: event.target.value }))} placeholder="https://"/></label></div>
            <div className="form-eyebrow">3 · ATENDIMENTO E VALORES</div>
            <fieldset className="profile-choice-group"><legend>Locais de atendimento *</legend>{['No meu local', 'A domicílio', 'Hotel ou motel', 'Online'].map(item => <label key={item}><input type="checkbox" checked={profile.serviceLocations.includes(item)} onChange={event => setProfile(current => ({ ...current, serviceLocations: event.target.checked ? [...current.serviceLocations, item] : current.serviceLocations.filter(value => value !== item) }))}/>{item}</label>)}</fieldset>
            <div className="profile-prices">{[['Uma hora (R$)', 'pricePerHour'], ['Duas horas (R$)', 'pricePerTwoHours'], ['Pernoite (R$)', 'pricePerNight'], ['No meu local (R$)', 'priceAtAdvertiserLocation'], ['A domicílio (R$)', 'priceAtClientLocation']].map(([label, key]) => <label key={key}>{label}<input required={key === 'pricePerHour' || key === 'pricePerNight'} type="number" min="0" step="0.01" value={profile[key as keyof ProfileDraft] as string} onChange={event => setProfile(current => ({ ...current, [key]: event.target.value }))}/></label>)}</div>
            <fieldset className="profile-choice-group"><legend>Formas de pagamento aceitas *</legend>{['Dinheiro', 'Pix', 'Cartão de débito', 'Cartão de crédito', 'Transferência'].map(item => <label key={item}><input type="checkbox" checked={profile.paymentMethods.includes(item)} onChange={event => setProfile(current => ({ ...current, paymentMethods: event.target.checked ? [...current.paymentMethods, item] : current.paymentMethods.filter(value => value !== item) }))}/>{item}</label>)}</fieldset>
            <div className="form-eyebrow">4 · CARACTER�?STICAS</div>
            <div className="profile-prices">{[['Idade', 'age'], ['Altura (cm)', 'heightCm'], ['Peso (kg)', 'weightKg'], ['Número do calçado', 'shoeSize']].map(([label, key]) => <label key={key}>{label}<input required={key === 'age'} type="number" min={key === 'age' ? 18 : 0} max={key === 'age' ? 99 : undefined} value={profile[key as keyof ProfileDraft] as string} onChange={event => setProfile(current => ({ ...current, [key]: event.target.value }))}/></label>)}</div>
            <div className="profile-prices"><label>Gênero<select required value={profile.gender} onChange={event => setProfile(current => ({ ...current, gender: event.target.value }))}><option value="">Selecione</option>{['Feminino', 'Masculino', 'Trans feminina', 'Trans masculino', 'Não binário'].map(item => <option key={item}>{item}</option>)}</select></label><label>Etnia<input value={profile.ethnicity} onChange={event => setProfile(current => ({ ...current, ethnicity: event.target.value }))}/></label></div>
            <div className="profile-prices">{[['Cor do cabelo', 'hairColor'], ['Comprimento do cabelo', 'hairLength'], ['Cor dos olhos', 'eyeColor'], ['Orientação sexual', 'orientation'], ['Tatuagens', 'tattoos'], ['Piercings', 'piercings'], ['Características físicas (opcional)', 'anatomy']].map(([label, key]) => <label key={key}>{label}<input value={profile[key as keyof ProfileDraft] as string} onChange={event => setProfile(current => ({ ...current, [key]: event.target.value }))}/></label>)}</div>
            <fieldset className="profile-choice-group"><legend>Idiomas</legend>{['Português', 'Inglês', 'Espanhol', 'Francês', 'Outro'].map(item => <label key={item}><input type="checkbox" checked={profile.languages.includes(item)} onChange={event => setProfile(current => ({ ...current, languages: event.target.checked ? [...current.languages, item] : current.languages.filter(value => value !== item) }))}/>{item}</label>)}</fieldset>
            <label className="profile-travel"><input type="checkbox" checked={profile.availableForTravel} onChange={event => setProfile(current => ({ ...current, availableForTravel: event.target.checked }))}/> Disponível para viagens</label>
            <div className="form-eyebrow">5 · SERVIÇOS</div><p>Marque cada item como disponível, sob consulta ou indisponível.</p>
            {Object.entries(serviceGroups).map(([group, services]) => <fieldset className="profile-services" key={group}><legend>{group}</legend>{services.map(service => <label key={service}>{service}<select value={profile.services[service] || 'unavailable'} onChange={event => setProfile(current => ({ ...current, services: { ...current.services, [service]: event.target.value as ProfileDraft['services'][string] } }))}><option value="available">Disponível</option><option value="upon-request">A combinar</option><option value="unavailable">Indisponível</option></select></label>)}</fieldset>)}
            {profileSaveMessage && <p className="profile-save-message" role="status">{profileSaveMessage}</p>}
            <div className="profile-builder-actions"><button className="profile-save-draft" type="submit" formNoValidate disabled={working || profileStatus === 'Aguardando pagamento'}>{accountId.startsWith('offline:') ? 'Salvar rascunho neste aparelho' : 'Salvar rascunho'}</button>{!accountId.startsWith('offline:') && <button className="announce" type="button" disabled={working || profileStatus === 'Aguardando pagamento'} onClick={() => void saveProfile(true)}>{working ? 'Salvando…' : 'Enviar perfil para revisão'}</button>}</div>
            <small>{accountId.startsWith('offline:') ? 'Este rascunho fica protegido neste aparelho e ainda não pode ser publicado.' : 'Seus dados e fotos são salvos no servidor e usados para revisar e publicar seu anúncio.'}</small>
          </form>
        </>}
      </div> : <div className="login-panel">
        <BrandSignature className="portal-signature"/><div className="eyebrow">�?REA DO ANUNCIANTE</div><h1>{recoveringPassword ? <>Recupere sua <em>senha.</em></> : <>Acesse seu <em>perfil.</em></>}</h1>
        {record?.email && <p>Cadastro aprovado para {record.email}.</p>}
        {recoveringPassword ? <>
          <h2 className="recovery-title">Recuperar senha</h2>
          {!recoveryAccountId ? <form className="ad-form" onSubmit={findRecoveryAccount}><p>Informe o e-mail cadastrado. Enviaremos um código de uso único se houver uma conta ativa.</p><label>E-mail<input type="email" autoComplete="email" required value={loginEmail} onChange={event => setLoginEmail(event.target.value)} placeholder="voce@exemplo.com"/></label>{recoveryError && <p className="portal-alert" role="alert">{recoveryError}</p>}<button className="announce" disabled={working}>{working ? 'Verificando…' : 'Continuar'}</button></form> : <form className="ad-form" onSubmit={saveRecoveryPassword}><p>Se houver uma conta ativa com esse e-mail, enviaremos um código de seis dígitos. Confira sua caixa de entrada.</p><label>Código enviado por e-mail<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={recoveryCode} onChange={event => setRecoveryCode(event.target.value.replace(/\D/g, '').slice(0, 6))}/></label><label>Nova senha<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="Mínimo de 8 caracteres"/></label><label>Confirme a nova senha<input type="password" autoComplete="new-password" minLength={8} required value={passwordConfirmation} onChange={event => setPasswordConfirmation(event.target.value)} placeholder="Digite a senha novamente"/></label>{recoveryError && <p className="portal-alert" role="status">{recoveryError}</p>}<button className="announce" disabled={working}>{working ? 'Salvando…' : 'Salvar nova senha'}</button></form>}
          <button type="button" className="recovery-back" onClick={() => { setRecoveringPassword(false); setRecoveryAccountId(''); setRecoveryCode(''); setRecoveryError(''); setNewPassword(''); setPasswordConfirmation('') }}>Voltar ao login</button>
        </> : <><form className="ad-form" onSubmit={login}><label>E-mail<input type="email" autoComplete="username" required value={loginEmail} onChange={event => setLoginEmail(event.target.value)} placeholder="voce@exemplo.com"/></label><label>Senha<input type="password" autoComplete="current-password" required value={loginPassword} onChange={event => setLoginPassword(event.target.value)} placeholder="Sua senha"/></label>{loginError && <p className="portal-alert" role="status">{loginError}</p>}<button className="announce" disabled={working}>{working ? 'Entrando…' : 'Entrar'} <span>↗</span></button><button type="button" className="recovery-link" onClick={() => { setRecoveringPassword(true); setRecoveryAccountId(''); setRecoveryCode(''); setRecoveryError(''); setLoginError('') }}>Esqueci minha senha</button><small>O acesso é liberado depois da revisão manual do cadastro.</small></form><section className="offline-local-account" aria-label="Conta local para uso offline"><div className="form-eyebrow">ACESSO NESTE APARELHO</div><p>Crie uma conta local para preencher e salvar um rascunho sem conexão. A conta não publica o anúncio e não é enviada ao servidor.</p>{offlineRegistrationOpen ? <form className="ad-form" onSubmit={createOfflineAccount}><label>Seu nome<input autoComplete="name" required minLength={2} value={offlineName} onChange={event => setOfflineName(event.target.value)}/></label><label>E-mail para identificar a conta local<input type="email" autoComplete="username" required value={loginEmail} onChange={event => setLoginEmail(event.target.value)} placeholder="voce@exemplo.com"/></label><label>Senha local<input type="password" autoComplete="new-password" minLength={8} required value={offlinePassword} onChange={event => setOfflinePassword(event.target.value)} placeholder="Mínimo de 8 caracteres"/></label><label>Confirme a senha local<input type="password" autoComplete="new-password" minLength={8} required value={offlinePasswordConfirmation} onChange={event => setOfflinePasswordConfirmation(event.target.value)}/></label>{offlineAccountError && <p className="portal-alert" role="alert">{offlineAccountError}</p>}<button type="submit" className="profile-save-draft" disabled={working}>{working ? 'Criando conta…' : 'Criar conta neste aparelho'}</button><button type="button" className="recovery-link" onClick={() => { setOfflineRegistrationOpen(false); setOfflineAccountError('') }}>Voltar</button></form> : <><button type="button" className="profile-save-draft" disabled={working} onClick={() => void loginOffline()}>Entrar com conta local deste aparelho</button><button type="button" className="recovery-link" onClick={() => { setOfflineRegistrationOpen(true); setOfflineAccountError('') }}>Criar conta local neste aparelho</button>{offlineAccountError && <p className="portal-alert" role="alert">{offlineAccountError}</p>}</>}</section><div className="login-divider">ou</div><div ref={googleButton} className={`google-login-button${working ? ' is-working' : ''}`} aria-label="Entrar com Google" aria-busy={working}/>{working && <small className="google-login-status" role="status">Validando sua conta e abrindo seu perfil…</small>}{googleLoginError && <p className="portal-alert google-login-error" role="alert">{googleLoginError}</p>}<small>O Google confirma o e-mail. O acesso só é liberado para cadastros aprovados e ativados.</small><a className="login-register-link" href="#anunciar">Ainda não tem cadastro? Comece seu anúncio</a>{!import.meta.env.VITE_GOOGLE_CLIENT_ID && <small>Login Google será habilitado após configurar VITE_GOOGLE_CLIENT_ID.</small>}</>}
      </div>}
    </section>
    {activationToken && <div className="modal-backdrop activation-backdrop"><section className="activation-card">
      <BrandSignature className="portal-signature"/><div className="eyebrow">VERIFICAÇÃO APROVADA</div><h1>Crie seu <em>acesso.</em></h1>
      {invitation ? <><p>Olá, {invitation.applicant}. Seu cadastro inicial foi aprovado. Crie uma senha para completar seu perfil.</p><form className="ad-form" onSubmit={activate}><label>Nova senha<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label><label>Confirme a senha<input type="password" autoComplete="new-password" minLength={8} required value={passwordConfirmation} onChange={event => setPasswordConfirmation(event.target.value)} /></label>{activationError && <p className="portal-alert" role="alert">{activationError}</p>}<button className="announce" disabled={working}>{working ? 'Criando acesso…' : 'Criar acesso e completar perfil'}</button></form><small>Este convite é de uso único e expira em 24 horas.</small></> : <><p>{activationError || 'Validando seu convite…'}</p>{activationError && <a className="announce" href="#entrar">Ir para o login</a>}</>}
    </section></div>}
  </>
}





