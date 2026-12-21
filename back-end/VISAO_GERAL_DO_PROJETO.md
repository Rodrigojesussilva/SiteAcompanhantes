# Fogo & PaixÃ£o â€” visÃ£o de negÃ³cio e guia tÃ©cnico

**Documento principal do projeto** Â· atualizado em 8 de dezembro de 2026

Este guia reÃºne a proposta do produto, os fluxos implementados, a arquitetura, os dados, a configuraÃ§Ã£o e a operaÃ§Ã£o local. A referÃªncia descreve o cÃ³digo existente; itens marcados como prÃ³ximos passos ainda nÃ£o fazem parte do sistema.

## 1. VisÃ£o do produto

O Fogo & PaixÃ£o Ã© uma plataforma de divulgaÃ§Ã£o de anÃºncios independentes. Visitantes pesquisam perfis e consultam suas informaÃ§Ãµes. Anunciantes enviam dados para anÃ¡lise, administram seus prÃ³prios anÃºncios e podem acompanhar indicadores bÃ¡sicos. A equipe opera a aprovaÃ§Ã£o de identidade, a revisÃ£o dos anÃºncios, as cobranÃ§as de publicaÃ§Ã£o e as denÃºncias.

A plataforma divulga anÃºncios. Ela nÃ£o agencia, emprega ou representa anunciantes, nÃ£o organiza encontros, nÃ£o encaminha contatos e nÃ£o processa pagamentos pelos serviÃ§os anunciados. O contato e os serviÃ§os sÃ£o combinados diretamente entre as pessoas envolvidas.

A revisÃ£o de identidade, idade e fotos Ã© manual. Os registros indicam as etapas conferidas pela equipe; nÃ£o representam biometria automÃ¡tica nem garantia de que um perfil ou anÃºncio seja legÃ­timo. Suspeitas de menoridade, coerÃ§Ã£o, exploraÃ§Ã£o ou uso de imagem sem autorizaÃ§Ã£o precisam ser encaminhadas conforme o procedimento de moderaÃ§Ã£o definido pela operaÃ§Ã£o.

### PapÃ©is

- **Visitante:** navega na vitrine, pesquisa e filtra perfis, abre detalhes, inicia contato e envia denÃºncias.
- **Anunciante:** envia dados de identidade, ativa o acesso por convite, mantÃ©m o anÃºncio e o submete Ã  revisÃ£o.
- **Equipe administrativa:** revisa solicitaÃ§Ãµes e anÃºncios, configura preÃ§os e descontos, confirma recebimentos Pix e acompanha denÃºncias.

## 2. Fluxos do produto

### Cadastro e identidade

1. A pessoa envia nome, e-mail, cidade, WhatsApp, imagem do documento e selfie com o documento.
2. A API valida os campos e imagens, criptografa documento e selfie e grava a solicitaÃ§Ã£o com status `Em anÃ¡lise`.
3. No painel, a equipe compara manualmente as imagens e registra a decisÃ£o. Ao aprovar, o sistema marca os campos de identidade e idade conferidos e cria um convite de uso Ãºnico vÃ¡lido por 24 horas.
4. O convite Ã© apresentado no painel para a equipe compartilhar manualmente. A anunciante cria uma senha e passa a acessar o portal.

### AnÃºncio

1. A anunciante preenche o perfil, informa idade adulta, valores, formas e locais de atendimento e envia de 3 a 8 fotos.
2. A equipe revisa o anÃºncio e as fotos. Pode aprovÃ¡-lo ou solicitar ajustes com uma mensagem.
3. Somente anÃºncios com identidade aprovada e perfil marcado como `Aprovado` aparecem na API pÃºblica.
4. O portal permite atualizar o anÃºncio, acompanhar o retorno e confirmar periodicamente que continua ativo.

### CobranÃ§a de publicaÃ§Ã£o, parceria e cortesia

Cada publicaÃ§Ã£o paga libera o anÃºncio por 30 dias apÃ³s a confirmaÃ§Ã£o manual do Pix. O preÃ§o regular padrÃ£o Ã© R$ 29,90; a campanha de lanÃ§amento aplica 33,45% de desconto, totalizando R$ 19,90. PreÃ§o, desconto e rÃ³tulo podem ser configurados pelas variÃ¡veis `AD_PUBLICATION_PRICE_BRL`, `AD_PUBLICATION_DISCOUNT_PERCENT` e `AD_PUBLICATION_DISCOUNT_LABEL`.
| `PROFILE_HIGHLIGHT_PRICE_BRL`, `PROFILE_HIGHLIGHT_DURATION_DAYS` | Preco e duracao do destaque patrocinado local (padrao R$ 9,90 por 7 dias). |

O QR Code e o cÃ³digo Pix sÃ£o criados pelo backend usando `pix-utils` e os dados do recebedor configurados no ambiente. A equipe confere o crÃ©dito fora do sistema e confirma manualmente no painel para liberar o perfil. **A API nÃ£o consulta o banco nem confirma Pix automaticamente.** NÃ£o hÃ¡ cobranÃ§a recorrente automÃ¡tica: para renovar, a anunciante precisa enviar o anÃºncio novamente para revisÃ£o e pagar uma nova publicaÃ§Ã£o.

### DenÃºncias e indicadores

Visitantes podem enviar uma denÃºncia sobre um perfil publicado. A equipe acompanha e altera o status da ocorrÃªncia no painel. A plataforma registra visualizaÃ§Ãµes e cliques de contato por anÃºncio. Esses contadores sÃ£o bÃ¡sicos: nÃ£o identificam visitantes Ãºnicos nem medem conversÃµes com atribuiÃ§Ã£o avanÃ§ada.

## 3. Arquitetura e diretÃ³rios

