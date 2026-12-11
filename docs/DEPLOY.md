# Guia de Deploy: Solis Verão (Netlify + Netlify Blobs + MisticPay / Mercado Pago)

Este documento reúne o passo a passo completo para manter a loja **Solis Verão** no ar na **Netlify** (plano gratuito), usando **Netlify Blobs** nativo para pedidos e analytics do `/admin` (sem nenhum banco externo como Turso) e pagamentos reais via **MisticPay (Pix instantâneo)** e/ou **Mercado Pago**.

---

## 1. Conectar o GitHub na Netlify e configurar variáveis de ambiente

### 1.1. Enviar alterações do seu computador para o GitHub

Sempre que fizer alterações no projeto, envie para a branch `main`:

```powershell
git push origin main
```

*(Arquivos sensíveis como `.env.local`, `.data/` e `/criativos/` estão no `.gitignore` e nunca vão para o repositório.)*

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

#### Variáveis Gerais + Gateway Principal MisticPay (Pix Instantâneo)

| Variável | Valor em Produção |
| :--- | :--- |
| `SITE_URL` | `https://solis-verao.netlify.app` *(ou seu domínio HTTPS final, sem barra no final)* |
| `ADMIN_PASSWORD` | `solis2026` *(ou outra senha forte escolhida por você para entrar no `/admin`)* |
| `MISTICPAY_CLIENT_ID` | Seu **Client ID** gerado no painel da MisticPay (`pk_...` com permissões `TRANSACTION_CREATE` e `TRANSACTION_READ`) |
| `MISTICPAY_CLIENT_SECRET` | Seu **Client Secret** gerado no painel da MisticPay (`sk_...`) |
| `MISTICPAY_WEBHOOK_TOKEN` | *(Opcional)* Token secreto inventado por você para autenticar os webhooks da MisticPay |

> **Observação:** quando `MISTICPAY_CLIENT_ID` e `MISTICPAY_CLIENT_SECRET` estiverem preenchidos sem Mercado Pago, o checkout ativa o modo **Pix exclusivo com 5% OFF e aprovação imediata** via `https://api.misticpay.com`. Se você também cadastrar `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET`, o Pix continua indo pela MisticPay e Cartão/Boleto passam a usar Checkout Pro do Mercado Pago.

#### Variáveis Opcionais do Mercado Pago (apenas se quiser Cartão/Boleto além do Pix MisticPay)

| Variável | Valor em Produção |
| :--- | :--- |
| `MP_ACCESS_TOKEN` | Access Token de **Produção** do Mercado Pago (`APP_USR-...`) |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do Webhook de Produção do Mercado Pago |

Depois de salvar ou atualizar variáveis de ambiente na Netlify, clique em **Deploys -> Trigger deploy -> Deploy site** para que o novo deploy carregue todas as alterações.

---

## 2. Configurar Webhook na MisticPay

1. Acesse o painel da **MisticPay** e gere suas credenciais de API (Client ID + Client Secret) com os escopos:
   - `TRANSACTION_CREATE`
   - `TRANSACTION_READ`
2. Na seção de **Webhooks / Notificações** da MisticPay, configure a URL de callback:
   - Se você **não** usar `MISTICPAY_WEBHOOK_TOKEN`:
     `https://solis-verao.netlify.app/api/webhooks/misticpay`
   - Se você **configurar** `MISTICPAY_WEBHOOK_TOKEN` (ex.: `meu_token_seguro`):
     `https://solis-verao.netlify.app/api/webhooks/misticpay?token=meu_token_seguro`
3. Cada cobrança Pix criada pelo site também já envia `projectWebhook` automaticamente no payload para `/api/webhooks/misticpay`.

---

## 3. Configurar Webhooks no Mercado Pago (Opcional)

Caso use Mercado Pago em paralelo para Cartão/Boleto:

1. Acesse **https://www.mercadopago.com.br/developers/panel/app** (*Suas integrações*) -> **Webhooks -> Configurar notificações**.
2. Em **Modo de produção**, informe `https://solis-verao.netlify.app/api/webhooks/mercadopago` e marque **`Pagamentos`** (`payment`).
3. Copie a **Assinatura secreta** para `MP_WEBHOOK_SECRET` e o Access Token (`APP_USR-...`) para `MP_ACCESS_TOKEN`.

---

## 4. Checklist de Testes Finais

1. **Painel `/admin` ativo:**
   - Acesse `https://solis-verao.netlify.app/admin` com `solis2026` (ou sua `ADMIN_PASSWORD`).
   - Confirme os dois selos verdes no topo: **`MisticPay Pix`** e **`Netlify Blobs Ativo`**.
2. **Teste de Pix real com valor baixo:**
   - Gere um Pix no checkout usando nome completo e CPF válido (11 dígitos).
   - Confirme a exibição do **QR Code** e **Pix Copia e Cola**.
   - Efetue o pagamento e confirme que:
     - O webhook `/api/webhooks/misticpay` atualiza o pedido para **Pago** automaticamente.
     - Mesmo se você abrir `/checkout/sucesso?order=<UUID>` antes do webhook, `/api/orders/[id]` consulta `/api/transactions/check` na MisticPay e atualiza automaticamente.
     - No `/admin`, o pedido aparece como **Pago** e soma em **Vendas Pagas** e **Faturamento Pago**.
