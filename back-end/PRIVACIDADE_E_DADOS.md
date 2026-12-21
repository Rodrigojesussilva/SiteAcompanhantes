# Inventário de dados e plano de privacidade

> Documento interno de trabalho, atualizado em 14 de dezembro de 2026. Não é aviso de privacidade para usuários nem parecer jurídico. A base legal, os prazos e os textos públicos precisam ser validados pelo controlador com assessoria jurídica.

## Estado atual do sistema

Em produção, a listagem de perfis, o envio de solicitações e as rotas da anunciante exigem um cookie HttpOnly emitido após aprovação manual de idade. A aprovação manual precisa ser conferida pela equipe; o responsável ainda deve validar juridicamente se o método adotado atende às obrigações aplicáveis. O comando local `npm run dev` pode usar um bypass exclusivo para testes; não exponha o servidor de desenvolvimento à internet. O bloqueio etário não apaga dados antigos do banco.

## Retenção automática implementada

A configuração `IDENTITY_MEDIA_RETENTION_DAYS` usa 30 dias por padrão e aceita de 1 a 365 dias. Em produção, a API executa a limpeza no início e a cada 24 horas. Ao concluir a revisão, o documento é apagado imediatamente; para anunciantes, a selfie é removida após comparação, reprovação ou vencimento do prazo. Para visitantes, documento e selfie são apagados ao aprovar/reprovar, e solicitações ainda pendentes são removidas após o prazo configurado. Solicitações de anunciantes ainda em análise, sem ativação e mais antigas que o prazo são excluídas com registros relacionados. O ambiente local de desenvolvimento não executa a rotina para preservar os dados de teste.

Quando a selfie expira antes da comparação das fotos, a anunciante pode enviar outra antes de pedir uma nova revisão. Os 30 dias são um padrão operacional inicial e precisam de validação jurídica. A exclusão no banco não remove cópias em backups; o ciclo de expiração dos backups ainda precisa ser definido.

## Inventário de dados

| Dados | Origem e finalidade atual | Onde ficam | Quem pode acessar | Retenção e situação |
|---|---|---|---|---|
| Nome, e-mail, cidade, WhatsApp | Formulario de identidade; contato e gestao da conta da anunciante | Tabela `Verifications` | Administradores; a anunciante autenticada ve parte dos proprios dados | Cadastros sem analise sao excluidos apos 30 dias junto com registros dependentes. Outras contas ainda nao tem prazo automatico para os dados da conta. |
| Documento oficial e selfie com documento | Revisao manual de identidade/idade e comparacao das fotos do anuncio | `documentImage` e `selfieImage` em `Verifications`, cifrados com AES-256-GCM | Administradores autenticados; cada imagem e entregue sob demanda por endpoint autenticado | Documento apagado ao concluir a revisao de identidade; selfie apagada apos comparacao ou em ate 30 dias da aprovacao. Prazo configuravel por `IDENTITY_MEDIA_RETENTION_DAYS` (1 a 365). |
| Perfil, contato, descrição, idade, orientação, características e fotos públicas | Enviados pela anunciante para publicação e contato direto | JSONB `Verifications.profile`; as fotos públicas são data URLs | A anunciante dona do cadastro; equipe administrativa; visitantes com idade aprovada manualmente | Sem prazo automático. |
| Fotos VIP | Enviadas separadamente pela anunciante para um pacote privado | Tabela `VipPhotos`, cifradas com AES-256-GCM com chave derivada da chave principal | Anunciante dona da foto, equipe administrativa e comprador com idade aprovada e pagamento confirmado | A anunciante pode apagar; sem rotina automática de retenção. |
| Verificação manual de idade de visitante | Nome, e-mail, documento e selfie enviados pelo visitante; aprovação/reprovação manual | `VipBuyerVerifications`; imagens cifradas até a decisão, cookie de acesso HttpOnly com token armazenado como hash | Equipe administrativa autenticada; perfis e rotas protegidas exigem estado aprovado | Documento e selfie removidos ao decidir; pedidos pendentes removidos após o prazo de `IDENTITY_MEDIA_RETENTION_DAYS`. O cookie expira em um ano. |
| Compra de fotos VIP | Criada após aprovação manual de idade e Pix estático | `VipPurchases`: valor, e-mail, TXID/QR Pix, IDs das fotos do pacote e hash de cookie HttpOnly | Equipe administrativa; comprador com cookie da compra, idade aprovada e pagamento confirmado | Sem descarte automático configurado. Compra e IDs de mídia ficam para controle de acesso e histórico de cobrança. |
| Declarações de autorização de imagem | Confirmação da anunciante no envio/submissão de fotos públicas e VIP | JSONB do perfil (versão do texto, data e hashes SHA-256 por conjunto) e colunas da tabela `VipPhotos` (versão, declaração, data e hash por arquivo) | Equipe administrativa autenticada; evidência de auditoria, não prova independente de consentimento | Mantida junto ao perfil/foto; sem regra de retenção própria. |
| Pedidos de privacidade | Formulário público de acesso, correção, eliminação/bloqueio ou outro pedido | Tabela `PrivacyRequests`, com e-mail, detalhes, protocolo, estado, operador e resumo da resposta | Equipe administrativa autenticada | Sem descarte automático configurado; definir prazo e revisar pedidos manualmente. |
| Denúncias e detalhes | Enviados por visitantes para moderação | Tabela `Reports` | Equipe administrativa | Sem prazo de retenção ou descarte automático definido. |
| Métricas de visualização e contato | Geradas por eventos no anúncio | Tabela `Metrics` | Anunciante dona da métrica e equipe administrativa | Sem prazo de retenção ou agregação automática definido. |
| Sessões e códigos de recuperação | Gerados no login e na recuperação de senha | `Sessions` guarda hash de token; `PasswordResets` guarda hash do código e expiração | Servidor; administradores para controles operacionais, não para leitura dos segredos | Sessões têm expiração; códigos de recuperação expiram, mas a limpeza de linhas antigas não está documentada. |
| Cobranças de publicação | Geradas para anúncios pagos | Informações ficam no JSONB do perfil | Anunciante dona do anúncio e equipe administrativa | Não há tabela de pagamentos nem política própria de retenção. |

