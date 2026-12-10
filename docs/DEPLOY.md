# Guia de Deploy: Solis Verão (Netlify + Netlify Blobs + Mercado Pago)

Este documento reúne o passo a passo completo para manter a loja **Solis Verão** no ar na **Netlify** (plano gratuito), usando **Netlify Blobs** nativo para pedidos e analytics do `/admin` (sem nenhum banco externo como Turso) e pagamentos reais via **Mercado Pago (Checkout Pro + Pix + Webhook validado)**.

---

## 1. Conectar o GitHub na Netlify e configurar variáveis de ambiente

### 1.1. Enviar alterações do seu computador para o GitHub

Sempre que fizer alterações no projeto, envie para a branch `main`:

```powershell
git push origin main
```

*(Arquivos sensíveis como `.env.local` e `.data/` estão no `.gitignore` e nunca vão para o repositório.)*

### 1.2. Configuração da Netlify (Build & Armazenamento)

1. O arquivo [netlify.toml](../netlify.toml) já configura automaticamente:
   - **Build command:** `npm run build`
   - **Node version:** `22`
   - **Publish directory:** *(em branco — a Netlify detecta o runtime SSR do Next.js 16 automaticamente).*
2. O armazenamento de **pedidos**, **desduplicação de webhooks** e **analytics do `/admin`** usa **Netlify Blobs** automaticamente quando publicado na Netlify — **não precisa criar conta externa nem cadastrar nenhuma variável de banco**.
3. No computador local (`npm.cmd run dev`), os dados ficam salvos na pasta `.data/`.

### 1.3. Variáveis de Ambiente na Netlify

No painel do seu site na Netlify: **Site configuration** -> **Environment variables** -> **Add a variable**.
Cadastre **exatamente** estas chaves (**nenhuma com prefixo `NEXT_PUBLIC_`**):

| Variável | Valor em Produção |
| :--- | :--- |
| `SITE_URL` | URL pública HTTPS do seu site (ex.: `https://solis-verao.netlify.app` ou seu domínio próprio, sem barra no final) |
| `ADMIN_PASSWORD` | Senha forte escolhida por você para entrar no `/admin` (enquanto não configurar e sem Mercado Pago ativo, a senha padrão de demonstração é `solis2026`) |
| `MP_ACCESS_TOKEN` | Access Token de **Produção** do Mercado Pago (`APP_USR-...`) |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do Webhook de Produção do Mercado Pago (ver Passo 2) |

Depois de salvar ou atualizar variáveis de ambiente na Netlify, clique em **Deploys -> Trigger deploy -> Deploy site** para que o novo deploy carregue todas as alterações.

---

## 2. Configurar Webhooks e Credenciais no Mercado Pago

Acesse **https://www.mercadopago.com.br/developers/panel/app** (*Suas integrações*) e selecione sua aplicação:

1. No menu **Webhooks -> Configurar notificações**, clique na aba **Modo de produção**:
   - **URL para produção:** `https://solis-verao.netlify.app/api/webhooks/mercadopago` *(ou seu domínio final)*
   - **Eventos recomendados:** marque **`Pagamentos`** (`payment`).
2. Clique em **Salvar** e copie o código de **Assinatura secreta** exibido na tela.
3. Cole essa assinatura em `MP_WEBHOOK_SECRET` e o Access Token de produção (`APP_USR-...`) em `MP_ACCESS_TOKEN` nas variáveis da Netlify, depois faça um redeploy.

### Modo de Teste (Opcional)

1. Para testar localmente com túnel HTTPS (**ngrok**):
   - Rode `npm.cmd run dev` na porta `3000`.
   - Em outro terminal, rode `ngrok http 3000` e coloque a URL `https://xxxx.ngrok-free.app` em `SITE_URL` no `.env.local`.
   - Cadastre `https://xxxx.ngrok-free.app/api/webhooks/mercadopago` na aba **Modo de teste** do Mercado Pago.
2. Para testar a assinatura HMAC localmente sem depender da internet, preencha `MP_WEBHOOK_SECRET` no `.env.local` e execute:

```powershell
npm.cmd run test:webhook
```

*(Deve retornar `200` para assinatura válida, `401` para assinatura inválida e `200` ignorado para eventos que não sejam `payment`.)*

---

## 3. Cadastrar Chave Pix na Conta Recebedora (Obrigatório para Pix)

1. Entre no aplicativo ou site do **Mercado Pago** com a conta recebedora (CPF ou CNPJ).
2. Vá em **Área Pix -> Minhas chaves** e certifique-se de ter **pelo menos 1 chave Pix cadastrada e ativa** (e-mail, CPF, celular ou chave aleatória).
3. Sem chave Pix ativa, a API `/v1/payments` do Mercado Pago recusa a geração do QR Code Pix.

---

## 4. Checklist de Testes Finais

1. **Painel `/admin` ativo:**
   - Acesse `https://solis-verao.netlify.app/admin` com `ADMIN_PASSWORD` (ou `solis2026` no modo demo inicial).
   - Confirme os dois selos verdes no topo: **`MP Produção`** e **`Netlify Blobs Ativo`**.
2. **Simulação do Webhook no Mercado Pago:**
   - Em *Webhooks -> Simular notificação*, selecione `payment` e envie uma notificação de teste. Deve retornar **HTTP `200`**.
3. **Teste completo com Cartão (Checkout Pro) e Pix:**
   - Faça um pedido de teste usando outro e-mail (o Mercado Pago não permite comprar na própria conta recebedora).
   - Confirme o redirecionamento para o Checkout Pro ou a exibição do QR Code Pix.
   - Após o pagamento, confirme no `/admin` que o pedido mudou para **Pago** e entrou em **Vendas Pagas** e **Faturamento Pago**.
4. **Conferência das páginas de retorno:**
   - Abrir `/checkout/sucesso?order=<UUID_PENDENTE>` deve mostrar **Pagamento em Processamento** (lendo do servidor) enquanto o pagamento não for aprovado.