A raiz contÃ©m `front-end/` e `back-end/`. Os scripts Node, dependÃªncias e comandos de desenvolvimento/build ficam em `back-end/package.json`; a configuraÃ§Ã£o Vite e o cÃ³digo da interface ficam em `front-end/`. Os caminhos da tabela abaixo sÃ£o relativos Ã  raiz do workspace.

| Caminho | Responsabilidade |
| --- | --- |
| `front-end/src/App.tsx` | Vitrine, pesquisa, detalhes de perfil, contato e denÃºncia. |
| `front-end/src/AdvertiserPortal.tsx` | Cadastro/ediÃ§Ã£o do anÃºncio, conta da anunciante e pagamento pendente. |
| `front-end/src/AdminApp.tsx` | Painel de identidade, moderaÃ§Ã£o, cobranÃ§a, Pix e denÃºncias. |
| `front-end/src/mock-verifications.ts` | Tipos e cliente HTTP da interface para a API. O nome histÃ³rico â€œmockâ€ permaneceu embora o fluxo principal use o backend. |
| `front-end/vite.config.ts` | Entradas web e painel, servidor de desenvolvimento e proxy `/api` para a porta 4174. |
| `back-end/server.mjs` | Carrega variÃ¡veis, configura Sequelize, prepara o banco e inicia Express. |
| `back-end/app.mjs` | Rotas HTTP, sessÃ£o, validaÃ§Ã£o, autorizaÃ§Ã£o e fluxos de negÃ³cio. |
| `back-end/models/index.mjs` | Modelos Sequelize e associaÃ§Ãµes. |
| `back-end/migrate.mjs` | Prepara tabelas e colunas necessÃ¡rias no PostgreSQL. |
| `back-end/database/schema.sql` | Schema SQL de referÃªncia. |
| `back-end/scripts/setup-admin.mjs` | Cria/atualiza e-mail, hash da senha administrativa e chave de criptografia em `.env.local`. |
| `back-end/scripts/dev.mjs` | Inicia API e Vite durante o desenvolvimento. |
| `back-end/docker-compose.yml` | PostgreSQL local e volume persistente. |

**Tecnologias:** React, TypeScript e Vite; Node.js e Express; PostgreSQL e Sequelize. O backend tambÃ©m usa Helmet, `express-rate-limit`, bcryptjs, Nodemailer e `pix-utils`.

## 4. API

As rotas ficam em `back-end/app.mjs`; os endpoints de saÃºde sÃ£o montados a partir de `back-end/routes/health.routes.mjs`.

