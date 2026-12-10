# Guia de Deploy: Solis Verão (Netlify + Turso + Mercado Pago)

Este documento reúne o passo a passo completo que você precisa executar manualmente para colocar a loja **Solis Verão** em produção gratuita na **Netlify**, com banco **Turso (libSQL/SQLite)** e pagamentos reais via **Mercado Pago (Checkout Pro + Pix + Webhook validado)**.

> O projeto existente na Cloudflare Workers + D1 (`bola-db`) **não foi apagado** e segue preservado como backup enquanto você conclui esta migração na branch `migrate-netlify-turso`.

---

## 1. Criar o banco no Turso e migrar os dados do Cloudflare D1

### 1.1. Instalar a CLI do Turso e autenticar

No Windows PowerShell (ou WSL/macOS/Linux):

```powershell
# No WSL / Linux / macOS:
curl -sSfL https://get.tur.so/install.sh | bash

# Em seguida faça login na sua conta Turso:
turso auth login
```

### 1.2. Criar o banco e gerar URL + Token

```powershell
# 1) Escolha a região mais próxima (ex.: gru = São Paulo)
turso db create solis-verao --location gru

# 2) Copie a URL libSQL (guarde para TURSO_DATABASE_URL)
turso db show solis-verao --url

# 3) Crie o token de autenticação (guarde para TURSO_AUTH_TOKEN)
turso db tokens create solis-verao
```

### 1.3. Aplicar o schema no Turso (`scripts/migrate.ts`)

Coloque temporariamente `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` no seu `.env.local` (ou passe via ambiente no terminal) e execute o script idempotente:

```powershell
npx.cmd tsx scripts/migrate.ts
# ou:
npm.cmd run db:migrate
```

Ele cria as tabelas `orders`, `analytics_events` e `payment_events` com todos os índices necessários.

### 1.4. Exportar dados existentes do Cloudflare D1 (backup) e importar no Turso

Se quiser trazer os pedidos e eventos que já existem no D1 (`bola-db`) para o Turso:

```powershell
# 1) Exporte o banco remoto do Cloudflare D1 para arquivo SQL
npx.cmd wrangler@latest d1 export bola-db --remote --output=d1-dump.sql
```

> **Atenção antes de importar:** dumps gerados pelo `wrangler d1 export` contêm declarações internas do SQLite/Cloudflare (`_cf_KV`, `_cf_METADATA`, `PRAGMA defer_foreign_keys`, `sqlite_sequence`, `CREATE TABLE` antigos etc.) que podem gerar erro no Turso se rodadas diretamente.

Limpe o arquivo para manter apenas os `INSERT`s das suas tabelas (`orders` e `analytics_events`):

```powershell
# 2) Filtra apenas os INSERTS das tabelas da loja em um dump limpo (PowerShell)
Get-Content d1-dump.sql |
  Where-Object { $_ -match '^INSERT INTO "?(orders|analytics_events)"?\b' } |
  Set-Content -Encoding UTF8 d1-dump-clean.sql

# Se quiser evitar erro de IDs repetidos, troque INSERT INTO por INSERT OR IGNORE INTO:
(Get-Content d1-dump-clean.sql -Raw) -replace 'INSERT INTO ', 'INSERT OR IGNORE INTO ' |
  Set-Content -Encoding UTF8 d1-dump-clean.sql

# 3) Importe no Turso (via WSL/Turso CLI):
turso db shell solis-verao < d1-dump-clean.sql

# 4) Rode novamente a migração para garantir as novas colunas na tabela orders:
npm.cmd run db:migrate
```

*(Após conferir a importação, apague `d1-dump.sql` e `d1-dump-clean.sql` do disco para não deixar dados de clientes no projeto.)*

---

## 2. Publicar o repositório no GitHub e criar o site na Netlify

### 2.1. Enviar o código para o GitHub

Crie um repositório privado no GitHub e envie sua branch (`migrate-netlify-turso`, ou faça merge na `main` antes):

```powershell
git remote add origin https://github.com/SEU-USUARIO/SEU-REPO.git
git push -u origin migrate-netlify-turso
# Opcional: para publicar a partir da main:
git checkout main
git merge migrate-netlify-turso
git push -u origin main
```

> Verifique antes com `git status`: `.env.local`, `local.db` e `data/*.json` estão no `.gitignore` e **nunca** entram no repositório.

### 2.2. Conectar na Netlify (Plano Gratuito)

1. Acesse **https://app.netlify.com** e clique em **Add new site** -> **Import an existing project** -> **GitHub**.
2. Selecione seu repositório e a branch publicada (`main` ou `migrate-netlify-turso`).
3. O arquivo [netlify.toml](../netlify.toml) já configura automaticamente:
   - **Build command:** `npm run build`
   - **Node version:** `22`
   - **Publish directory:** *(em branco — não preencha manualmente, pois a Netlify detecta o runtime SSR do Next.js 16 automaticamente).*

### 2.3. Cadastrar Variáveis de Ambiente na Netlify

No painel do seu site na Netlify: **Site configuration** -> **Environment variables** -> **Add a variable**.
Cadastre **exatamente** estas chaves (**nenhuma com prefixo `NEXT_PUBLIC_`**):

