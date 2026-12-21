import { useEffect, useState } from 'react'
import { getAdminMetrics, adminLogin, adminLogout, adminSession, adminVisitorVerificationImageUrl, approveMockVerification, confirmAdminHighlight, confirmAdminVipPurchase, confirmMockPublicationPayment, deleteMockVerification, listAdminHighlights, listAdminVipPhotos, listAdminVipPurchases, listAdminVisitorAgeVerifications, listMockReports, listMockVerifications, listPrivacyRequests, moderateReportedProfile, reviewAdminVipPhoto, reviewAdminVisitorAgeVerification, reviewMockAdvertiserProfile, updateMockReportStatus, updateMockVerification, updatePrivacyRequest } from './mock-verifications'
import type { AdminHighlight } from './mock-verifications'
import type { AdminMetrics, AdminVerification, AdminVipPhoto, MockReport, MockVerification, PrivacyRequest, PrivacyRequestStatus, ReportStatus, VerificationStatus, VipPhotoStatus, VipPurchase, VisitorAgeVerification } from './mock-verifications'
import BrandSignature from './BrandSignature'

const whatsappLink = (phone: string | undefined, message: string) => `https://wa.me/${phone?.replace(/\D/g, '') || ''}?text=${encodeURIComponent(message)}`
const activationMessage = (applicant: string, invitationUrl: string) =>
  `Olá, ${applicant}! Tudo bem?\n\nSeu cadastro foi aprovado. Para ativar seu acesso, crie sua senha pelo link abaixo:\n${invitationUrl}\n\nEste link é pessoal, de uso único e válido por 24 horas. Depois, você poderá completar seu perfil de anunciante.\n\nSe tiver alguma dúvida, responda a esta mensagem.`
const profileReviewMessage = (request: MockVerification) => {
  const name = request.applicant
  const profile = request.profile
  if (!profile) return ''
  if (profile.status === 'Aguardando pagamento') {
    return `Olá, ${name}! Seu anúncio foi aprovado pela equipe. Para publicá-lo, conclua o pagamento via Pix de ${Number(profile.payment?.amount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} na sua área de anunciante. A equipe libera o perfil após confirmar o recebimento.`
  }
  if (profile.status === 'Aprovado') {
    return `Olá, ${name}! Temos uma boa notícia: seu anúncio foi aprovado e já está publicado.\n\nAcesse o site para ver seu perfil:\n${window.location.origin}\n\nAgradecemos por concluir seu cadastro. Se precisar de ajuda, responda a esta mensagem.`
  }
  const feedback = profile.reviewFeedback?.trim() || 'Acesse sua área de anunciante para conferir o retorno da equipe.'
  return `Olá, ${name}! A equipe concluiu a revisão do seu anúncio e solicitou alguns ajustes antes da publicação.\n\nAjustes solicitados:\n${feedback}\n\nAcesse sua área de anunciante para atualizar o perfil:\n${window.location.origin}/#perfil\n\nDepois, envie o perfil novamente para revisão. Se tiver dúvidas, responda a esta mensagem.`
}