O sistema não calcula idade por reconhecimento facial nem mantém modelos biométricos. A selfie é uma imagem pessoal; se houver tratamento técnico para identificar alguém por características biométricas, passa a exigir a análise reforçada prevista para dado biométrico. Campos como orientação sexual e outros dados que revelem vida sexual podem ser dados pessoais sensíveis conforme o contexto.

## Revisão estática da persistência no banco — 15 de dezembro de 2026

Esta revisão foi feita no esquema PostgreSQL, nos modelos Sequelize e nos fluxos da API que criam, atualizam e removem registros. Não houve consulta ao banco de dados em execução; portanto, o texto descreve o comportamento previsto pelo código e não confirma quais registros existem atualmente.

O inventário acima corresponde às categorias persistidas. Em particular, os dados dos anúncios e de cobrança de publicação são mantidos no JSONB `Verifications.profile`; fotos públicas são armazenadas junto ao perfil. Denúncias, métricas, sessões, códigos de recuperação, fotos VIP, compras VIP, verificações de idade de visitantes e pedidos de privacidade possuem tabelas próprias. Senhas, tokens de sessão, tokens de acesso e códigos de recuperação são armazenados como hashes, não como os segredos originais. Imagens de documentos, selfies e fotos VIP são cifradas no banco.

Na verificação de idade do visitante, a decisão da equipe apaga documento e selfie, mas preserva o nome, e-mail, estado da análise, datas da decisão e hash do token de acesso. O token de acesso emitido no cookie tem validade de um ano; o registro aprovado ou reprovado não tem prazo automático de exclusão. Verificações ainda pendentes são removidas após o prazo de retenção configurado, que é de 30 dias por padrão.

Não foi identificada rotina automática de descarte para compras VIP, fotos VIP, denúncias, pedidos de privacidade, métricas, sessões vencidas ou códigos de recuperação vencidos. A exclusão de um cadastro de anunciante pode remover registros dependentes por cascata, mas não equivale a uma política geral de retenção dessas categorias. A exclusão no banco também não garante a remoção imediata de cópias existentes em backups.

## Proteções técnicas já implementadas

