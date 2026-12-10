import QRCode from "qrcode";

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildDemoPixPayload(params: {
  orderId: string;
  amount: number;
  merchantName?: string;
  merchantCity?: string;
  pixKey?: string;
}): string {
  const merchantName = (params.merchantName ?? "SOLIS VERAO LTDA")
    .slice(0, 25)
    .toUpperCase();
  const merchantCity = (params.merchantCity ?? "SAO PAULO")
    .slice(0, 15)
    .toUpperCase();
  const pixKey = params.pixKey ?? "pagamentos@solisverao.com.br";
  const txId = params.orderId.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "SOLISVERAO";

  const merchantAccountInfo =
    tlv("00", "br.gov.bcb.pix") +
    tlv("01", pixKey) +
    tlv("02", `Pedido ${params.orderId}`.slice(0, 35));

  const payloadWithoutCrc =
    tlv("00", "01") +
    tlv("26", merchantAccountInfo) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", params.amount.toFixed(2)) +
    tlv("58", "BR") +
    tlv("59", merchantName) +
    tlv("60", merchantCity) +
    tlv("62", tlv("05", txId)) +
    "6304";

  return payloadWithoutCrc + crc16Ccitt(payloadWithoutCrc);
}

export async function generateDemoPixPayment(params: {
  orderId: string;
  amount: number;
}): Promise<{
  qrCode: string;
  qrCodeBase64: string;
  expiresAt: string;
}> {
  const qrCode = buildDemoPixPayload(params);
  const dataUrl = await QRCode.toDataURL(qrCode, {
    width: 320,
    margin: 2,
    color: {
      dark: "#0B2545",
      light: "#FFFFFF",
    },
  });
  const qrCodeBase64 = dataUrl.replace(/^data:image\/png;base64,/, "");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  return {
    qrCode,
    qrCodeBase64,
    expiresAt,
  };
}

export function generateDemoBoletoLine(orderId: string, amount: number): string {
  const amountCents = String(Math.round(amount * 100)).padStart(10, "0");
  const numericOrder = orderId.replace(/\D/g, "").padStart(8, "0").slice(-8);
  return `34191.79001 01043.${numericOrder.slice(0, 5)}8 90001.${numericOrder.slice(3, 8)}2 1 ${amountCents}`;
}