const sharePublicationQr = (request: MockVerification, setError: (message: string) => void) => {
  const payment = request.profile?.payment
  if (!request.whatsapp || !payment?.qrCode || !payment.pixCopiaECola) {
    setError('Este pagamento ou o WhatsApp da anunciante não está disponível.')
    return
  }
  const amount = Number(payment.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const message = `Olá, ${request.applicant}! Seu anúncio foi aprovado. Para concluir a publicação, pague o Pix de ${amount}.\n\nCódigo Pix Copia e Cola:\n${payment.pixCopiaECola}\n\nA equipe confirmará o recebimento e liberará o perfil.`
  const fileName = `pix-publicacao-${request.applicant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
  const [metadata, encoded] = payment.qrCode.split(',')
  const mimeType = metadata.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/)?.[1] || 'image/png'
  const bytes = Uint8Array.from(atob(encoded || ''), character => character.charCodeAt(0))
  const qrFile = new File([bytes], fileName, { type: mimeType })

  if (navigator.share && navigator.canShare?.({ files: [qrFile] })) {
    void navigator.share({ title: 'Pix para publicar o anúncio', text: message, files: [qrFile] }).catch(error => {
      if (error instanceof Error && error.name !== 'AbortError') setError('Não foi possível compartilhar o QR. Tente baixar a imagem e enviar pelo WhatsApp.')
    })
    return
  }

  const download = document.createElement('a')
  download.href = payment.qrCode
  download.download = fileName
  download.click()
  const fallbackMessage = `${message}\n\nO QR Code foi baixado para este dispositivo. Anexe a imagem baixada nesta conversa do WhatsApp.`
  window.open(whatsappLink(request.whatsapp, fallbackMessage), '_blank', 'noopener,noreferrer')
}

export default function AdminApp() {
  const [loading, setLoading] = useState(true)
  const [adminMetrics, setAdminMetrics] = useState<AdminMetrics>({ total: { profileViews: 0, contactClicks: 0 }, byProfile: {} })
  const [activeAdminSection, setActiveAdminSection] = useState<'verifications' | 'visitors' | 'vip' | 'reports' | 'privacy'>('verifications')
  const [authenticated, setAuthenticated] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [requests, setRequests] = useState<AdminVerification[]>([])
  const [reports, setReports] = useState<MockReport[]>([])
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequest[]>([])
  const [vipPhotos, setVipPhotos] = useState<AdminVipPhoto[]>([])
  const [visitorAgeVerifications, setVisitorAgeVerifications] = useState<VisitorAgeVerification[]>([])
  const [vipPurchases, setVipPurchases] = useState<VipPurchase[]>([])
  const [pendingHighlights, setPendingHighlights] = useState<AdminHighlight[]>([])
  const [copiedInvite, setCopiedInvite] = useState('')
  const [copiedPix, setCopiedPix] = useState('')
  const [identityChecks, setIdentityChecks] = useState<Record<string, boolean[]>>({})
  const [profilePhotoMatches, setProfilePhotoMatches] = useState<Record<string, boolean>>({})
  const [profileReviewNotes, setProfileReviewNotes] = useState<Record<string, string>>({})

  const loadRequests = async () => setRequests(await listMockVerifications())
  const loadAdminMetrics = async () => setAdminMetrics(await getAdminMetrics())
  const loadReports = async () => setReports(await listMockReports())
  const loadPrivacyRequests = async () => setPrivacyRequests(await listPrivacyRequests())
  const loadVipPhotos = async () => setVipPhotos(await listAdminVipPhotos())
  const loadVisitorAgeVerifications = async () => setVisitorAgeVerifications(await listAdminVisitorAgeVerifications())
  const loadVipPurchases = async () => setVipPurchases(await listAdminVipPurchases())
  const loadHighlights = async () => setPendingHighlights(await listAdminHighlights())

  useEffect(() => {
    let active = true
    adminSession().then(session => {
      if (!active) return
      setAuthenticated(session.authenticated)
      setEmail(session.email || '')
      if (!session.authenticated) return
      return Promise.all([loadRequests(), loadAdminMetrics(), loadReports(), loadPrivacyRequests(), loadVipPhotos(), loadVisitorAgeVerifications(), loadVipPurchases(), loadHighlights()])
    }).catch(err => { if (active) setError(err.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!authenticated) return
    const refresh = window.setInterval(() => Promise.all([loadRequests(), loadAdminMetrics(), loadReports(), loadPrivacyRequests(), loadVipPhotos(), loadVisitorAgeVerifications(), loadVipPurchases(), loadHighlights()]).catch(err => setError(err.message)), 5000)
    return () => window.clearInterval(refresh)
  }, [authenticated])

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const session = await adminLogin(email, password)
      setAuthenticated(true)
      setEmail(session.email)
      setPassword('')
    try { await Promise.all([loadRequests(), loadAdminMetrics(), loadReports(), loadPrivacyRequests(), loadVipPhotos(), loadVisitorAgeVerifications(), loadVipPurchases(), loadHighlights()]) } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível ler as filas do servidor.') }
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível entrar no painel.') }
    setBusy(false)
  }

  const logout = () => {
    void adminLogout().catch(() => undefined)
    setAuthenticated(false)
    setRequests([])
    setReports([])
    setPrivacyRequests([])
    setAdminMetrics({ total: { profileViews: 0, contactClicks: 0 }, byProfile: {} })
  }

  const changeStatus = async (id: string, status: Extract<VerificationStatus, 'Aprovada' | 'Reprovada'>) => {
    try {
      if (status === 'Aprovada') await approveMockVerification(id)
      else await updateMockVerification(id, status)
      await loadRequests()
    }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao atualizar a solicitação.') }
  }

  const removeRequest = async (id: string) => {
    const request = requests.find(item => item.id === id)
    const subject = request?.activatedAt || request?.profile ? 'este anunciante, o anúncio e todos os dados vinculados' : 'esta solicitação e as imagens de identidade'
    if (!window.confirm(`Confirma a exclusão de ${subject}? Esta ação não pode ser desfeita.`)) return
    try { await deleteMockVerification(id); await loadRequests() }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao excluir a solicitação.') }
  }

  const reviewProfile = async (id: string, status: 'Aprovado' | 'Ajustes solicitados') => {
    const request = requests.find(item => item.id === id)
    if (status === 'Aprovado' && (!profilePhotoMatches[id] || !request?.profile?.photos.length)) return
    if (status === 'Ajustes solicitados' && !profileReviewNotes[id]?.trim()) { setError('Escreva o que precisa ser corrigido antes de solicitar ajustes.'); return }
    try { await reviewMockAdvertiserProfile(id, status, profileReviewNotes[id] || ''); await loadRequests() }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao revisar o perfil.') }
  }

  const reviewVipPhoto = async (photo: AdminVipPhoto, status: Extract<VipPhotoStatus, 'Aprovada' | 'Reprovada'>) => {
    const feedback = status === 'Reprovada' ? window.prompt('Informe o motivo para a anunciante:', photo.reviewFeedback || '') : ''
    if (status === 'Reprovada' && feedback === null) return
    try { await reviewAdminVipPhoto(photo.id, status, feedback || ''); await loadVipPhotos() }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao revisar a foto VIP.') }
  }

  const reviewVisitorAge = async (verification: VisitorAgeVerification, status: Extract<VerificationStatus, 'Aprovada' | 'Reprovada'>) => {
    if (status === 'Aprovada' && !window.confirm(`Confirma que conferiu o documento original, a data de nascimento e a correspondência com a selfie? A aprovação libera acesso ao conteúdo adulto para ${verification.email}.`)) return
    try { await reviewAdminVisitorAgeVerification(verification.id, status); await loadVisitorAgeVerifications() }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao revisar a idade do visitante.') }
  }

  const confirmVipPayment = async (purchase: VipPurchase) => {
    if (!window.confirm(`Confirma o crédito de ${Number(purchase.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} na conta recebedora? Confira o extrato antes de liberar as fotos.`)) return
    try { await confirmAdminVipPurchase(purchase.id); await loadVipPurchases() }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao confirmar a compra VIP.') }
  }

  const confirmPublicationPayment = async (request: MockVerification) => {
    if (!window.confirm(`Confirma que o Pix de ${Number(request.profile?.payment?.amount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} foi recebido na conta? Confira o crédito no banco antes de liberar o anúncio.`)) return
    try {
      const profile = await confirmMockPublicationPayment(request.id)
      setRequests(current => current.map(item => item.id === request.id ? { ...item, profile } : item))
      await loadRequests()
    }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao confirmar o pagamento.') }
  }

  const updateReport = async (id: string, status: ReportStatus) => {
    try { await updateMockReportStatus(id, status); await loadReports() }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao atualizar a denúncia.') }
  }
  const updatePrivacyCase = async (item: PrivacyRequest, status: PrivacyRequestStatus) => {
    const responseSummary = window.prompt('Registre o próximo passo ou o resumo da resposta que será enviada por e-mail:', item.responseSummary || '')
    if (responseSummary === null) return
    const identityConfirmed = ['Atendida', 'Não atendida'].includes(status)
      ? window.confirm('Você confirmou a identidade da pessoa por um canal controlado e revisou se a lei permite atender este pedido?')
      : false
    if (['Atendida', 'Não atendida'].includes(status) && !identityConfirmed) return
    try {
      await updatePrivacyRequest(item.id, { status, responseSummary, identityConfirmed })
      await loadPrivacyRequests()
    } catch (err) { setError(err instanceof Error ? err.message : 'Falha ao atualizar o pedido de privacidade.') }
  }
  const findVerificationByEmail = (address: string) => requests.find(request => request.email.trim().toLowerCase() === address.trim().toLowerCase())
  const moderateReport = async (report: MockReport, action: 'hide' | 'restore') => {
    const message = action === 'hide' ? 'Ocultar preventivamente o perfil da vitrine pública enquanto a denúncia é analisada?' : 'Restaurar a visibilidade anterior deste perfil?'
    if (!window.confirm(message)) return
    try { await moderateReportedProfile(report.id, action); await Promise.all([loadReports(), loadRequests()]) }
    catch (err) { setError(err instanceof Error ? err.message : 'Falha ao alterar a visibilidade do anúncio.') }
  }

  if (loading) return <main className="admin-shell"><div className="admin-loading-state">Abrindo painel de demonstração…</div></main>

  if (!authenticated) return <main className="admin-shell admin-login-shell">
    <section className="admin-login-card">
      <a className="admin-brand" href="/" aria-label="Ir ao site"><BrandSignature className="admin-signature"/></a>
      <div className="admin-kicker">PAINEL ADMINISTRATIVO</div>
      <h1>Acesse sua<br/><em>área administrativa.</em></h1>
      <p>Entre para revisar solicitações de identidade, anúncios e denúncias recebidas pelo servidor.</p>
      <form onSubmit={login} className="admin-login-form">
        <label>E-mail<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@exemplo.com"/></label>
        <label>Senha<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Senha configurada no servidor"/></label>
        {error && <div className="admin-alert" role="alert">{error}</div>}
        <button disabled={busy}>{busy ? 'Abrindo…' : 'Entrar no painel'} <span>↗</span></button>
      </form>
      <small className="admin-login-foot">A sessão administrativa usa cookie HttpOnly e expira em sete dias.</small>
    </section>
  </main>

  const pendingCount = requests.filter(request => request.status === 'Em análise').length
  const visitorPendingCount = visitorAgeVerifications.filter(item => item.status === 'Em análise').length
  const reportOpenCount = reports.filter(report => report.status !== 'Resolvida').length
  const privacyOpenCount = privacyRequests.filter(item => !['Atendida', 'Não atendida'].includes(item.status)).length
  const adminSections = [
    { id: 'verifications', label: 'Cadastros', count: pendingCount, icon: '01' },
    { id: 'visitors', label: 'Idade de visitantes', count: visitorPendingCount, icon: '02' },
    { id: 'vip', label: 'Conteúdo VIP', count: vipPhotos.length + vipPurchases.length, icon: '03' },
    { id: 'reports', label: 'Denúncias', count: reportOpenCount, icon: '04' },
    { id: 'privacy', label: 'Privacidade', count: privacyOpenCount, icon: '05' },
  ] as const
  return <main className="admin-shell admin-dashboard">
    <header className="admin-topbar">
      <a className="admin-brand" href="/" aria-label="Ir ao site"><BrandSignature className="admin-signature"/></a>
      <div className="admin-top-actions"><span>{email || 'Equipe administrativa'}</span><button onClick={logout}>Sair</button></div>
    </header>
    <section className="admin-content admin-layout">
      <aside className="admin-sidebar" aria-label="Navegação administrativa"><div className="admin-sidebar-heading"><span>MENU</span><strong>Central de gestão</strong></div>
        <nav className="admin-sidebar-nav" aria-label="Seções do painel">{adminSections.map(item => <button type="button" key={item.id} className={activeAdminSection === item.id ? 'is-active' : ''} aria-current={activeAdminSection === item.id ? 'page' : undefined} onClick={() => setActiveAdminSection(item.id)}><span className="admin-nav-icon" aria-hidden="true">{item.icon}</span><span className="admin-nav-label">{item.label}</span>{item.count > 0 && <span className="admin-nav-count">{item.count}</span>}</button>)}</nav>
        <div className="admin-sidebar-foot"><span className="admin-status-dot"/> Painel conectado</div>
      </aside><div className="admin-main-content"><div className="admin-page-heading">
        <div><div className="admin-kicker">CENTRAL DE SEGURANÇA</div><h1>{adminSections.find(item => item.id === activeAdminSection)?.label}</h1><p>{activeAdminSection === 'verifications' ? 'Revise cadastros e anúncios enviados para aprovação.' : activeAdminSection === 'visitors' ? 'Confira manualmente as solicitações de verificação de maioridade.' : activeAdminSection === 'vip' ? 'Revise fotos privadas e confirme pagamentos antes de liberar o acesso.' : activeAdminSection === 'reports' ? 'Analise denúncias e gerencie a visibilidade dos anúncios.' : 'Acompanhe e responda aos pedidos de privacidade.'}</p></div>
        <button className="admin-refresh" onClick={() => Promise.all([loadRequests(), loadAdminMetrics(), loadReports(), loadPrivacyRequests(), loadVipPhotos(), loadVisitorAgeVerifications(), loadVipPurchases()]).catch(err => setError(err.message))}>Atualizar filas</button>
      </div>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      {activeAdminSection === 'visitors' && <>
      <section className="admin-reports"><div className="admin-section-heading"><div><div className="admin-kicker">VERIFICAÇ�O MANUAL DE VISITANTES</div><h2>Revisar maioridade para conteúdo VIP</h2><p>Confira documento e selfie antes de aprovar. Após a decisão, as imagens são apagadas; a aprovação libera a navegação e a compra de conteúdo adulto.</p></div><span>{visitorAgeVerifications.filter(item => item.status === 'Em análise').length} pendentes</span></div>{visitorAgeVerifications.filter(item => item.status === 'Em análise').length === 0 ? <p className="reports-empty">Nenhuma verificação de visitante aguardando revisão.</p> : <div className="admin-vip-photo-grid">{visitorAgeVerifications.filter(item => item.status === 'Em análise').map(item => <article key={item.id}><strong>{item.name}</strong><small>{item.email} · Recebida em {new Date(item.createdAt).toLocaleString('pt-BR')}</small><div className="request-images"><figure><figcaption>Documento</figcaption>{item.hasDocumentImage && <img src={adminVisitorVerificationImageUrl(item.id, 'document')} alt={`Documento de ${item.name}`}/>}</figure><figure><figcaption>Selfie</figcaption>{item.hasSelfieImage && <img src={adminVisitorVerificationImageUrl(item.id, 'selfie')} alt={`Selfie de ${item.name}`}/>}</figure></div><div><button type="button" className="approve-button" onClick={() => void reviewVisitorAge(item, 'Aprovada')}>Aprovar maioridade</button><button type="button" className="retry-button" onClick={() => void reviewVisitorAge(item, 'Reprovada')}>Reprovar</button></div></article>)}</div>}</section>
      </>}
      {activeAdminSection === 'vip' && <>
      <section className="admin-reports"><div className="admin-section-heading"><div><div className="admin-kicker">PIX DE CONTEÚDO VIP</div><h2>Confirmar compras</h2><p>Confira o crédito no extrato da conta antes de liberar as fotos.</p></div><span>{vipPurchases.length} pendentes</span></div>{vipPurchases.length ? <div className="report-list">{vipPurchases.map(purchase => <article className="report-card" key={purchase.id}><div><strong>{purchase.displayName} · {Number(purchase.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong><p>{purchase.buyerEmail} · TXID {purchase.txid}</p><small>Pedido recebido em {purchase.createdAt ? new Date(purchase.createdAt).toLocaleString('pt-BR') : '—'}</small></div><button type="button" className="approve-button" onClick={() => void confirmVipPayment(purchase)}>Confirmar Pix recebido</button></article>)}</div> : <p className="reports-empty">Nenhum Pix VIP pendente.</p>}</section>
      </>}
      {activeAdminSection === 'vip' && <>
      <section className="admin-vip-photo-review"><div className="admin-section-heading"><div><div className="admin-kicker">CONTEUDO PRIVADO</div><h2>Revisao de fotos VIP</h2><p>As fotos ficam criptografadas e fora da vitrine publica. So aparecem no pacote depois da aprovacao das imagens e da confirmacao do pagamento.</p></div><span>{vipPhotos.length} pendentes</span></div>{vipPhotos.length ? <div className="admin-vip-photo-grid">{vipPhotos.map(photo => <article key={photo.id}><img src={'/api/admin/vip-photos/' + encodeURIComponent(photo.id) + '/image'} alt={'Foto VIP enviada por ' + photo.applicant}/><strong>{photo.displayName || photo.applicant}</strong><small>{photo.applicant} - Enviada em {new Date(photo.createdAt).toLocaleString('pt-BR')}</small><details className="photo-rights-evidence"><summary>Declaração de autorização</summary><small>{photo.rightsDeclaration || 'Sem declaração salva nesta foto'}</small><small>Política {photo.rightsPolicyVersion || 'legada'} · SHA-256 {photo.imageSha256?.slice(0, 16) || 'não registrado'} · Confirmada em {photo.rightsAcceptedAt ? new Date(photo.rightsAcceptedAt).toLocaleString('pt-BR') : 'sem registro'}</small></details><div><button type="button" className="approve-button" onClick={() => void reviewVipPhoto(photo, 'Aprovada')}>Aprovar foto</button><button type="button" className="retry-button" onClick={() => void reviewVipPhoto(photo, 'Reprovada')}>Reprovar foto</button></div></article>)}</div> : <p className="reports-empty">Nenhuma foto VIP aguardando revisão.</p>}</section>
      </>}
      {activeAdminSection === 'verifications' && <>
      <div className="admin-stats"><div><strong>{pendingCount}</strong><span>Aguardando revisão</span></div><div><strong>{requests.length}</strong><span>Solicitações recebidas</span></div></div>
      <section className="admin-reports"><div className="admin-section-heading"><div><div className="admin-kicker">DESTAQUES PATROCINADOS</div><h2>Confirmar pagamentos de destaque</h2><p>Confira o crédito no extrato Pix antes de colocar o anúncio patrocinado em evidência.</p></div><span>{pendingHighlights.length} pendentes</span></div>{pendingHighlights.length === 0 ? <p className="reports-empty">Nenhum destaque aguardando confirmação.</p> : <div className="report-list">{pendingHighlights.map(item => <article className="report-card" key={item.id}><div><strong>{item.name} · {Number(item.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong><p>{item.city} · TXID {item.txid}</p><small>Solicitado em {new Date(item.requestedAt).toLocaleString('pt-BR')}</small></div><button type="button" className="approve-button" onClick={() => void confirmAdminHighlight(item.id).then(loadHighlights).catch(err => setError(err.message))}>Confirmar Pix recebido</button></article>)}</div>}</section>
      <section className="admin-performance-summary" aria-label="Desempenho total dos anúncios"><div><strong>{adminMetrics.total.profileViews.toLocaleString('pt-BR')}</strong><span>Visitas aos perfis</span></div><div><strong>{adminMetrics.total.contactClicks.toLocaleString('pt-BR')}</strong><span>Cliques para ver contato</span></div><small>Contagem do sistema; pode incluir visitas repetidas e não identifica pessoas únicas.</small></section>
      </>}
      {activeAdminSection === 'reports' && <>
      <section className="admin-reports"><div className="admin-section-heading"><div><div className="admin-kicker">RESPOSTA A DENÚNCIAS</div><h2>Ocorrências recebidas</h2><p>Denuncias entram nesta fila. A equipe pode ocultar preventivamente o anuncio durante a apuracao e deve registrar a decisao final.</p></div><span>{reports.filter(report => report.status !== 'Resolvida').length} abertas</span></div>{reports.length === 0 ? <p className="reports-empty">Nenhuma denúncia registrada neste navegador.</p> : <div className="report-list">{reports.map(report => <article className="report-card" key={report.id}><div><strong>{report.reason}</strong><p>Protocolo {report.id} · Perfil: {report.profileName} · {report.city}</p><p>{report.details || 'Sem detalhes adicionais.'}</p><small>Recebida em {new Date(report.createdAt).toLocaleString('pt-BR')}</small></div><label>Status<select value={report.status} onChange={event => void updateReport(report.id, event.target.value as ReportStatus)}><option>Recebida</option><option>Em análise</option><option>Resolvida</option></select></label></article>)}</div>}</section>
      </>}
      {activeAdminSection === 'privacy' && <>
      <section className="admin-reports privacy-request-queue"><div className="admin-section-heading"><div><div className="admin-kicker">DIREITOS DE PRIVACIDADE</div><h2>Pedidos das pessoas titulares</h2><p>Confirme a identidade por canal controlado antes de revelar ou eliminar dados. Não peça documentos por e-mail.</p></div><span>{privacyRequests.filter(item => !['Atendida', 'Não atendida'].includes(item.status)).length} abertos</span></div>{privacyRequests.length === 0 ? <p className="reports-empty">Nenhum pedido recebido.</p> : <div className="report-list">{privacyRequests.map(item => { const related = findVerificationByEmail(item.email); return <article className="report-card" key={item.id}><div><strong>{item.requestType} · {item.status}</strong><p>Protocolo {item.id} · {item.email} · Recebido em {new Date(item.createdAt).toLocaleString('pt-BR')}</p><p>{item.details}</p>{related ? <a href={`#verification-${related.id}`}>Abrir cadastro relacionado: {related.applicant}</a> : <small>Nenhum cadastro com este e-mail na fila de identidade.</small>}{item.identityConfirmedAt && <small>Identidade confirmada por {item.identityConfirmedBy} em {new Date(item.identityConfirmedAt).toLocaleString('pt-BR')}</small>}{item.responseSummary && <small>Próximo passo/resposta: {item.responseSummary}</small>}<a href={`mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(`Pedido de privacidade ${item.id}`)}`}>Responder por e-mail</a></div><label>Status<select value={item.status} onChange={event => void updatePrivacyCase(item, event.target.value as PrivacyRequestStatus)}><option>Recebida</option><option>Em análise</option><option>Aguardando confirmação</option><option>Atendida</option><option>Não atendida</option></select></label></article>})}</div>}</section>
      </>}
      {activeAdminSection === 'reports' && <>
      <section className="admin-reports moderation-queue"><div className="admin-section-heading"><div><div className="admin-kicker">AÇ�O PREVENTIVA</div><h2>Ocultar ou restaurar anúncios denunciados</h2><p>Ocultar tira o perfil imediatamente da vitrine pública. A restauração é manual e não emite cobrança.</p></div></div>{reports.length === 0 ? <p className="reports-empty">As ações aparecerão após a primeira denúncia.</p> : <div className="report-list">{reports.map(report => <article className="report-card" key={`${report.id}-moderation`}><div><strong>{report.profileName} · {report.city}</strong><p>Denúncia {report.id} · {report.reason} · Visibilidade: {report.profileStatus || 'não informada'}</p>{report.moderationSuspendedAt && <small>Ocultado em {new Date(report.moderationSuspendedAt).toLocaleString('pt-BR')}{report.moderationSuspendedBy ? ` por ${report.moderationSuspendedBy}` : ''}</small>}</div>{report.profileStatus === 'Ocultado por moderação' ? <button type="button" className="retry-button" onClick={() => void moderateReport(report, 'restore')}>Restaurar perfil</button> : report.profileStatus !== 'Anúncio removido' && <button type="button" className="delete-button" onClick={() => void moderateReport(report, 'hide')}>Ocultar preventivamente</button>}</article>)}</div>}</section>
      </>}
      {activeAdminSection === 'verifications' && <>
      {requests.length === 0 ? <div className="admin-empty-state"><span>✓</span><h2>Fila vazia</h2><p>Novas solicitações de identidade enviadas ao servidor aparecerão aqui.</p></div> : <div className="admin-request-list">
        
        {requests.map(request => <details className="admin-request-card" id={`verification-${request.id}`} key={request.id} open={request.status === 'Em análise' && requests.find(item => item.status === 'Em análise')?.id === request.id}>
          <summary className="request-heading"><div><div className="admin-kicker">SOLICITAÇ�O {request.id}</div><h2>{request.applicant}</h2><p>{request.email} · {request.city} · WhatsApp: {request.whatsapp || 'não informado'} · Recebida em {new Date(request.createdAt).toLocaleString('pt-BR')}</p></div><span className={`request-status ${request.status === 'Em análise' ? 'is-pending' : request.status === 'Aprovada' ? 'is-approved' : 'is-rejected'}`}>{request.status}</span><span className="request-disclosure" aria-hidden="true">⌄</span></summary>
          <div className="request-images"><figure><figcaption>DOCUMENTO OFICIAL · ACESSO RESTRITO À REVIS?O</figcaption>{request.hasDocumentImage ? <img loading="lazy" src={'/api/admin/verifications/' + encodeURIComponent(request.id) + '/images/document'} alt={`Documento oficial de ${request.applicant}`}/> : <p className="identity-image-missing">Imagem indisponivel. Nao aprove sem revisao.</p>}</figure><figure><figcaption>SELFIE COM O DOCUMENTO · CAPTURADA PELA C?MERA</figcaption>{request.hasSelfieImage ? <img loading="lazy" src={'/api/admin/verifications/' + encodeURIComponent(request.id) + '/images/selfie'} alt={`Selfie de verificação de ${request.applicant}`}/> : <p className="identity-image-missing">Imagem indisponivel. Nao aprove sem revisao.</p>}</figure></div>
          {request.status === 'Em análise' && <><div className="request-review"><strong>Checklist de cadastro</strong>{['Documento legível e aparentemente íntegro', 'Rosto da selfie corresponde à foto do documento', 'Data de nascimento no documento indica 18 anos ou mais', 'A pessoa na selfie parece estar presente, sem sinais evidentes de reprodução'].map((label, index) => <label key={label}><input type="checkbox" checked={identityChecks[request.id]?.[index] || false} onChange={event => setIdentityChecks(current => ({ ...current, [request.id]: [0, 1, 2, 3].map(item => item === index ? event.target.checked : current[request.id]?.[item] || false) }))}/> {label}</label>)}</div><p className="review-caveat">A equipe precisa revisar cada item. Este fluxo demonstrativo não detecta fraude automaticamente e não deve ser anunciado como biometria ou garantia jurídica.</p></>}
          <footer className="request-actions">{request.status === 'Em análise' && <><button className="approve-button" disabled={!identityChecks[request.id]?.every(Boolean) || !request.hasDocumentImage || !request.hasSelfieImage} onClick={() => changeStatus(request.id, 'Aprovada')}>Aprovar cadastro</button><button className="retry-button" onClick={() => changeStatus(request.id, 'Reprovada')}>Solicitar novo envio</button></>}<button className="delete-button" onClick={() => removeRequest(request.id)}>{request.activatedAt || request.profile ? 'Excluir anunciante e anúncio' : 'Excluir solicitação e imagens'}</button></footer>
                    {request.profile && <section className="admin-profile-review">
            <header className="admin-profile-review-heading"><div><div className="admin-kicker">ANÚNCIO · {request.profile.status.toUpperCase()}</div><h3>{request.profile.displayName}, {request.profile.age || 'idade não informada'}</h3></div><span className={`profile-review-badge ${request.profile.status === 'Aprovado' ? 'is-approved' : request.profile.status === 'Aguardando pagamento' ? 'is-payment' : request.profile.status === 'Ajustes solicitados' ? 'is-changes' : 'is-review'}`}>{request.profile.status}</span></header>
            <div className="admin-profile-metrics" aria-label="Desempenho deste perfil"><div><strong>{(adminMetrics.byProfile[request.id]?.profileViews || 0).toLocaleString('pt-BR')}</strong><span>Visitas ao perfil</span></div><div><strong>{(adminMetrics.byProfile[request.id]?.contactClicks || 0).toLocaleString('pt-BR')}</strong><span>Cliques para ver contato</span></div></div><div className="admin-profile-intro"><p>{request.profile.city} · {request.profile.neighborhood || 'bairro não informado'} · {request.profile.contact || 'Sem contato informado'}</p><p>{request.profile.description}</p></div>
            <div className="profile-identity-comparison"><figure><figcaption>SELFIE DA SOLICITAÇ�O</figcaption>{request.hasSelfieImage ? <img loading="lazy" src={'/api/admin/verifications/' + encodeURIComponent(request.id) + '/images/selfie'} alt={`Selfie enviada por ${request.applicant}`}/> : <p className="identity-image-missing">Imagem indisponivel. Nao aprove sem revisao.</p>}</figure><div><strong>FOTOS DO ANÚNCIO</strong>{request.profile.photos.length ? <div className="admin-profile-photos">{request.profile.photos.map((photo, index) => <img key={`${index}-${photo.slice(0, 30)}`} src={photo} alt={`Foto ${index + 1} do anúncio de ${request.profile?.displayName}`}/>)}</div> : <p>O anúncio ainda não tem fotos para comparar.</p>}</div></div>
            {request.profile.videoUrl && <p className="profile-video-link">Vídeo: <a href={request.profile.videoUrl} target="_blank" rel="noreferrer">Assistir ao vídeo</a></p>}
            <details className="photo-rights-evidence"><summary>Declarações de autorização das fotos ({request.profile.photoRightsAcceptances?.length || 0})</summary>{request.profile.photoRightsAcceptances?.length ? request.profile.photoRightsAcceptances.map((acceptance, index) => <small key={`${acceptance.acceptedAt}-${index}`}>Versão {acceptance.policyVersion} · {new Date(acceptance.acceptedAt).toLocaleString('pt-BR')} · {acceptance.imageSha256.length} arquivos registrados</small>) : <small>Não há declaração registrada para estas fotos. Solicite a confirmação à anunciante antes de aprovar.</small>}</details>
            {request.profile.status.startsWith('Em revis') && <>
              <label className="review-note-field">Retorno para a anunciante<textarea rows={3} value={profileReviewNotes[request.id] || ''} onChange={event => setProfileReviewNotes(current => ({ ...current, [request.id]: event.target.value }))} placeholder="Explique o que precisa ser ajustado."/></label>
              <div className="request-review profile-match-review"><strong>Revisão manual das fotos</strong><label><input type="checkbox" checked={profilePhotoMatches[request.id] || false} onChange={event => setProfilePhotoMatches(current => ({ ...current, [request.id]: event.target.checked }))}/> Comparei a selfie capturada pela c�mera com as fotos do anúncio e confirmei que parecem retratar a mesma pessoa.</label><small>Marque a confirmação para habilitar a aprovação. Em caso de dúvida, solicite ajustes.</small></div>
              <div className="request-actions"><button className="approve-button" disabled={!profilePhotoMatches[request.id] || !request.profile.photos.length || !request.hasSelfieImage} onClick={() => reviewProfile(request.id, 'Aprovado')}>Aprovar anúncio e gerar Pix</button><button className="retry-button" disabled={!profileReviewNotes[request.id]?.trim()} onClick={() => reviewProfile(request.id, 'Ajustes solicitados')}>Solicitar ajustes com retorno</button></div>
              <small className="review-caveat">A aprovação gera a cobrança Pix. O anúncio só será publicado depois que a equipe confirmar o recebimento do pagamento.</small>
            </>}
            <div className="admin-profile-data-grid">
              <section className="profile-info-group"><h4>Atendimento e valores</h4><dl>
                <div><dt>Locais</dt><dd>{(request.profile.serviceLocations || []).join(' · ') || 'Não informado'}</dd></div>
                <div><dt>Uma hora</dt><dd>R$ {request.profile.pricePerHour}</dd></div>
                <div><dt>Duas horas</dt><dd>{request.profile.pricePerTwoHours ? `R$ ${request.profile.pricePerTwoHours}` : 'Não informado'}</dd></div>
                <div><dt>Pernoite</dt><dd>R$ {request.profile.pricePerNight}</dd></div>
                <div><dt>No local da anunciante</dt><dd>{request.profile.priceAtAdvertiserLocation ? `R$ ${request.profile.priceAtAdvertiserLocation}` : 'Não informado'}</dd></div>
                <div><dt>A domicílio</dt><dd>{request.profile.priceAtClientLocation ? `R$ ${request.profile.priceAtClientLocation}` : 'Não informado'}</dd></div>
                <div><dt>Pagamento</dt><dd>{(request.profile.paymentMethods || []).join(' · ') || 'Não informado'}</dd></div>
              </dl></section>
              <section className="profile-info-group"><h4>Características</h4><dl>
                <div><dt>Altura</dt><dd>{request.profile.heightCm ? `${request.profile.heightCm} cm` : 'Não informada'}</dd></div>
                <div><dt>Peso</dt><dd>{request.profile.weightKg ? `${request.profile.weightKg} kg` : 'Não informado'}</dd></div>
                <div><dt>Gênero</dt><dd>{request.profile.gender || 'Não informado'}</dd></div>
                <div><dt>Etnia</dt><dd>{request.profile.ethnicity || 'Não informada'}</dd></div>
                <div><dt>Calçado</dt><dd>{request.profile.shoeSize || 'Não informado'}</dd></div>
                <div><dt>Cabelo</dt><dd>{[request.profile.hairColor, request.profile.hairLength].filter(Boolean).join(', ') || 'Não informado'}</dd></div>
                <div><dt>Olhos</dt><dd>{request.profile.eyeColor || 'Não informado'}</dd></div>
                <div><dt>Orientação</dt><dd>{request.profile.orientation || 'Não informada'}</dd></div>
                <div><dt>Tatuagens e piercings</dt><dd>{[request.profile.tattoos && `Tatuagens: ${request.profile.tattoos}`, request.profile.piercings && `Piercings: ${request.profile.piercings}`].filter(Boolean).join(' · ') || 'Não informado'}</dd></div>
                <div><dt>Outras características</dt><dd>{request.profile.anatomy || 'Não informado'}</dd></div>
                <div><dt>Idiomas</dt><dd>{(request.profile.languages || []).join(', ') || 'Não informado'}</dd></div>
                <div><dt>Disponível para viagens</dt><dd>{request.profile.availableForTravel ? 'Sim' : 'Não'}</dd></div>
              </dl></section>
            </div>
            <section className="profile-info-group profile-services-group"><h4>Serviços</h4><div className="admin-service-summary">{Object.entries(request.profile.services || {}).map(([service, status]) => <span key={service}><strong>{service}</strong><small>{status === 'available' ? 'Disponível' : status === 'upon-request' ? 'A combinar' : 'Indisponível'}</small></span>)}</div></section>
          </section>}
          {request.profile?.payment?.status === 'Pendente' && <section className="activation-invite publication-payment-review"><strong>Pix pendente para liberar o perfil</strong><p>Confirme o crédito na conta antes de liberar o perfil. O botão de confirmação é administrativo e não verifica o banco automaticamente.</p><div className="publication-payment-summary"><b>{Number(request.profile.payment.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b><span>TXID {request.profile.payment.txid}</span></div><small>{request.profile.payment.baseAmount !== undefined ? `Valor base ${Number(request.profile.payment.baseAmount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}{request.profile.payment.campaignDiscountPercent ? ` ? ${request.profile.payment.campaignDiscountLabel || 'Campanha'}: ${request.profile.payment.campaignDiscountPercent}%` : ''}{request.profile.payment.specialDiscountPercent ? ` ? ${request.profile.payment.specialDiscountLabel || 'Parceria'}: ${request.profile.payment.specialDiscountPercent}%` : ''}</small><small>Em dispositivos compativeis, escolha WhatsApp no menu de compartilhamento. Caso contrario, o QR sera baixado e anexado manualmente.</small><img className="publication-payment-qr" src={request.profile.payment.qrCode || ''} alt="QR Code Pix da publicação"/><label>Pix Copia e Cola<input aria-label="Pix Copia e Cola" readOnly value={request.profile.payment.pixCopiaECola || ''}/></label><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(request.profile!.payment!.pixCopiaECola || ''); setCopiedPix(request.id) } catch { setError('Não foi possível copiar o Pix Copia e Cola.') } }}>{copiedPix === request.id ? 'Pix copiado' : 'Copiar Pix'}</button><button type="button" className="approve-button" onClick={() => void confirmPublicationPayment(request)}>Confirmar pagamento recebido</button>{request.whatsapp && <button type="button" className="approve-button" onClick={() => sharePublicationQr(request, setError)}>Enviar QR pelo WhatsApp</button>}</section>}
          {request.profile?.payment?.status === 'Cortesia' && <div className="publication-payment-paid"><strong>Publicação liberada como cortesia</strong><span>Desconto de 100%{request.profile.payment.specialDiscountLabel ? ` ? ${request.profile.payment.specialDiscountLabel}` : request.profile.payment.campaignDiscountLabel ? ` ? ${request.profile.payment.campaignDiscountLabel}` : ''}. {request.profile.payment.paidBy ? `Liberada por ${request.profile.payment.paidBy}.` : ''}</span></div>}
          {request.profile?.payment?.status === 'Pago' && <div className="publication-payment-paid"><strong>Pagamento confirmado pela equipe</strong><span>{Number(request.profile.payment.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}{request.profile.payment.paidAt ? ` · ${new Date(request.profile.payment.paidAt).toLocaleString('pt-BR')}` : ''}{request.profile.payment.paidBy ? ` · por ${request.profile.payment.paidBy}` : ''}. Perfil liberado.</span></div>}
          {request.status === 'Aprovada' && request.profile && ['Aprovado', 'Aguardando pagamento', 'Ajustes solicitados'].includes(request.profile.status) && <div className="activation-invite"><strong>Enviar retorno da revisão</strong><p>{request.profile.status === 'Aprovado' ? 'O anúncio foi aprovado e está publicado.' : request.profile.status === 'Aguardando pagamento' ? 'O anúncio foi aprovado e aguarda confirmação do Pix.' : `Foram solicitados ajustes: ${request.profile.reviewFeedback || 'acesse sua área de anunciante para ver as alterações necessárias.'}`}</p>{request.whatsapp ? <a className="approve-button" href={whatsappLink(request.whatsapp, profileReviewMessage(request))} target="_blank" rel="noreferrer">Abrir WhatsApp com retorno</a> : <small>WhatsApp não informado neste cadastro.</small>}<small>A mensagem estará pronta na conversa. Confirme o envio no WhatsApp.</small></div>}
          {request.status === 'Aprovada' && request.activatedAt && <p className="admin-storage-note">Acesso ativado. Perfil: {request.profile?.status || 'ainda não preenchido'}.</p>}
          {request.status === 'Aprovada' && !request.activatedAt && request.invitationToken && <div className="activation-invite"><strong>Link para o anunciante criar a senha</strong><p>Envie este link à pessoa. Ele é de uso único e expira em 24 horas.</p><input aria-label="Link de ativação" readOnly value={`${window.location.origin}/?convite=${request.invitationToken}`} /><button onClick={async () => { const invite = `${window.location.origin}/?convite=${request.invitationToken}`; try { await navigator.clipboard.writeText(invite); setCopiedInvite(request.id) } catch { setError('Não foi possível copiar. Selecione e copie o link acima.') } }}>{copiedInvite === request.id ? 'Link copiado' : 'Copiar link de ativação'}</button>{request.whatsapp ? <a className="approve-button" href={whatsappLink(request.whatsapp, activationMessage(request.applicant, window.location.origin + '/?convite=' + request.invitationToken))} target="_blank" rel="noreferrer">Abrir WhatsApp com convite</a> : <small>WhatsApp não informado neste cadastro.</small>}<small>A conversa do anunciante abrirá com a mensagem pronta. Confirme o envio no WhatsApp.</small></div>}
        </details>)}
      </div>}
      <p className="admin-storage-note">Dados das solicitações são persistidos no PostgreSQL. Acesso às imagens de identidade é restrito ao painel administrativo.</p>
      </>}
      </div>
    </section>
  </main>
}