- Documento, selfie e fotos VIP são cifrados em repouso com AES-256-GCM; a chave principal não deve ser armazenada no banco.
- A fila administrativa não carrega os bytes de documentos e selfies. Cada imagem é descriptografada por endpoint separado, autenticado, sob demanda e com `Cache-Control: no-store`; prévias fora da área visível usam carregamento preguiçoso.
- Respostas das APIs administrativas e da anunciante têm cabeçalhos `no-store` para reduzir cache de dados pessoais no navegador e em intermediários.
- As rotas de prévia de fotos VIP exigem sessão da anunciante proprietária ou sessão administrativa. A entrega ao comprador exige compra paga, cookie HttpOnly da compra e idade aprovada manualmente.
- A vitrine e as rotas de anunciante ficam bloqueadas em produção até a aprovação manual de idade. O acesso local de desenvolvimento pode usar dados de demonstração e não é proteção de produção.
- Exclusão administrativa de uma solicitação remove o cadastro e dados relacionados previstos pelas associações do banco; isso ainda depende de execução manual.
- O rodapé abre um aviso público de privacidade e termos em versão inicial. O responsável e o canal de privacidade são configurados por `PUBLIC_BUSINESS_NAME`, `PUBLIC_BUSINESS_DOCUMENT`, `PUBLIC_BUSINESS_ADDRESS` e `PUBLIC_PRIVACY_EMAIL`.
- O formulário público cria protocolo na tabela `PrivacyRequests`; o painel lista pedidos, permite atualizar estado/resumo, registra o operador e exige confirmação de identidade antes de marcar como atendido ou não atendido. O sistema não verifica identidade por conta própria, não envia resposta nem executa automaticamente correção/exclusão; a equipe deve validar, atender quando aplicável e responder por canal controlado.
- No envio de fotos para revisão, a anunciante confirma a autorização. O sistema registra a versão do texto, a data e os hashes das imagens; a equipe pode consultar essa evidência no painel. Ela representa uma declaração da pessoa que enviou, não uma validação independente da idade, identidade ou autorização de todas as pessoas retratadas.
- Uma denúncia pode ocultar preventivamente um anúncio da vitrine. O painel registra horário e administrador da ação; restaurar o perfil exige ação manual e não gera nova cobrança.

## Pendências antes de coletar dados reais ou reabrir a produção

1. **Controlador e contato:** preencher e conferir os quatro campos `PUBLIC_*` no ambiente de produção. A página indica quando faltam dados; não publique com esses campos vazios.
2. **Finalidade e base legal:** documentar cada finalidade e a hipótese aplicável, especialmente para dados sensíveis; consentimento genérico não substitui a avaliação específica.
3. **Retenção:** há descarte automático implementado para documentos, selfies e solicitações antigas sem análise. Definir prazos para as demais categorias, registrar evidências de eliminação e tratar cópias de segurança.
4. **Aviso de privacidade:** há um texto público inicial ligado ao rodapé; validar bases legais, fornecedores, transferências e detalhes da operação antes de tratá-lo como aviso final.
5. **Direitos dos titulares:** existe formulário com protocolo e fila administrativa. Ainda é necessário definir operador responsável, canal de resposta, prazos internos, retenção dos pedidos, método de confirmação de identidade e procedimento para atender/rejeitar cada categoria conforme aplicável. A fila não cumpre pedidos automaticamente.
6. **Fornecedores:** mapear hospedagem, banco, e-mail, pagamento e futura aferição de idade; formalizar papéis, instruções, retenção, localização e transferência internacional de dados.
7. **Segurança e incidentes:** definir acessos por função, autenticação forte da equipe, backups cifrados, rotação/recuperação de chaves, logs sem dados desnecessários e plano de resposta a incidentes.
8. **Revisão de risco:** avaliar impacto à proteção de dados e os fluxos de documentos, selfies, perfis, fotos, denúncias e contato; a conclusão deve ser aprovada pelo controlador e assessoria competente.

## Referências

- [LGPD, texto compilado](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), especialmente arts. 5º, 6º, 9º, 11, 18, 37, 38, 42 e 46.
- [ECA Digital, Lei nº 15.211/2025](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm), especialmente art. 9º.