| Grupo | Rotas principais | Acesso |
| --- | --- | --- |
| SaÃºde | `GET /api/health` | PÃºblico |
| Vitrine e preÃ§o | `GET /api/profiles`, `GET /api/billing/config` | PÃºblico |
| SolicitaÃ§Ã£o de identidade | `POST /api/verifications` | PÃºblico, com limite de requisiÃ§Ãµes |
| SessÃ£o administrativa | `GET /api/admin/session`, `POST /api/admin/login`, `POST /api/admin/logout` | Login limitado; demais exigem sessÃ£o |
| RevisÃ£o de identidade | `GET /api/admin/verifications`, `PATCH/DELETE /api/admin/verifications/:id` | Administrador |
| Idade de visitante | `POST/GET /api/visitor/age-verification`, `/api/admin/visitor-age-verifications` e rotas de imagem/decisÃ£o | Visitante com cookie HttpOnly; decisÃ£o exige sessÃ£o administrativa |
| CobranÃ§a | `GET/PUT /api/admin/billing-settings`, `PATCH /api/admin/profiles/:id/review`, `PATCH /api/admin/profiles/:id/payment` | Administrador |
| Compra VIP | `POST /api/profiles/:id/vip-purchases`, `GET /api/vip-purchases/:id`, `GET /api/vip-purchases/:id/photos/:photoId`; `/api/admin/vip-purchases` para confirmar Pix | Idade aprovada; entrega exige cookie HttpOnly da compra paga |
| Fotos VIP | `/api/advertiser/vip-photos` para listar, enviar e remover; `/api/admin/vip-photos` para listar e revisar; endpoints `/image` para prÃ©via | Anunciante dona da foto ou administrador; compradores veem somente o conjunto pago |
| DenÃºncias | `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, `POST /api/reports` | Fila administrativa protegida; envio pÃºblico limitado |
| Conta da anunciante | `GET /api/advertiser/invitations/:token`, ativaÃ§Ã£o, login/logout, perfil e confirmaÃ§Ã£o de atividade | SessÃ£o da anunciante ou convite |
| RecuperaÃ§Ã£o de senha | `POST /api/advertiser/password-reset/request` e `/confirm` | Limitado; envio exige SMTP |
| MÃ©tricas | `GET /api/advertiser/metrics`, `POST /api/profiles/:id/metrics/:metric` | SessÃ£o da anunciante para consulta; registro pÃºblico limitado |

As rotas de sessÃ£o usam cookie `HttpOnly`. Escritas com origem de navegador passam por validaÃ§Ã£o de origem configurada.

## 5. Banco de dados e ciclo de vida dos dados

| Tabela | ConteÃºdo |
| --- | --- |
| `Verifications` | SolicitaÃ§Ã£o de identidade, imagens criptografadas, estado da revisÃ£o, convite, senha em hash e perfil do anÃºncio em JSONB. Ã‰ dessa tabela que a vitrine seleciona anÃºncios publicados. |
| `Reports` | DenÃºncias associadas a uma solicitaÃ§Ã£o/perfil. |
| `Metrics` | Contadores de visualizaÃ§Ãµes e cliques por perfil. |
| `Sessions` | Hash do token de sessÃ£o, tipo de usuÃ¡rio, e-mail/ID e expiraÃ§Ã£o. |
| `PasswordResets` | Hash do cÃ³digo de recuperaÃ§Ã£o, expiraÃ§Ã£o e uso. |
| `BillingSettings` | ConfiguraÃ§Ã£o Ãºnica da cobranÃ§a de publicaÃ§Ãµes. |
| `VipPhotos` | Arquivos VIP criptografados, anunciante proprietÃ¡ria, estado da revisÃ£o e responsÃ¡vel pela Ãºltima decisÃ£o. |
| `VipBuyerVerifications` | Nome/e-mail e hashes de cookies de visitantes; documento e selfie criptografados atÃ© a decisÃ£o manual de idade. |
| `VipPurchases` | E-mail da compra, preÃ§o, conjunto congelado de IDs das fotos, dados Pix, estado e confirmaÃ§Ã£o administrativa. |

O estado do anÃºncio, a contagem de publicaÃ§Ãµes e os dados de cobranÃ§a Pix de publicaÃ§Ã£o ficam no JSONB `profile` em `Verifications`. Compras VIP tÃªm registro prÃ³prio em `VipPurchases`; fotos pÃºblicas ficam no perfil e fotos VIP ficam criptografadas em `VipPhotos`. Documentos e selfies sÃ£o criptografados antes de serem persistidos.

O servidor roda `sequelize.sync()` quando `DB_SYNC` nao e `false`. A migracao prepara `whatsapp`, `identityVerifiedAt`, `ageVerifiedAt`, os campos de retencao de midia e permite que documento/selfie sejam nulos apos descarte. `database/schema.sql` e a referencia para instalacao SQL manual. Em producao, a rotina apaga o documento apos revisao, a selfie apos comparacao ou vencimento e solicitacoes nao analisadas apos 30 dias (configuravel por `IDENTITY_MEDIA_RETENTION_DAYS`).

## 6. SeguranÃ§a, privacidade e limites conhecidos

- Senhas de anunciantes usam hash bcrypt; a senha administrativa Ã© armazenada como hash no ambiente.
- Tokens de sessÃ£o sÃ£o persistidos como hash e entregues em cookie `HttpOnly`; rotas protegidas verificam o tipo de usuÃ¡rio e a expiraÃ§Ã£o.
- Imagens de identidade sÃ£o criptografadas com AES-256-GCM e `DATA_ENCRYPTION_KEY`. Perder a chave impede a descriptografia das imagens jÃ¡ guardadas; mantenha cÃ³pia protegida e controle de acesso.
- A fila administrativa retorna metadados sem os bytes de documento/selfie; cada prÃ©via exige uma requisiÃ§Ã£o autenticada prÃ³pria e usa `no-store`. Respostas das APIs administrativas e da anunciante tambÃ©m nÃ£o devem ser armazenadas em cache.
- Convites usam token aleatÃ³rio, uso Ãºnico e expiraÃ§Ã£o de 24 horas. O link fica temporariamente recuperÃ¡vel pela equipe para compartilhamento.
- Limites de requisiÃ§Ã£o protegem login, envios de identidade, denÃºncias e mÃ©tricas. Helmet e validaÃ§Ã£o de origem protegem respostas e operaÃ§Ãµes web.
- SMTP Ã© opcional para iniciar o servidor, mas necessÃ¡rio para envio dos cÃ³digos de recuperaÃ§Ã£o de senha.
- Fotos pÃºblicas continuam no JSONB como data URLs. Fotos VIP ficam criptografadas na tabela `VipPhotos`; para escalar, considere migrar os arquivos para armazenamento de objetos privado e URLs temporÃ¡rias.
- O Pix Ã© estÃ¡tico e a confirmaÃ§Ã£o Ã© humana. NÃ£o hÃ¡ conciliaÃ§Ã£o automÃ¡tica, estorno automÃ¡tico ou integraÃ§Ã£o com um provedor de pagamento.
- A rotina automatica em producao remove documentos e selfies nos eventos descritos em `PRIVACIDADE_E_DADOS.md`; ainda faltam prazos para denuncias, perfis, metricas e backups. Tambem faltam revisar permissoes administrativas, HTTPS e recuperacao. O codigo nao substitui revisao operacional, resposta a incidentes nem orientacao juridica.
- O envio de fotos para revisÃ£o exige declaraÃ§Ã£o de autorizaÃ§Ã£o: fotos pÃºblicas registram versÃ£o, data e hashes do conjunto; fotos VIP registram declaraÃ§Ã£o, versÃ£o, data e hash por arquivo. O painel mostra essa evidÃªncia, que documenta a declaraÃ§Ã£o da anunciante e nÃ£o comprova independentemente consentimento de terceiros.
- O aviso de privacidade contÃ©m formulÃ¡rio que cria protocolo em `PrivacyRequests`; a equipe administra status, confirmaÃ§Ã£o de identidade e resumo da resposta. A fila nÃ£o valida identidade, nÃ£o envia e-mail e nÃ£o executa exclusÃµes/correÃ§Ãµes automaticamente. Definir responsÃ¡vel, mÃ©todo de confirmaÃ§Ã£o, prazos de resposta e retenÃ§Ã£o antes de operar com dados reais.

Nunca versione nem compartilhe `.env.local`, senhas, tokens ou `DATA_ENCRYPTION_KEY`. As credenciais declaradas no Docker Compose sÃ£o apenas para desenvolvimento local e devem ser trocadas antes de expor o banco.

## 7. ConfiguraÃ§Ã£o e execuÃ§Ã£o local

**Requisitos:** Node.js compatÃ­vel com as dependÃªncias do projeto e Docker com Docker Compose. Execute os comandos a partir de `back-end/`:

```bash
npm install
npm run db:up
npm run admin:setup
npm run db:migrate
npm run dev
```

O setup solicita o e-mail e a senha administrativa e grava as credenciais e a chave de criptografia em `back-end/.env.local`. Configure tambÃ©m os valores necessÃ¡rios a partir de `back-end/.env.example`. Para a cobranÃ§a funcionar, preencha `PIX_KEY`, `PIX_MERCHANT_NAME` e `PIX_MERCHANT_CITY` com os dados do recebedor correto.

- Site: <http://localhost:5173>
- Painel administrativo: <http://localhost:5173/admin>
- API: <http://127.0.0.1:4174>
- SaÃºde pela interface: <http://localhost:5173/api/health>

`npm run dev` inicia o backend e o Vite. O Vite encaminha `/api` para `127.0.0.1:4174`. Para parar somente o banco, use `npm run db:down`; o volume do PostgreSQL Ã© preservado. Em ambiente de produÃ§Ã£o, gere `front-end/dist` com o build e deixe o backend servir os arquivos estÃ¡ticos (com `SERVE_CLIENT` habilitado, que Ã© o padrÃ£o).

### VariÃ¡veis mais importantes

| VariÃ¡vel | Uso |
| --- | --- |
| `DATABASE_URL`, `DATABASE_SSL` | ConexÃ£o e TLS do PostgreSQL. |
| `DB_SYNC` | Sincroniza os modelos no inÃ­cio, a menos que esteja como `false`. |
| `API_HOST`, `API_PORT`, `VITE_PORT`, `APP_ORIGIN` | EndereÃ§o da API, porta do backend/Vite e origem permitida. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | Credenciais administrativas; gere pelo script `admin:setup`. |
| `DATA_ENCRYPTION_KEY` | Chave hexadecimal de 32 bytes para criptografia de dados de identidade; o setup gera uma chave se ainda nÃ£o existir. |
| `PIX_KEY`, `PIX_MERCHANT_NAME`, `PIX_MERCHANT_CITY` | Recebedor usado na geraÃ§Ã£o do QR Code Pix. |
| `AD_PUBLICATION_PRICE_BRL` | PreÃ§o regular da publicaÃ§Ã£o de 30 dias (padrÃ£o R$ 29,90). |
| `AD_PUBLICATION_DISCOUNT_PERCENT`, `AD_PUBLICATION_DISCOUNT_LABEL` | Desconto e rÃ³tulo da campanha (padrÃ£o 33,45%, preÃ§o de lanÃ§amento; total R$ 19,90). |
| `DATABASE_POOL_MAX`, `DATABASE_POOL_MIN`, `DATABASE_POOL_ACQUIRE_MS` | Limites do pool Sequelize por instÃ¢ncia. Dimensione o mÃ¡ximo pela quantidade de instÃ¢ncias e pelo limite de conexÃµes do PostgreSQL. |
| `TRUST_PROXY_HOPS` | Quantidade de proxies confiÃ¡veis Ã  frente da API. Mantenha `0` se a API receber conexÃµes diretamente; configure o nÃºmero real de saltos no provedor antes de usar limites por IP atrÃ¡s de proxy. |
| `API_RATE_LIMIT_PER_MINUTE` | Limite geral de chamadas da API por IP e instÃ¢ncia (padrÃ£o 300). Os limites em memÃ³ria nÃ£o sÃ£o compartilhados entre mÃºltiplas instÃ¢ncias. |
| `VITE_SITE_URL` | Origem HTTPS canÃ´nica usada no build do frontend para canonical e metadados sociais. Defina no ambiente de produÃ§Ã£o; nÃ£o use domÃ­nio de exemplo. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Transporte de e-mail para recuperaÃ§Ã£o de senha. |
| `SERVE_CLIENT` | Quando diferente de `false`, serve o build estÃ¡tico pelo Express. |

Consulte `back-end/.env.example` para a lista completa e os valores locais padrÃ£o.

`GET /api/health/live` verifica se o processo esta ativo sem consultar dependencias. `GET /api/health/ready` e o alias `GET /api/health` verificam o banco e retornam HTTP 503 quando a API nao pode atender requisicoes. `GET /robots.txt` e `GET /sitemap.xml` sao gerados pelo servidor usando `APP_ORIGIN`; o sitemap lista a pagina inicial e paginas de estados e cidades com anuncios ativos. As rotas `/cidades/:UF` e `/cidades/:UF/:localidade` apresentam a busca local, com metadados e dados estruturados limitados a localidade exibida; o HTML inicial nao inclui dados de perfil. A consulta aos anuncios continua condicionada a verificacao manual de maioridade.

O encerramento por SIGINT/SIGTERM para de aceitar conexÃµes, fecha conexÃµes ociosas e encerra o pool do banco; conexÃµes ativas tÃªm atÃ© 10 segundos para terminar. Respostas de erro da API usam `{ "error": { "code", "message" } }`; o cliente tambÃ©m aceita a forma antiga de string.

O cliente limita leituras da API a 15 segundos e repete apenas requisiÃ§Ãµes GET apÃ³s erro de rede ou HTTP 502/503/504 (atÃ© trÃªs tentativas, com espera crescente). OperaÃ§Ãµes que alteram dados nÃ£o sÃ£o repetidas automaticamente para evitar duplicar gravaÃ§Ãµes quando a resposta se perde.

## 8. Comandos Ãºteis

| Comando (em `back-end/`) | AÃ§Ã£o |
| --- | --- |
| `npm run dev` | Inicia API e Vite. |
| `npm run server:dev` | Inicia a API com watch. |
| `npm run db:up` / `npm run db:down` | Inicia ou para o PostgreSQL sem apagar o volume. |
| `npm run db:migrate` | Sincroniza tabelas e prepara colunas legadas. |
| `npm run admin:setup` | Configura acesso administrativo e chave de criptografia. |
| `npm run typecheck` | Confere tipos TypeScript do frontend. |
| `npm run build` | Confere tipos e gera os arquivos de produÃ§Ã£o em `front-end/dist`. |
| `npm run test:e2e` | Executa cenÃ¡rios Playwright. |
| `npm run test:visual` | Executa cenÃ¡rios de comparaÃ§Ã£o visual. |
| `npm run audit:lighthouse` | Gera o build e executa a auditoria Lighthouse CI. |

Os comandos de qualidade estÃ£o disponÃ­veis, mas isso nÃ£o significa que tenham sido executados ou que a implantaÃ§Ã£o tenha sido validada. Execute-os depois de instalar as dependÃªncias e antes de publicar uma versÃ£o.

## 9. PrÃ³ximas evoluÃ§Ãµes

1. Criar migrations SQL versionadas, backup e restauraÃ§Ã£o regularmente exercitados.
2. Formalizar prazos para as categorias ainda sem descarte automatico e definir a expiracao das copias de seguranca com orientacao especializada.
3. Migrar imagens do anÃºncio para armazenamento privado de objetos.
4. Criar trilha de auditoria das aÃ§Ãµes da equipe e alertas para ocorrÃªncias crÃ­ticas.
5. Automatizar entrega de convites e e-mails, mantendo observabilidade de falhas.
6. Integrar confirmaÃ§Ã£o automÃ¡tica de pagamento somente por um provedor confiÃ¡vel, com conciliaÃ§Ã£o, idempotÃªncia e registro auditÃ¡vel.
7. Executar testes automatizados e revisar o fluxo completo em homologaÃ§Ã£o antes de produÃ§Ã£o.

## Galeria VIP: pacote por anunciante com confirmaÃ§Ã£o manual

O portal permite definir um preÃ§o Ãºnico para o conjunto de fotos VIP aprovadas de cada anunciante. O visitante envia documento e selfie, aguarda revisÃ£o manual da equipe, paga por Pix estÃ¡tico e recebe acesso depois da confirmaÃ§Ã£o administrativa do crÃ©dito. Cada compra registra o valor e o conjunto de fotos existente no momento do pedido. NÃ£o hÃ¡ assinatura, webhook de pagamento, e-mail de recuperaÃ§Ã£o do acesso ou processo automatizado de reembolso.

### DiagnÃ³stico do sistema atual

- Fotos pÃºblicas existentes continuam em `Verifications.profile.photos` e sÃ£o devolvidas pela rota pÃºblica `/api/profiles`.
- Novas fotos VIP ficam fora do JSONB, criptografadas na tabela `VipPhotos`. A anunciante e a equipe autenticada podem revisar as fotos; a rota de entrega ao comprador exige compra paga, cookie HttpOnly por compra e aprovaÃ§Ã£o manual de idade.
- O portal mantÃ©m os fluxos de foto pÃºblica e VIP separados. Imagens antigas permanecem pÃºblicas e nunca sÃ£o classificadas como VIP automaticamente.
- A navegaÃ§Ã£o e as APIs protegidas exigem o cookie HttpOnly emitido apÃ³s aprovaÃ§Ã£o manual da idade. O fluxo local `npm run dev` pode usar o bypass de desenvolvimento; ele Ã© ignorado quando `NODE_ENV=production`. Os perfis de demonstraÃ§Ã£o foram removidos da vitrine.
- Existem sessÃµes para `admin` e `advertiser`; nÃ£o hÃ¡ conta, login, sessÃ£o ou portal de cliente.
- A barreira etÃ¡ria de produÃ§Ã£o falha fechada: documento e selfie sÃ£o revisados manualmente antes de emitir o cookie de acesso. A equipe deve validar se esse mÃ©todo atende Ã s obrigaÃ§Ãµes aplicÃ¡veis; aparÃªncia ou autodeclaraÃ§Ã£o nÃ£o liberam acesso. O bypass local de testes nÃ£o pode ser usado em produÃ§Ã£o.
- O Pix cria cobranÃ§a avulsa e a equipe confirma o recebimento manualmente; nÃ£o hÃ¡ assinatura, transaÃ§Ã£o persistida como entidade, webhook ou renovaÃ§Ã£o automÃ¡tica. AnÃºncios novos expiram apÃ³s 30 dias; perfis antigos sem `publishedUntil` seguem visÃ­veis atÃ© serem renovados no novo fluxo.

O frontend nÃ£o controla a confidencialidade: os controles permanecem no backend e no banco. A compra e a entrega VIP sÃ³ sÃ£o liberadas para visitantes aprovados manualmente. Essa implementaÃ§Ã£o nÃ£o substitui a validaÃ§Ã£o jurÃ­dica do mÃ©todo de idade, regras de cancelamento/reembolso ou aprovaÃ§Ã£o do Pix para este modelo comercial.

### ReferÃªncia de mercado: aferiÃ§Ã£o etÃ¡ria em plataformas de conteÃºdo pago

A pesquisa do [Cetic.br/NIC.br](https://www.cgi.br/media/docs/publicacoes/24/pt-br/20260527170538/ceticbr-afericao-de-idade-pdf.pdf) *PrÃ¡ticas de aferiÃ§Ã£o de idade em 25 serviÃ§os digitais no Brasil* nÃ£o confirma que todas as plataformas do mercado jÃ¡ aplicam o mesmo controle. O levantamento observou 25 serviÃ§os entre 10 e 30 de janeiro de 2026, antes da vigÃªncia do ECA Digital: 18 tinham algum mecanismo e sete nÃ£o tinham nenhum. Na categoria de pornografia, a Privacy exigia documento e selfie dos espectadores e criadores no cadastro; o Pornhub nÃ£o aferia a idade dos espectadores naquele levantamento, embora exigisse verificaÃ§Ã£o de identidade/idade de quem publicava conteÃºdo por Yoti ou Incode. Portanto, a prÃ¡tica era desigual e os dados sÃ£o um retrato anterior Ã  lei, nÃ£o um selo de conformidade atual.

Para o Fogo & PaixÃ£o, a decisÃ£o de produto nÃ£o deve depender de todos os concorrentes jÃ¡ terem implementado isso. O art. 9 e a FAQ oficial tratam do acesso ao conteÃºdo/serviÃ§o e da etapa anterior Ã  contrataÃ§Ã£o. A galeria paga precisa combinar aferiÃ§Ã£o etÃ¡ria server-side, autorizaÃ§Ã£o de compra/assinatura e entrega privada; pagamento ou paywall sozinho nÃ£o prova idade. O benchmark de mercado ajuda a escolher a jornada e a comunicar o diferencial, mas nÃ£o substitui o requisito legal nem a avaliaÃ§Ã£o jurÃ­dica.

### Modelo de negÃ³cio recomendado

1. **Pacote por anunciante:** cada compra cobre as fotos VIP aprovadas de um perfil especÃ­fico. O registro salva a lista de fotos e o preÃ§o no momento do pedido; novas fotos exigem nova compra.
2. **Compra avulsa:** o preÃ§o Ã© definido pela anunciante. A entrega Ã© liberada apÃ³s aprovaÃ§Ã£o manual de idade e confirmaÃ§Ã£o manual do Pix. NÃ£o hÃ¡ renovaÃ§Ã£o nem assinatura no fluxo implementado.
3. **CobranÃ§a:** o preÃ§o e o pagamento VIP sÃ£o separados da tarifa de publicaÃ§Ã£o. Compras ficam em `VipPurchases`, com valor, TXID, conjunto de fotos, estado e responsÃ¡vel/horÃ¡rio da confirmaÃ§Ã£o.
4. **Meio de pagamento:** integrar um PSP com Pix dinÃ¢mico e retorno confiÃ¡vel (webhook assinado), idempotÃªncia e consulta/reconciliaÃ§Ã£o. Pix estÃ¡tico confirmado por clique administrativo pode servir apenas a uma operaÃ§Ã£o-piloto, com processo de conferÃªncia e auditoria. NÃ£o assumir que a chave recebedora configurada para outra atividade estÃ¡ contratualmente habilitada para este produto; confirmar a atividade e a aceitaÃ§Ã£o do conteÃºdo adulto junto Ã  instituiÃ§Ã£o/PSP antes da cobranÃ§a.
5. **RenovaÃ§Ã£o automÃ¡tica:** caso seja necessÃ¡ria, tratar como fase separada com autorizaÃ§Ã£o clara, cancelamento e notificaÃ§Ã£o ao cliente. Pix AutomÃ¡tico permite recorrÃªncias â€” inclusive trimestrais, semestrais e anuais â€” mediante autorizaÃ§Ã£o prÃ©via do pagador e recebimento por pessoa jurÃ­dica participante/atendida por PSP; nÃ£o Ã© o mesmo mecanismo que gerar QR Pix estÃ¡tico. A instituiÃ§Ã£o escolhida precisa oferecer a API e aprovar expressamente o modelo de negÃ³cio.

### Jornadas de usuÃ¡rio

**Anunciante**

1. No portal, envia fotos pÃºblicas no formulÃ¡rio existente ou envia fotos VIP pela Ã¡rea separada. Os arquivos VIP sÃ£o criptografados, ficam fora do perfil pÃºblico e comeÃ§am com status `Em anÃ¡lise`.
2. Confirma que Ã© titular da imagem, que todas as pessoas retratadas sÃ£o adultas e que autoriza a exibiÃ§Ã£o e a monetizaÃ§Ã£o no escopo informado. Uma imagem com terceiro exige comprovaÃ§Ã£o de idade e autorizaÃ§Ã£o de cada pessoa retratada.
3. A equipe pode aprovar ou reprovar cada foto VIP; a anunciante pode removÃª-la. AprovaÃ§Ã£o registra moderaÃ§Ã£o, mas ainda nÃ£o dÃ¡ acesso a clientes.
4. A equipe registra responsÃ¡vel e data da revisÃ£o. Uma denÃºncia ou contestaÃ§Ã£o pode suspender a mÃ­dia pela API administrativa.

**Cliente VIP**

1. Encontra pÃ¡ginas e prÃ©vias sem revelar o arquivo original VIP. Para conteÃºdo/serviÃ§o 18+, primeiro conclui uma aferiÃ§Ã£o confiÃ¡vel de idade e cria a conta cliente; autodeclaraÃ§Ã£o nÃ£o basta.
2. Escolhe plano, vÃª preÃ§o total, prazo de acesso, data de vencimento, regra de renovaÃ§Ã£o e como cancelar, e entÃ£o paga.
3. O acesso sÃ³ comeÃ§a depois de confirmaÃ§Ã£o confiÃ¡vel do pagamento. O comprovante ou retorno do PSP identifica uma transaÃ§Ã£o, nunca Ã© uma autorizaÃ§Ã£o genÃ©rica.
4. Ao consultar a galeria, o servidor valida conta ativa, faixa etÃ¡ria aprovada, estado da assinatura e perÃ­odo vigente antes de entregar cada imagem.
5. O cliente acompanha vencimento, histÃ³rico e cancelamento. Uma renovaÃ§Ã£o Ã© uma nova compra atÃ© que exista renovaÃ§Ã£o automÃ¡tica explÃ­cita.

**Equipe administrativa**

- Gerencia os planos e preÃ§os, clientes e assinaturas, transaÃ§Ãµes pendentes, expiradas e estornadas; confirma pagamento apenas apÃ³s consulta ao PSP/banco no modo manual.
- Suspende acesso e mÃ­dia por denÃºncias, chargeback, fraude, consentimento retirado ou ordem legÃ­tima; mantÃ©m logs mÃ­nimos para auditoria.
- Pode conceder cortesia temporÃ¡ria com motivo, perÃ­odo e registro de quem concedeu.

### Arquitetura de dados e acesso recomendada

NÃ£o guardar o arquivo VIP na mesma propriedade JSONB exposta pela vitrine. Migrar as fotos atuais como **pÃºblicas** â€” nunca classificar uma imagem existente como VIP sem consentimento especÃ­fico â€” e criar mÃ­dia separada, por exemplo:

- `MediaAssets`: anunciante, tipo (`public`/`vip`), chave do objeto, estado de moderaÃ§Ã£o, dimensÃµes/hash e datas de remoÃ§Ã£o. Arquivos em bucket privado ou armazenamento privado equivalente; no PostgreSQL ficam somente metadados e chaves opacas.
- `ClientAccounts`: cliente, credencial protegida, bloqueio e estado de aferiÃ§Ã£o etÃ¡ria. NÃ£o guardar documento/senha em claro.
- `VipSubscriptions`: cliente, plano e perÃ­odo adquirido, inÃ­cio/fim, estado e cancelamento. Estados explÃ­citos: `pending_payment`, `active`, `expired`, `cancelled`, `refunded` e `suspended`.
- `VipPayments`: cliente/assinatura, identificador do PSP, valor e moeda da compra, estado, datas e chave de idempotÃªncia. Webhook e confirmaÃ§Ã£o manual nÃ£o podem liberar a mesma compra duas vezes.
- `VipPhotos` (implementada): arquivo VIP cifrado em `imageEncrypted`, tipo MIME, anunciante proprietÃ¡ria, status e histÃ³rico da Ãºltima revisÃ£o. O comprador recebe somente os IDs congelados no pacote pago, apÃ³s idade aprovada manualmente.
- `VipPlans` ou configuraÃ§Ã£o equivalente: duraÃ§Ã£o, preÃ§o e ativo/inativo. Cada transaÃ§Ã£o preserva um snapshot do preÃ§o/termo contratado.
- Auditoria administrativa: mudanÃ§a de preÃ§o, concessÃ£o/cancelamento, revisÃ£o de imagem e confirmaÃ§Ã£o de pagamento com operador, horÃ¡rio e motivo.

A conta VIP deve ser um terceiro papel/autorizaÃ§Ã£o, sem herdar acesso administrativo nem o portal de anunciante. Ã‰ possÃ­vel iniciar com tabela e fluxo de cliente separados; para longo prazo, decidir se as trÃªs Ã¡reas devem compartilhar uma conta/identidade com papÃ©is distintos. O enum PostgreSQL atual de sessÃ£o sÃ³ contÃ©m `admin` e `advertiser`; incluÃ­-lo exige migration explÃ­cita e nÃ£o deve depender apenas de `sequelize.sync()`.

**Entrega para compradores:** `GET /api/vip-purchases/:id/photos/:photoId` valida aprovaÃ§Ã£o manual de idade, compra paga, cookie HttpOnly especÃ­fico e pertencimento da imagem ao pacote. NÃ£o registrar dados/URLs privadas em pÃ¡ginas pÃºblicas, sitemap ou analytics. As imagens VIP nÃ£o podem ir para `front-end/dist` nem para diretÃ³rio/CDN pÃºblico. Watermark e limitaÃ§Ã£o de requisiÃ§Ãµes ajudam rastreabilidade, mas nÃ£o impedem captura de tela ou redistribuiÃ§Ã£o.

### Requisitos de seguranÃ§a, privacidade e operaÃ§Ã£o

- A verificaÃ§Ã£o de visitante implementada usa revisÃ£o manual de documento e selfie, nÃ£o autodeclaraÃ§Ã£o. A equipe sÃ³ deve aprovar apÃ³s conferir a data de nascimento e a correspondÃªncia com a selfie. A suficiÃªncia jurÃ­dica desse mÃ©todo e as demais obrigaÃ§Ãµes aplicÃ¡veis precisam ser validadas antes da operaÃ§Ã£o; o bypass de desenvolvimento nÃ£o Ã© vÃ¡lido em produÃ§Ã£o.
- A LGPD classifica dados sobre vida sexual e biomÃ©tricos vinculados a pessoa como dados pessoais sensÃ­veis. Imagens de anunciante, verificaÃ§Ã£o de idade e hÃ¡bitos de visualizaÃ§Ã£o exigem finalidade definida, minimizaÃ§Ã£o, controle de acesso, prazos de retenÃ§Ã£o/exclusÃ£o, resposta a titulares e avaliaÃ§Ã£o de impacto. Preferir fornecedor de aferiÃ§Ã£o que devolva apenas uma prova/sinal mÃ­nimo `18+`, sem trazer documento ou biometria para o banco da plataforma, se juridicamente e tecnicamente adequado.
- Consentimento documentado, especÃ­fico e revogÃ¡vel da anunciante para a galeria VIP e monetizaÃ§Ã£o; canal rÃ¡pido para remoÃ§Ã£o, denÃºncia, contestaÃ§Ã£o de identidade/idade e suspeita de exploraÃ§Ã£o. RevisÃ£o de consentimento/idade nÃ£o pode ser inferida apenas de aparÃªncia.
- Testar bypass com chamadas diretas Ã  API, URLs copiadas, cache/CDN, sessÃ£o expirada, cancelamento, estorno, chargeback, alteraÃ§Ã£o de fotos e contas bloqueadas. Falha ou timeout do provedor de idade/pagamento deve negar acesso (fail closed).
- Antes de produÃ§Ã£o: parecer jurÃ­dico brasileiro sobre ECA Digital/LGPD/CDC e atividade comercial, polÃ­tica de conteÃºdo e remoÃ§Ã£o, termos/privacidade claros, PSP com aceite escrito, operaÃ§Ã£o de denÃºncias e plano de resposta a incidentes. Esta proposta Ã© arquitetura de software, nÃ£o parecer jurÃ­dico.

### SequÃªncia segura de implementaÃ§Ã£o

1. **DefiniÃ§Ãµes comerciais e regulatÃ³rias:** confirmar acesso global ou por anunciante, tabela de preÃ§os dos trÃªs perÃ­odos, renovaÃ§Ã£o manual ou automÃ¡tica, titularidade/repasse de receita, PSP que aceita este negÃ³cio e mecanismo confiÃ¡vel de verificaÃ§Ã£o etÃ¡ria.
2. **FundaÃ§Ã£o e migraÃ§Ã£o:** criar migrations versionadas, storage privado em objetos se o volume crescer e trilha de auditoria; migrar imagens existentes sÃ³ para o estado pÃºblico; revisar a entrega protegida.
3. **ModeraÃ§Ã£o de mÃ­dia:** gestÃ£o de fotos pÃºblicas/VIP no portal da anunciante e no painel, declaraÃ§Ãµes de consentimento, moderaÃ§Ã£o e retirada.
4. **Pagamento e conta VIP:** checkout, registro imutÃ¡vel de preÃ§o/termo, webhook idempotente (ou operaÃ§Ã£o manual limitada documentada), conta/sessÃ£o cliente, vencimento e cancelamento.
5. **Controle de acesso por idade e compra:** manter revisÃ£o manual server-side, cookie protegido e entrega privada; reavaliar o mÃ©todo etÃ¡rio com assessoria jurÃ­dica.
6. **HomologaÃ§Ã£o:** testes de autorizaÃ§Ã£o e cobranÃ§a, reproduÃ§Ã£o de falhas e auditoria; sÃ³ liberar a galeria quando as etapas regulatÃ³rias, de storage e pagamento estiverem aprovadas.

### ReferÃªncias oficiais consultadas em 8 de dezembro de 2026

- [Lei nÂº 15.211/2025 â€” ECA Digital, art. 9Âº](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm): aferiÃ§Ã£o confiÃ¡vel a cada acesso a conteÃºdo/serviÃ§o 18+, vedaÃ§Ã£o Ã  autodeclaraÃ§Ã£o e prevenÃ§Ã£o de contas de menores para conteÃºdo pornogrÃ¡fico.
- [FAQ oficial ANPD/MJSP sobre o ECA Digital](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/perguntas_respostas_eca_digital_18032026.pdf): cita serviÃ§os de acompanhantes e conteÃºdo pornogrÃ¡fico e descreve barreiras de visualizaÃ§Ã£o e aferiÃ§Ã£o antes da contrataÃ§Ã£o.
- [OrientaÃ§Ãµes preliminares da ANPD para mecanismos confiÃ¡veis de aferiÃ§Ã£o de idade](https://www.gov.br/anpd/pt-br/assuntos/eca-digital/mecanismos-confiaveis-de-afericao-de-idade-orientacoes-preliminares.pdf): requisitos e salvaguardas de privacidade; orientaÃ§Ãµes ainda preliminares.
- [LGPD â€” Lei nÂº 13.709/2018, art. 5Âº](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm): definiÃ§Ã£o de dado pessoal sensÃ­vel.
- [Cetic.br/NIC.br - PrÃ¡ticas de aferiÃ§Ã£o de idade em 25 serviÃ§os digitais no Brasil (2026)](https://www.cgi.br/media/docs/publicacoes/24/pt-br/20260527170538/ceticbr-afericao-de-idade-pdf.pdf): levantamento de janeiro de 2026; documenta que mecanismos e etapas variavam entre os serviÃ§os, incluindo Privacy e Pornhub. Ã‰ evidÃªncia de mercado anterior Ã  vigÃªncia da lei, nÃ£o avaliaÃ§Ã£o de conformidade atual.
- [Banco Central â€” Pix AutomÃ¡tico](https://www.bcb.gov.br/meubc/faqs/p/pix-automatico): autorizaÃ§Ã£o prÃ©via, periodicidades recorrentes e controles do pagador; usar depende de integraÃ§Ã£o com PSP participante e de enquadramento do recebedor.

## ReferÃªncias internas

- `README.md`: apresentaÃ§Ã£o e inÃ­cio rÃ¡pido.
- `back-end/app.mjs`: comportamento da API e regras de negÃ³cio.
- `back-end/server.mjs`: startup, configuraÃ§Ã£o, conexÃ£o e preparaÃ§Ã£o do banco.
- `back-end/models/index.mjs`: modelos Sequelize.
- `back-end/database/schema.sql`: SQL de referÃªncia.
- `back-end/.env.example`: variÃ¡veis de configuraÃ§Ã£o sem segredos.
- `back-end/PRIVACIDADE_E_DADOS.md`: inventÃ¡rio interno de dados, controles existentes e decisÃµes de privacidade pendentes; nÃ£o Ã© aviso pÃºblico nem parecer jurÃ­dico.
- `back-end/PROCEDIMENTOS_DE_MODERACAO_E_INCIDENTES.md`: passos internos para denuncias, ocultacao preventiva e resposta a incidentes, com lacunas operacionais identificadas.