| Variável | Valor em Produção |
| :--- | :--- |
| `MP_ACCESS_TOKEN` | Access Token de **Produção** do Mercado Pago (`APP_USR-...`) |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do Webhook de Produção do Mercado Pago (ver Passo 3) |
| `SITE_URL` | URL final HTTPS do seu site na Netlify, sem barra no fim (ex.: `https://solis-verao.netlify.app` ou seu domínio `.com.br`) |
| `TURSO_DATABASE_URL` | URL `libsql://...turso.io` obtida no passo `turso db show` |
| `TURSO_AUTH_TOKEN` | Token JWT gerado no passo `turso db tokens create` |
| `ADMIN_PASSWORD` | Senha forte escolhida por você para entrar no `/admin` |

Depois de salvar ou atualizar variáveis de ambiente na Netlify, clique em **Deploys -> Trigger deploy -> Deploy site** para que o novo deploy carregue todas as variáveis.

---

## 3. Configurar Webhooks e Credenciais no Mercado Pago

Acesse **https://www.mercadopago.com.br/developers/panel/app** (*Suas integrações*) e selecione sua aplicação:

### 3.1. Cadastrar Chave Pix na Conta Recebedora (Obrigatório para Pix)

1. Entre no aplicativo ou site do **Mercado Pago** com a conta recebedora (CPF ou CNPJ).
2. Vá em **Área Pix -> Minhas chaves** e certifique-se de ter **pelo menos 1 chave Pix cadastrada e ativa** (e-mail, CPF, celular ou chave aleatória).
3. Sem chave Pix ativa, a API `/v1/payments` do Mercado Pago recusa a geração do QR Code Pix.

### 3.2. Configurar Webhook de PRODUÇÃO

1. No painel da sua aplicação em *Suas integrações*, abra **Webhooks -> Configurar notificações**.
2. Clique na aba **Modo de produção**:
   - **URL para produção:** `https://SEU-SITE.netlify.app/api/webhooks/mercadopago`
   - **Eventos recomendados:** marque **`Pagamentos`** (`payment`).
3. Clique em **Salvar** e copie o código de **Assinatura secreta** exibido na tela.
4. Cole essa assinatura secreta em `MP_WEBHOOK_SECRET` nas variáveis de ambiente da Netlify e faça um redeploy.
5. Em **Credenciais de produção**, copie o **Access Token** (`APP_USR-...`) e coloque em `MP_ACCESS_TOKEN` na Netlify.

### 3.3. Configurar Webhook de TESTE (Sandbox / Homologação Local)

1. No mesmo menu **Webhooks -> Configurar notificações**, use a aba **Modo de teste**:
   - Se for testar em um deploy de preview da Netlify, informe `https://PREVIEW--SEU-SITE.netlify.app/api/webhooks/mercadopago`.
   - Se for testar no seu computador local com túnel HTTPS (**ngrok**):
     1. Rode `npm.cmd run dev` localmente na porta `3000`.
     2. Em outro terminal, rode `ngrok http 3000` e copie a URL `https://xxxx.ngrok-free.app`.
     3. Coloque essa URL em `SITE_URL` no `.env.local` (reinicie o servidor) e cadastre `https://xxxx.ngrok-free.app/api/webhooks/mercadopago` no **Modo de teste** do Mercado Pago.
2. Para testar localmente a assinatura HMAC sem depender da internet, preencha `MP_WEBHOOK_SECRET` no `.env.local` e execute:

```powershell
npm.cmd run test:webhook
```

*(Deve retornar `200` para assinatura válida, `401` para assinatura inválida e `200` ignorado para evento que não seja `payment`.)*

---

## 4. Checklist de Testes Finais (Antes de Liberar Tráfego Pago)

1. **Painel `/admin` ativo em produção:**
   - Acesse `https://SEU-SITE.netlify.app/admin` com `ADMIN_PASSWORD`.
   - Confirme os dois selos verdes no topo: **`MP Produção`** e **`Turso Ativo`**.
2. **Simulação do Webhook no Mercado Pago:**
   - No painel do Mercado Pago (*Webhooks -> Simular notificação*), selecione o evento `payment` e clique em **Enviar notificação de teste**.
   - A resposta deve voltar **HTTP `200`** mesmo com o ID fictício enviado pela simulação.
3. **Teste completo com Cartão (Checkout Pro):**
   - Use **Credenciais de teste** (`TEST-...`) temporariamente ou faça uma compra real de teste com outro e-mail (o Mercado Pago bloqueia comprar na própria conta recebedora).
   - Confirme que o navegador redireciona para o **Checkout Pro** oficial, conclui o pagamento e retorna para `/checkout/sucesso?order=<UUID>`.
4. **Teste completo com Pix:**
   - Gere um Pix no checkout usando um e-mail de comprador diferente do e-mail da sua conta Mercado Pago.
   - Confirme que aparecem **QR Code**, **Copia e Cola** e **Abrir QR Code no site do Mercado Pago**.
   - Efetue o pagamento (ou teste em sandbox) e confira que:
     - O webhook recebe o POST autenticado (status `200`).
     - A tabela `orders` atualiza automaticamente para `approved` (`mp_payment_id`, `mp_status = 'approved'`, `paid_at` preenchidos).
     - Mesmo se você abrir `/checkout/sucesso?order=<UUID>` antes do webhook, a rota `/api/orders/[id]` consulta `/v1/payments/search` (limitado a 1x a cada 10s por pedido) e atualiza sozinha.
     - No `/admin`, o pedido aparece em **Pedidos & Envios** como **Pago** e entra em **Vendas Pagas** e **Faturamento Pago**.
5. **Conferência de segurança das páginas de retorno:**
   - Abra manualmente `/checkout/sucesso?order=<UUID_DE_PEDIDO_PENDENTE>` no navegador: a página deve exibir **Pagamento em Processamento** (lendo do servidor), e **nunca** "Pagamento Aprovado".
