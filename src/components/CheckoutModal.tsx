"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { STORE_CONFIG } from "@/data/store";
import {
  formatBRL,
  formatCEP,
  formatCPF,
  formatPhone,
  onlyDigits,
} from "@/lib/format";
import {
  getAnalyticsIdentity,
  getOrCaptureUtmContext,
  trackEvent,
} from "@/lib/analytics-client";
import { calculateOrderTotals } from "@/lib/pricing";
import type { Order, ShippingMethodId } from "@/types/store";

interface CheckoutModalProps {
  misticPayConfigured: boolean;
}

type CheckoutStep = "details" | "payment" | "success";

async function parseJsonSafe(
  res: Response
): Promise<Record<string, unknown> | null> {
  const raw = await res.text().catch(() => "");
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function CheckoutModal({ misticPayConfigured }: CheckoutModalProps) {
  const {
    items,
    isCheckoutOpen,
    setIsCheckoutOpen,
    couponCode,
    applyCoupon,
    removeCoupon,
    shippingMethodId,
    setShippingMethodId,
    clearCart,
    addToast,
  } = useCart();

  const [step, setStep] = useState<CheckoutStep>("details");
  const [couponInput, setCouponInput] = useState("");

  // Dados do cliente
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");

  // Endereço
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [stateUf, setStateUf] = useState("");
  const [cepLoading, setCepLoading] = useState(false);

  // Estado da requisição e pedido
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!isCheckoutOpen) return;
    if (step === "success" && !activeOrder) {
      setStep("details");
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const liveSummary = useMemo(() => {
    if (items.length === 0) return null;
    try {
      return calculateOrderTotals({
        items,
        couponCode,
        shippingMethodId,
        paymentMethod: "pix",
        cep,
      });
    } catch {
      return null;
    }
  }, [items, couponCode, shippingMethodId, cep]);

  // Polling automático para Pix pendente na MisticPay
  useEffect(() => {
    if (
      !isCheckoutOpen ||
      step !== "payment" ||
      !activeOrder ||
      activeOrder.status !== "pending"
    ) {
      return;
    }
    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(activeOrder.id)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await parseJsonSafe(res);
        const orderObj = data?.order as Partial<Order> | undefined;
        const nextStatus = (data?.status || orderObj?.status) as
          | Order["status"]
          | undefined;

        if (nextStatus === "approved") {
          setActiveOrder((prev) =>
            prev
              ? {
                  ...prev,
                  status: "approved",
                  mpStatus: orderObj?.mpStatus ?? prev.mpStatus,
                  paidAt: orderObj?.paidAt ?? prev.paidAt,
                }
              : prev
          );
          setStep("success");
          clearCart();
        } else if (
          nextStatus === "rejected" ||
          nextStatus === "cancelled" ||
          nextStatus === "refunded"
        ) {
          setActiveOrder((prev) =>
            prev ? { ...prev, status: nextStatus } : prev
          );
          setErrorMsg(
            nextStatus === "refunded"
              ? "Este pagamento foi reembolsado."
              : "O pagamento Pix não foi concluído ou expirou. Gere um novo código se desejar."
          );
        }
      } catch {
        // Ignora erro transitório de polling
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [isCheckoutOpen, step, activeOrder, clearCart]);

  if (!isCheckoutOpen) return null;

  const handleClose = () => {
    setIsCheckoutOpen(false);
    setErrorMsg(null);
    if (step === "success") {
      setActiveOrder(null);
      setStep("details");
    }
  };

  const handleCepChange = async (rawValue: string) => {
    const formatted = formatCEP(rawValue);
    setCep(formatted);
    const digits = onlyDigits(formatted);
    if (digits.length === 8) {
      setCepLoading(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        const data = await res.json();
        if (!data.erro) {
          if (data.logradouro) setStreet(data.logradouro);
          if (data.bairro) setNeighborhood(data.bairro);
          if (data.localidade) setCity(data.localidade);
          if (data.uf) setStateUf(data.uf);
        }
      } catch {
        // Fallback manual silencioso se ViaCEP estiver indisponível
      } finally {
        setCepLoading(false);
      }
    }
  };

  const handleContinueToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg("Informe seu nome completo para emissão do Pix.");
      return;
    }
    const cpfDigits = onlyDigits(cpf);
    if (cpfDigits.length !== 11 && cpfDigits.length !== 14) {
      setErrorMsg("Informe um CPF (11 dígitos) ou CNPJ válido para gerar o Pix.");
      return;
    }

    setActiveOrder(null);
    trackEvent({
      eventType: "checkout_step_payment",
      value: liveSummary?.pricing.total ?? 0,
      section: "Checkout Passo 2",
    });
    setStep("payment");
  };

  const handleApplyCoupon = () => {
    if (!couponInput.trim()) return;
    if (applyCoupon(couponInput)) {
      setCouponInput("");
    }
  };

  const submitPixCheckout = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const selectedShipping =
        liveSummary?.pricing.shippingMethodId ?? shippingMethodId;
      const { visitorId, sessionId } = getAnalyticsIdentity();
      const utm = getOrCaptureUtmContext();

      trackEvent({
        eventType: "checkout_submit",
        label: "pix",
        value: liveSummary?.pricing.total ?? 0,
        section: "Checkout Pagamento",
      });

      const payload = {
        items,
        couponCode,
        shippingMethodId: selectedShipping,
        paymentMethod: "pix" as const,
        customer: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          cpf: cpf.trim(),
        },
        address: {
          cep: cep.trim(),
          street: street.trim(),
          number: number.trim(),
          complement: complement.trim(),
          neighborhood: neighborhood.trim(),
          city: city.trim(),
          state: stateUf.trim().toUpperCase(),
        },
        tracking: {
          visitorId,
          sessionId,
          utmSource: utm.utmSource,
          utmMedium: utm.utmMedium,
          utmCampaign: utm.utmCampaign,
          referrer: utm.referrer,
        },
      };

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.order) {
        throw new Error(
          (typeof data?.error === "string" && data.error) ||
            "Não foi possível gerar o Pix. Verifique seus dados e tente novamente."
        );
      }

      const createdOrder = data.order as Order;
      setActiveOrder(createdOrder);

      if (createdOrder.status === "approved") {
        setStep("success");
        clearCart();
        addToast({
          title: `Pedido ${createdOrder.id} aprovado!`,
          description: "Recebemos seu pagamento via Pix com sucesso.",
          tone: "success",
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao finalizar pedido."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const displayPricing = activeOrder?.pricing ?? liveSummary?.pricing;
  const displayItems = activeOrder?.items ?? liveSummary?.resolvedItems ?? [];

  const waReceiptUrl = activeOrder
    ? `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
        `Olá Solis Verão! Acabei de confirmar o pedido ${activeOrder.id} (${formatBRL(
          activeOrder.pricing.total
        )}) em nome de ${activeOrder.customer.name}.`
      )}`
    : "#";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/70 backdrop-blur-xs p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout Solis Verão"
      onClick={handleClose}
    >
      <div
        className="relative bg-[#FAF7F2] w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra Superior do Checkout */}
        <div className="bg-white border-b border-[#E7E1D7] px-5 sm:px-7 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#0B2545]">
                Finalizar Compra Segura via Pix
              </h2>
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span
                  className={
                    step === "details" ? "font-bold text-[#0E9AA7]" : ""
                  }
                >
                  1. Entrega
                </span>
                <span>→</span>
                <span
                  className={
                    step === "payment" ? "font-bold text-[#0E9AA7]" : ""
                  }
                >
                  2. Pix (5% OFF)
                </span>
                <span>→</span>
                <span
                  className={
                    step === "success" ? "font-bold text-[#15803D]" : ""
                  }
                >
                  3. Confirmação
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar checkout"
            className="w-9 h-9 rounded-full hover:bg-[#FAF7F2] border border-[#E2E8F0] flex items-center justify-center text-[#475569] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo Scrollável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-7">
          {displayItems.length === 0 && step !== "success" ? (
            <div className="bg-white rounded-2xl border border-[#E7E1D7] p-8 text-center space-y-3">
              <p className="font-display font-bold text-lg text-[#0B2545]">
                Seu carrinho está vazio
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="bg-[#F97316] text-white font-bold text-sm px-5 py-2.5 rounded-xl cursor-pointer"
              >
                Voltar ao catálogo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Coluna Principal */}
              <div className="lg:col-span-7 space-y-5">
                {errorMsg && (
                  <div
                    role="alert"
                    className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-2xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* PASSO 1: DADOS & ENTREGA */}
                {step === "details" && (
                  <form
                    onSubmit={handleContinueToPayment}
                    noValidate
                    className="bg-white rounded-2xl border border-[#E7E1D7] p-5 sm:p-6 space-y-5"
                  >
                    <div>
                      <h3 className="font-display font-bold text-lg text-[#0B2545]">
                        Seus dados e endereço de entrega
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          Nome Completo *
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ex: Marina Oliveira Santos"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          E-mail *
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@email.com"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          WhatsApp (com DDD) *
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) =>
                            setPhone(formatPhone(e.target.value))
                          }
                          placeholder="(11) 98765-4321"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          CPF (obrigatório para Pix e NF) *
                        </label>
                        <input
                          type="text"
                          value={cpf}
                          onChange={(e) => setCpf(formatCPF(e.target.value))}
                          placeholder="000.000.000-00"
                          maxLength={14}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          CEP *{" "}
                          {cepLoading && (
                            <span className="text-[#0E9AA7] font-normal">
                              (buscando...)
                            </span>
                          )}
                        </label>
                        <input
                          type="text"
                          value={cep}
                          onChange={(e) => handleCepChange(e.target.value)}
                          placeholder="00000-000"
                          maxLength={9}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div className="sm:col-span-2 grid grid-cols-12 gap-3">
                        <div className="col-span-8">
                          <label className="block text-xs font-bold text-[#334155] mb-1">
                            Rua / Avenida *
                          </label>
                          <input
                            type="text"
                            value={street}
                            onChange={(e) => setStreet(e.target.value)}
                            placeholder="Rua das Palmeiras"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                          />
                        </div>
                        <div className="col-span-4">
                          <label className="block text-xs font-bold text-[#334155] mb-1">
                            Número *
                          </label>
                          <input
                            type="text"
                            value={number}
                            onChange={(e) => setNumber(e.target.value)}
                            placeholder="123"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          Complemento
                        </label>
                        <input
                          type="text"
                          value={complement}
                          onChange={(e) => setComplement(e.target.value)}
                          placeholder="Apto, Bloco, Casa"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          Bairro *
                        </label>
                        <input
                          type="text"
                          value={neighborhood}
                          onChange={(e) => setNeighborhood(e.target.value)}
                          placeholder="Centro"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          Cidade *
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="São Paulo"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          UF *
                        </label>
                        <input
                          type="text"
                          maxLength={2}
                          value={stateUf}
                          onChange={(e) =>
                            setStateUf(e.target.value.toUpperCase())
                          }
                          placeholder="SP"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm uppercase focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>
                    </div>

                    {/* Opções de Frete */}
                    {liveSummary && (
                      <div className="space-y-2 pt-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                          <Truck className="w-4 h-4 text-[#0E9AA7]" />
                          Modalidade de Entrega
                        </p>
                        <div className="space-y-2">
                          {liveSummary.shippingOptions.map((opt) => {
                            const selected =
                              liveSummary.pricing.shippingMethodId === opt.id;
                            return (
                              <label
                                key={opt.id}
                                className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                  selected
                                    ? "border-[#0E9AA7] bg-[#F0FDFA]"
                                    : "border-[#E2E8F0] hover:border-[#0E9AA7]/50"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <input
                                    type="radio"
                                    name="shippingMethod"
                                    checked={selected}
                                    onChange={() =>
                                      setShippingMethodId(
                                        opt.id as ShippingMethodId
                                      )
                                    }
                                    className="accent-[#0E9AA7]"
                                  />
                                  <div>
                                    <p className="text-sm font-bold text-[#0B2545]">
                                      {opt.label}
                                    </p>
                                    <p className="text-xs text-[#64748B]">
                                      Prazo estimado: {opt.eta}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`text-sm font-bold tabular-nums ${
                                    opt.price === 0
                                      ? "text-[#15803D]"
                                      : "text-[#0B2545]"
                                  }`}
                                >
                                  {opt.price === 0
                                    ? "GRÁTIS"
                                    : formatBRL(opt.price)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold py-4 px-6 rounded-xl text-base shadow-lg shadow-[#F97316]/25 transition-all cursor-pointer"
                    >
                      <span>Ir para o Pagamento Pix</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </form>
                )}

                {/* PASSO 2: PAGAMENTO PIX VIA MISTICPAY */}
                {step === "payment" && (
                  <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStep("details");
                          setActiveOrder(null);
                          setErrorMsg(null);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569] hover:text-[#0B2545] cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Voltar para entrega
                      </button>
                      <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                        <ShieldCheck className="w-4 h-4" />
                        Pix MisticPay 100% Seguro
                      </span>
                    </div>

                    {/* Pix Sem Pedido Gerado Ainda */}
                    {!activeOrder && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl border border-[#15803D] bg-[#F0FDF4]">
                          <div className="flex items-center gap-2.5">
                            <QrCode className="w-5 h-5 text-[#15803D]" />
                            <div>
                              <p className="font-bold text-sm text-[#0B2545]">
                                Pagamento Instantâneo via Pix (MisticPay)
                              </p>
                              <p className="text-[11px] text-[#166534]">
                                Aprovação imediata • Liberação prioritária de
                                envio
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-extrabold text-[#15803D] bg-[#DCFCE7] px-2.5 py-1 rounded-full shrink-0">
                            5% OFF
                          </span>
                        </div>

                        {!misticPayConfigured && (
                          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-xs leading-relaxed">
                            <strong>MisticPay aguardando ativação:</strong>{" "}
                            cadastre as variáveis{" "}
                            <code>MISTICPAY_CLIENT_ID</code> e{" "}
                            <code>MISTICPAY_CLIENT_SECRET</code> na Netlify para
                            liberar a geração do Pix oficial.
                          </div>
                        )}

                        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 space-y-2">
                          <p className="font-display font-bold text-sm text-[#15803D]">
                            Você ganhou{" "}
                            {formatBRL(liveSummary?.pricing.pixDiscount ?? 0)} de
                            desconto pagando no Pix!
                          </p>
                          <p className="text-xs text-[#166534] leading-relaxed">
                            Gere o QR Code agora e pague pelo app do seu banco.
                            A confirmação acontece automaticamente em segundos.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={submitting || !misticPayConfigured}
                          onClick={submitPixCheckout}
                          className="w-full inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-bold py-4 px-6 rounded-xl text-base shadow-lg shadow-[#16A34A]/25 transition-all cursor-pointer"
                        >
                          {submitting ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <QrCode className="w-5 h-5" />
                          )}
                          <span>
                            {submitting
                              ? "Gerando QR Code Pix..."
                              : `Gerar Pix de ${formatBRL(
                                  liveSummary?.pricing.total ?? 0
                                )}`}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Pix Gerado — QR Code + Copia e Cola */}
                    {activeOrder && (
                      <div className="space-y-5 text-center">
                        <div className="space-y-1">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#0E9AA7]">
                            Pedido {activeOrder.id} • Aguardando Pagamento
                          </p>
                          <h3 className="font-display text-2xl font-extrabold text-[#0B2545] tabular-nums">
                            Pague {formatBRL(activeOrder.pricing.total)} via Pix
                          </h3>
                        </div>

                        {activeOrder.paymentData.qrCodeBase64 && (
                          <div className="inline-block p-4 bg-white rounded-2xl border-2 border-[#E2E8F0] shadow-sm">
                            <img
                              src={
                                activeOrder.paymentData.qrCodeBase64.startsWith(
                                  "data:"
                                )
                                  ? activeOrder.paymentData.qrCodeBase64
                                  : `data:image/png;base64,${activeOrder.paymentData.qrCodeBase64}`
                              }
                              alt="QR Code Pix"
                              className="w-52 h-52 mx-auto"
                            />
                          </div>
                        )}

                        {activeOrder.paymentData.qrCode && (
                          <div className="space-y-2 text-left">
                            <label className="block text-xs font-bold text-[#475569]">
                              Código Pix Copia e Cola:
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                readOnly
                                value={activeOrder.paymentData.qrCode}
                                className="flex-1 px-3 py-2.5 bg-[#FAF7F2] border border-[#E2E8F0] rounded-xl text-xs font-mono text-[#334155]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    activeOrder.paymentData.qrCode || ""
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0B2545] text-white rounded-xl text-xs font-bold hover:bg-[#133866] shrink-0 cursor-pointer"
                              >
                                {copiedCode ? (
                                  <>
                                    <Check className="w-4 h-4 text-[#86EFAC]" />
                                    Copiado!
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-4 h-4" />
                                    Copiar
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {activeOrder.paymentData.ticketUrl && (
                          <a
                            href={activeOrder.paymentData.ticketUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E9AA7] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Abrir QR Code em nova aba</span>
                          </a>
                        )}

                        <div className="flex items-center justify-center gap-2 text-xs text-[#64748B]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0E9AA7]" />
                          <span>
                            Verificando confirmação bancária automaticamente...
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* PASSO 3: CONFIRMAÇÃO */}
                {step === "success" && activeOrder && (
                  <div className="bg-white rounded-2xl border border-[#BBF7D0] p-6 sm:p-8 space-y-6 text-center">
                    <div className="w-16 h-16 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-9 h-9" />
                    </div>

                    <div className="space-y-2">
                      <span className="inline-block bg-[#DCFCE7] text-[#15803D] text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
                        Pagamento Aprovado
                      </span>
                      <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545]">
                        Pedido Confirmado!
                      </h3>
                      <p className="text-sm text-[#475569]">
                        Código do pedido:{" "}
                        <strong className="text-[#0B2545] text-base">
                          #{activeOrder.id}
                        </strong>
                      </p>
                    </div>

                    <div className="bg-[#FAF7F2] rounded-2xl border border-[#E7E1D7] p-4 text-left text-sm space-y-2">
                      <p className="font-bold text-[#0B2545]">
                        Entrega para {activeOrder.customer.name || "Cliente"}
                      </p>
                      <p className="text-[#475569] text-xs leading-relaxed">
                        {[
                          [
                            activeOrder.address.street,
                            activeOrder.address.number,
                          ]
                            .filter(Boolean)
                            .join(", "),
                          activeOrder.address.complement,
                          activeOrder.address.neighborhood,
                          [
                            activeOrder.address.city,
                            activeOrder.address.state,
                          ]
                            .filter(Boolean)
                            .join("/"),
                          activeOrder.address.cep
                            ? `CEP ${activeOrder.address.cep}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" • ") || "Endereço a confirmar no atendimento"}
                      </p>
                      <p className="text-xs font-semibold text-[#15803D]">
                        Modalidade: {activeOrder.pricing.shippingLabel} (
                        {activeOrder.pricing.shippingEta})
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <a
                        href={waReceiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-3.5 px-5 rounded-xl text-sm"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Enviar Comprovante no WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleClose}
                        className="flex-1 inline-flex items-center justify-center bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-5 rounded-xl text-sm cursor-pointer"
                      >
                        Continuar Comprando
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Sidebar Resumo do Pedido */}
              <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4 lg:sticky lg:top-4">
                <h3 className="font-display font-bold text-base text-[#0B2545]">
                  Resumo do Pedido ({displayItems.length}{" "}
                  {displayItems.length === 1 ? "item" : "itens"})
                </h3>

                <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                  {displayItems.map((item) => (
                    <div
                      key={`${item.productId}-${item.variantId}`}
                      className="flex items-center gap-3 text-sm"
                    >
                      <img
                        src={item.image}
                        alt={item.shortName}
                        className="w-12 h-12 rounded-xl object-cover bg-[#FAF7F2] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-xs text-[#0B2545] truncate">
                          {item.shortName}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {item.variantLabel} • Qtd: {item.quantity}
                        </p>
                      </div>
                      <span className="font-bold text-xs text-[#0B2545] tabular-nums">
                        {formatBRL(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Cupom no Checkout */}
                {step !== "success" && !activeOrder && (
                  <div className="pt-2 border-t border-[#F1ECE3]">
                    {couponCode ? (
                      <div className="flex items-center justify-between text-xs font-bold text-[#15803D] bg-[#DCFCE7] px-3 py-2 rounded-xl">
                        <span>Cupom {couponCode} ativo</span>
                        <button
                          type="button"
                          onClick={removeCoupon}
                          className="underline cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value)}
                            placeholder="Cupom (ex: NATAL10)"
                            className="w-full pl-8 pr-2 py-2 rounded-xl border border-[#E2E8F0] text-xs uppercase focus:outline-none focus:border-[#0E9AA7]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          className="px-3 py-2 bg-[#0B2545] text-white text-xs font-bold rounded-xl cursor-pointer"
                        >
                          Aplicar
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {displayPricing && (
                  <div className="space-y-2 pt-3 border-t border-[#E7E1D7] text-sm">
                    <div className="flex justify-between text-[#475569]">
                      <span>Subtotal</span>
                      <span className="tabular-nums font-semibold">
                        {formatBRL(displayPricing.subtotal)}
                      </span>
                    </div>

                    {displayPricing.couponDiscount > 0 && (
                      <div className="flex justify-between text-[#15803D] font-semibold">
                        <span>Cupom ({displayPricing.couponCode})</span>
                        <span className="tabular-nums">
                          -{formatBRL(displayPricing.couponDiscount)}
                        </span>
                      </div>
                    )}

                    {displayPricing.pixDiscount > 0 && (
                      <div className="flex justify-between text-[#15803D] font-semibold">
                        <span>Desconto Pix (-5%)</span>
                        <span className="tabular-nums">
                          -{formatBRL(displayPricing.pixDiscount)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between text-[#475569]">
                      <span>Entrega</span>
                      <span className="font-semibold text-[#15803D] tabular-nums">
                        {displayPricing.shippingCost === 0
                          ? "GRÁTIS"
                          : formatBRL(displayPricing.shippingCost)}
                      </span>
                    </div>

                    <div className="flex justify-between items-baseline pt-2 border-t border-[#E7E1D7]">
                      <span className="font-display font-extrabold text-base text-[#0B2545]">
                        Total no Pix
                      </span>
                      <div className="text-right">
                        <span className="font-display font-extrabold text-2xl text-[#0B2545] tabular-nums block">
                          {formatBRL(displayPricing.total)}
                        </span>
                        {displayPricing.totalSavings > 0 && (
                          <span className="text-[11px] font-bold text-[#15803D] tabular-nums">
                            Você economiza{" "}
                            {formatBRL(displayPricing.totalSavings)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
