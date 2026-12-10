# Solis Verão — Loja de Verão (Vercel + Mercado Pago Pessoa Física)

Landing page e e-commerce de alta conversão para produtos de verão e fim de ano (**Piscinas Infláveis**, **Coolers Térmicos**, **Ventiladores**, **Kits de Praia** e **Cadeiras de Alumínio**), com checkout completo integrado ao **Mercado Pago** (Pix direto no site + Cartão parcelado/Boleto via Checkout Pro) e painel de pedidos em `/admin`.

---

## 1. Como rodar localmente

No Windows PowerShell, use `npm.cmd`:

```powershell
npm.cmd install
npm.cmd run dev
```

Acesse:
- **Loja:** `http://localhost:3000`
- **Painel de pedidos (`/admin`):** `http://localhost:3000/admin` (em modo demonstração local, a senha padrão é `solis2026`)

Cupons de teste disponíveis: `VERAO10` (10% OFF) e `FIMDEANO15` (15% OFF a partir de R$ 450).

---

## 2. Configurando o Mercado Pago (Pessoa Física — CPF)

Você **não precisa de CNPJ** para receber com Mercado Pago:

1. No app do Mercado Pago, garanta que você possui uma **chave Pix ativa**.
2. Acesse o painel [Mercado Pago Developers](https://www.mercadopago.com.br/developers) com sua conta PF.
3. Clique em **Suas integrações → Criar aplicação** (*Pagamentos online* / *Checkout Pro*).
4. Copie o **Access Token**:
   - **Testes (Sandbox):** começa com `TEST-...`
   - **Produção (dinheiro real):** começa com `APP_USR-...`

---

## 3. Como publicar de graça na Vercel

### Passo 1 — Subir o código
Suba a pasta `d:\BOLA` para um repositório no **GitHub** (ou use `npx.cmd vercel` direto no terminal).

### Passo 2 — Criar o projeto na Vercel + Banco Gratuito
1. Acesse [vercel.com](https://vercel.com), clique em **Add New → Project** e importe seu repositório.
2. Antes ou depois do primeiro deploy, no painel do projeto na Vercel clique na aba **Storage → Create Database → Upstash (Redis)** (plano gratuito). Ao conectar ao projeto, a Vercel cria automaticamente as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN` para salvar todos os pedidos de forma persistente.

### Passo 3 — Configurar Variáveis de Ambiente na Vercel
Em **Settings → Environment Variables**, adicione:

| Variável | Valor |
| :--- | :--- |
| `MERCADOPAGO_ACCESS_TOKEN` | Seu token `TEST-...` ou `APP_USR-...` |
| `ADMIN_PASSWORD` | Uma senha forte sua para acessar `/admin` |
| `NEXT_PUBLIC_APP_URL` | Sua URL da Vercel (ex.: `https://sua-loja.vercel.app`) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Seu WhatsApp (`55` + DDD + número) |

Depois de salvar as variáveis, clique em **Redeploy** na Vercel.

### Passo 4 — Ativar o Webhook do Mercado Pago
No painel da sua aplicação no Mercado Pago Developers (**Webhooks → Configurar notificações**):
- **URL de produção:** `https://sua-loja.vercel.app/api/webhooks/mercadopago`
- **Eventos:** marque **Pagamentos (`payment`)**.

Pronto: cada Pix pago confirma automaticamente no checkout do cliente e aparece como **Pago** no seu painel `https://sua-loja.vercel.app/admin` com endereço de entrega e controle de código de rastreio.
