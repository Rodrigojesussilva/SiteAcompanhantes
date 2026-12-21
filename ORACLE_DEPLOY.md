# Publicar o back-end na VM Oracle e o front-end no Vercel

## Visão da publicação

- O Vercel serve `front-end/dist` e encaminha `/api/*` para o back-end Oracle.
- A VM Oracle executa o Express, PostgreSQL e Caddy com HTTPS.
- O navegador continua usando `/api`, então cookies de sessão e a fila offline ficam no mesmo domínio do front-end.

## 1. Criar a VM Oracle

Na região principal da conta OCI, crie uma instância Ubuntu ARM Ampere A1 dentro da cota Always Free: 2 OCPUs, 12 GB de RAM e volume de boot dentro dos 200 GB combinados. A capacidade A1 pode estar indisponível temporariamente na região. Configure regras de entrada para SSH (22), HTTP (80) e HTTPS (443); não abra a porta 5432.

Reserve um IP público estático para a instância. Instale Docker Engine e Docker Compose Plugin, depois envie este repositório para a VM. O `Dockerfile` da raiz cria uma imagem multi-stage compatível com ARM64.

## 2. Preparar HTTPS e variáveis

Registre um domínio ou subdomínio e crie um registro DNS `A` para o IP da VM, por exemplo `api.exemplo.com`. Caddy obtém e renova o certificado HTTPS automaticamente.

Na pasta do projeto na VM:

```sh
cp .env.production.example .env.production
```

Preencha `API_DOMAIN`, `APP_ORIGIN`, senha de PostgreSQL, conta administrativa, `ADMIN_PASSWORD_HASH` e `DATA_ENCRYPTION_KEY`. Gere a chave de dados com:

```sh
openssl rand -hex 32
```

Use uma senha aleatória apenas com letras e números para `POSTGRES_PASSWORD`, pois ela entra em `DATABASE_URL` no Compose. Mantenha `.env.production` fora do Git e faça uma cópia segura das chaves e dos backups.

Inicie e confira os serviços:

```sh
docker compose --env-file .env.production -f compose.production.yml up -d --build
docker compose --env-file .env.production -f compose.production.yml ps
docker compose --env-file .env.production -f compose.production.yml logs -f app caddy
```

Confira `https://api.exemplo.com/api/health` antes de configurar o Vercel.

## 3. Publicar o front-end no Vercel

Configure o projeto Vercel com a raiz deste repositório. Defina a variável `ORACLE_API_ORIGIN` nos ambientes Production e Preview com a origem HTTPS da API, por exemplo `https://api.exemplo.com`.

O `vercel.json` constrói o front-end, serve `/admin` e encaminha `/api/*` ao Oracle. Defina também `APP_ORIGIN` na VM como a URL `*.vercel.app` do projeto (ou o domínio personalizado do front-end). Depois publique novamente no Vercel.

## 4. Conferência após publicar

- Abra o site e confirme que `GET /api/profiles` responde pelo domínio do Vercel.
- Teste login, anúncio, perfil administrativo e logout.
- Em um celular, desligue a rede, envie um formulário de teste e ligue a rede novamente para confirmar a sincronização.
- Configure backups regulares do volume PostgreSQL e teste uma restauração antes de armazenar dados reais.

## Atenção à cota gratuita

A VM A1 Always Free está limitada a 2 OCPUs e 12 GB totais neste tipo de conta; instâncias gratuitas também podem ser reclamadas se permanecerem ociosas por sete dias conforme os limites de uso da Oracle. Consulte a documentação oficial antes de criar a instância.
