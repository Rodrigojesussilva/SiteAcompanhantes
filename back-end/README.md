# Fogo & Paixão

Aplicação web em React, TypeScript e Vite com API Node.js/Express, Sequelize e PostgreSQL.

## Estrutura

A raiz do projeto contém somente `front-end/` e `back-end/`.

Dentro de `back-end/`, a API está organizada em `controllers/`, `routes/`, `models/`, `database/` e `scripts/`. O servidor é `server.mjs`; a configuração SQL está em `database/schema.sql`.

## Desenvolvimento

Execute os comandos dentro de `back-end/`:

```bash
npm install
npm run db:up
npm run admin:setup
npm run db:migrate
npm run dev
```

Abra <http://localhost:5173> e o painel em <http://localhost:5173/admin>. Consulte `VISAO_GERAL_DO_PROJETO.md` para a visão do produto, variáveis de ambiente e detalhes técnicos.


