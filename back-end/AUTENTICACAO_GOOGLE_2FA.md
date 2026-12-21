# Autenticação e cadastro de anunciantes

## Etapas de cadastro

A tela de cadastro começa pela confirmação do e-mail. Por e-mail, o servidor envia um código de seis dígitos, válido por 10 minutos e limitado a cinco tentativas. Após a confirmação, a pessoa preenche nome de exibição, WhatsApp, cidade e envia documento e selfie para revisão manual. O comprovante de confirmação é de uso único e expira em 30 minutos.

Com Google, o servidor valida o público do token e `email_verified`, preenche nome e e-mail e permite seguir diretamente aos mesmos campos. A credencial é validada novamente ao receber o cadastro. Nenhum dos caminhos dispensa documento, selfie ou aprovação manual.

## Acesso após aprovação

O login usa e-mail e senha e não solicita código adicional. A confirmação por código de e-mail é exigida somente no cadastro. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` e `MAIL_FROM` no backend para enviar os códigos do cadastro e da recuperação de senha.

O `.env.local` do backend aceita as mesmas configurações do app (`SMTP_PASS` e `SMTP_FROM`) e também os nomes `SMTP_PASSWORD` e `MAIL_FROM`. Ambos são lidos pelo servidor para envio real via SMTP.

O login com Google valida o e-mail verificado e só abre uma conta aprovada e ativada.

## Google OAuth

1. Use um cliente OAuth do tipo **Aplicativo da Web** exclusivo para este site e cadastre as origens autorizadas, como `http://localhost:5173` e a origem de produção.
2. Configure o mesmo Client ID em `GOOGLE_CLIENT_ID` no backend e `VITE_GOOGLE_CLIENT_ID` no frontend.
3. Reinicie o backend e reconstrua/reinicie o frontend para carregar a configuração.
