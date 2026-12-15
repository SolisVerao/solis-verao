# Guia de Operação & Deploy: Solis Verão (Netlify + WhatsApp Oficial)

A loja **Solis Verão** funciona em arquitetura leve **100% na Netlify**:
- **Vitrine + Carrinho + Finalização no WhatsApp Oficial:** `+55 11 96440-9573`
- **Banco nativo:** **Netlify Blobs** (grava cliques, UTMs e pedidos enviados para o WhatsApp no `/admin`, sem precisar de banco externo nem chaves de gateway).

---

## 1. Variáveis de Ambiente na Netlify

Em **https://app.netlify.com** -> projeto **`solis-verao`** -> **Manage / Project configuration** -> **Environment variables**:

| Variável | Valor |
| :--- | :--- |
| `SITE_URL` | `https://solis-verao.netlify.app` |
| `ADMIN_PASSWORD` | `solis2026` *(ou outra senha forte escolhida por você)* |

*(Se remover variáveis antigas de gateways anteriores e atualizar qualquer variável, clique em **Deploys -> Trigger deploy -> Deploy site**).*

---

## 2. Como funciona o fluxo do cliente e do painel `/admin`

1. O visitante escolhe os produtos e variantes, adiciona ao **Carrinho** e clica em **Finalizar Pedido no WhatsApp** (ou direto no botão verde **WhatsApp** de qualquer produto).
2. Ao preencher nome (e CEP opcional) e clicar em **Enviar Pedido no WhatsApp**, o site:
   - Gera o código do pedido (`#SV-XXXXXX`) e salva no `/admin` (aba **Pedidos & Envios**).
   - Abre o WhatsApp oficial **`(11) 96440-9573`** já com a mensagem formatada contendo itens, cupom, desconto de 5% no Pix e total.
3. Assim que o cliente concluir o pagamento com você no WhatsApp, entre em **`https://solis-verao.netlify.app/admin`** (`solis2026`), abra **Pedidos & Envios** e clique em **Confirmar Pago** para contabilizar automaticamente em **Vendas Pagas** e **Faturamento Pago**.
