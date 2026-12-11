# Guia de Deploy: Solis Verão (Netlify + Netlify Blobs + MisticPay)

Este documento reúne o passo a passo completo para manter a loja **Solis Verão** no ar na **Netlify** (plano gratuito), usando **Netlify Blobs** nativo para pedidos e analytics do `/admin` (sem Turso) e cobranças reais **100% Pix via MisticPay**.

---

## 1. Gerar suas credenciais na MisticPay

1. Acesse o painel da **MisticPay** e entre no menu de **API / Desenvolvedores / Credenciais**.
2. Crie uma nova chave de API marcando os escopos obrigatórios:
   - `TRANSACTION_CREATE` (para gerar os QR Codes Pix dos pedidos)
   - `TRANSACTION_READ` (para confirmar o status do pagamento automaticamente)
3. Copie e guarde:
   - **`Client ID`** (`pk_...`)
   - **`Client Secret`** (`sk_...`)

---

## 2. Cadastrar as variáveis de ambiente na Netlify

1. Entre em **https://app.netlify.com** e abra o projeto **`solis-verao`**.
2. Clique em **Manage** -> **Environment variables** (ou **Project configuration** -> **Environment variables**) -> **Add a variable**.
3. Cadastre estas variáveis (**sem prefixo `NEXT_PUBLIC_`**):

| Variável | Valor em Produção |
| :--- | :--- |
| `MISTICPAY_CLIENT_ID` | Seu **Client ID** da MisticPay (`pk_...`) |
| `MISTICPAY_CLIENT_SECRET` | Seu **Client Secret** da MisticPay (`sk_...`) |
| `SITE_URL` | `https://solis-verao.netlify.app` *(sem barra no final)* |
| `ADMIN_PASSWORD` | `solis2026` *(ou outra senha forte escolhida por você)* |
| `MISTICPAY_WEBHOOK_TOKEN` | *(Opcional)* Uma senha aleatória inventada por você para proteger o webhook |

4. Depois de salvar as variáveis, vá na aba **Deploys** -> **Trigger deploy** -> **Deploy site** para publicar com as novas chaves.

---

## 3. Configurar o Webhook na MisticPay

1. No painel da **MisticPay**, vá em **Webhooks / URLs de Notificação**.
2. Cole a URL abaixo:
   - Sem token opcional:
     `https://solis-verao.netlify.app/api/webhooks/misticpay`
   - Com `MISTICPAY_WEBHOOK_TOKEN` preenchido (ex.: `segredo123`):
     `https://solis-verao.netlify.app/api/webhooks/misticpay?token=segredo123`
3. Salve a configuração. O checkout também envia automaticamente `projectWebhook` em cada cobrança criada.

---

## 4. Testar tudo no ar

1. Acesse **`https://solis-verao.netlify.app/admin`** e entre com **`solis2026`** (ou sua `ADMIN_PASSWORD`).
2. Confirme os dois selos verdes no topo do painel:
   - **`MisticPay Pix Ativo`**
   - **`Netlify Blobs Ativo`**
3. Abra **`https://solis-verao.netlify.app`**, adicione um produto ao carrinho e gere um Pix de teste com nome e CPF válido (11 dígitos).
4. Confira o QR Code e Pix Copia e Cola gerados pela MisticPay; ao pagar, o pedido muda automaticamente para **Pago** no `/admin` e entra em **Vendas Pagas** e **Faturamento Pago**.
