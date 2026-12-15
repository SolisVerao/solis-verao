"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { STORE_CONFIG } from "@/data/store";
import { formatBRL, formatCEP, formatPhone, onlyDigits } from "@/lib/format";
import {
  getAnalyticsIdentity,
  getOrCaptureUtmContext,
  trackEvent,
} from "@/lib/analytics-client";
import { calculateOrderTotals } from "@/lib/pricing";
import type { Order, ShippingMethodId } from "@/types/store";

type CheckoutStep = "form" | "sent";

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

export function CheckoutModal() {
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

  const [step, setStep] = useState<CheckoutStep>("form");
  const [couponInput, setCouponInput] = useState("");

  // Dados essenciais e opcionais do lead
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");

  // Endereço opcional (CEP calcula frete e preenche ViaCEP)
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [stateUf, setStateUf] = useState("");
  const [cepLoading, setCepLoading] = useState(false);

  // Estado de envio
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{
    order: Order;
    whatsappUrl: string;
    whatsappMessage: string;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    if (!isCheckoutOpen) return;
    if (step === "sent" && !sentResult) {
      setStep("form");
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsCheckoutOpen(false);
        setErrorMsg(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCheckoutOpen, step, sentResult, setIsCheckoutOpen]);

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

  if (!isCheckoutOpen) return null;

  const handleClose = () => {
    setIsCheckoutOpen(false);
    setErrorMsg(null);
    if (step === "sent") {
      setSentResult(null);
      setStep("form");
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

  const handleApplyCoupon = () => {
    if (!couponInput.trim()) return;
    if (applyCoupon(couponInput)) {
      setCouponInput("");
    }
  };

  const handleSubmitWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg(
        "Informe seu nome completo para montar o resumo do pedido no WhatsApp."
      );
      return;
    }

    setSubmitting(true);
    try {
      const selectedShipping =
        liveSummary?.pricing.shippingMethodId ?? shippingMethodId;
      const { visitorId, sessionId } = getAnalyticsIdentity();
      const utm = getOrCaptureUtmContext();

      trackEvent({
        eventType: "checkout_step_payment",
        label: "whatsapp",
        value: liveSummary?.pricing.total ?? 0,
        section: "Checkout WhatsApp",
      });

      const payload = {
        items,
        couponCode,
        shippingMethodId: selectedShipping,
        notes: notes.trim(),
        customer: {
          name: name.trim(),
          phone: phone.trim(),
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
      if (!res.ok || !data?.order || typeof data.whatsappUrl !== "string") {
        throw new Error(
          (typeof data?.error === "string" && data.error) ||
            "Não foi possível montar o pedido. Tente novamente."
        );
      }

      const createdOrder = data.order as Order;
      const whatsappUrl = data.whatsappUrl;
      const whatsappMessage = String(data.whatsappMessage || "");

      trackEvent({
        eventType: "checkout_submit",
        label: "whatsapp",
        value: createdOrder.pricing.total,
        section: "Checkout WhatsApp",
      });

      setSentResult({ order: createdOrder, whatsappUrl, whatsappMessage });
      setStep("sent");

      addToast({
        title: `Pedido #${createdOrder.id} pronto!`,
        description: "Abrindo conversa no WhatsApp oficial Solis Verão.",
        tone: "success",
      });

      if (typeof window !== "undefined") {
        window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Erro ao preparar pedido para o WhatsApp."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = () => {
    if (!sentResult?.whatsappMessage) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(sentResult.whatsappMessage).catch(() => {});
    }
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2500);
  };

  const handleFinishAndClear = () => {
    clearCart();
    setSentResult(null);
    setStep("form");
    setIsCheckoutOpen(false);
  };

  const displayPricing = sentResult?.order.pricing ?? liveSummary?.pricing;
  const displayItems =
    sentResult?.order.items ?? liveSummary?.resolvedItems ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/70 backdrop-blur-xs p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Finalizar Pedido no WhatsApp"
      onClick={handleClose}
    >
      <div
        className="relative bg-[#FAF7F2] w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra Superior */}
        <div className="bg-white border-b border-[#E7E1D7] px-5 sm:px-7 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#0B2545]">
                Finalizar Pedido no WhatsApp
              </h2>
              <p className="text-xs text-[#64748B]">
                Atendimento oficial{" "}
                <strong className="text-[#15803D]">
                  {STORE_CONFIG.whatsappDisplay}
                </strong>{" "}
                • +5% OFF no Pix
              </p>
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

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-7">
          {displayItems.length === 0 && step !== "sent" ? (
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

                {step === "form" && (
                  <form
                    onSubmit={handleSubmitWhatsApp}
                    noValidate
                    className="bg-white rounded-2xl border border-[#E7E1D7] p-5 sm:p-6 space-y-5"
                  >
                    <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 text-xs sm:text-sm text-[#166534] leading-relaxed">
                      <strong>Seu carrinho já está montado!</strong> Preencha seu
                      nome (e CEP caso queira calcular frete e endereço) e
                      clique no botão verde abaixo para enviar o resumo pronto no
                      nosso WhatsApp oficial.
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          Seu Nome Completo *
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ex: Marina Oliveira Santos"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          Seu WhatsApp (opcional)
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) =>
                            setPhone(formatPhone(e.target.value))
                          }
                          placeholder="(11) 98765-4321"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#334155] mb-1">
                          CEP para Frete (opcional){" "}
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
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>

                      {(cep.length >= 8 || street) && (
                        <>
                          <div className="sm:col-span-2 grid grid-cols-12 gap-3">
                            <div className="col-span-8">
                              <label className="block text-xs font-bold text-[#334155] mb-1">
                                Rua / Avenida
                              </label>
                              <input
                                type="text"
                                value={street}
                                onChange={(e) => setStreet(e.target.value)}
                                placeholder="Rua das Palmeiras"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
                              />
                            </div>
                            <div className="col-span-4">
                              <label className="block text-xs font-bold text-[#334155] mb-1">
                                Número
                              </label>
                              <input
                                type="text"
                                value={number}
                                onChange={(e) => setNumber(e.target.value)}
                                placeholder="123"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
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
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-[#334155] mb-1">
                              Bairro
                            </label>
                            <input
                              type="text"
                              value={neighborhood}
                              onChange={(e) => setNeighborhood(e.target.value)}
                              placeholder="Centro"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-[#334155] mb-1">
                              Cidade
                            </label>
                            <input
                              type="text"
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder="São Paulo"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-[#334155] mb-1">
                              UF
                            </label>
                            <input
                              type="text"
                              maxLength={2}
                              value={stateUf}
                              onChange={(e) =>
                                setStateUf(e.target.value.toUpperCase())
                              }
                              placeholder="SP"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm uppercase focus:outline-none focus:border-[#16A34A]"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    {/* Opções de Frete */}
                    {liveSummary && (
                      <div className="space-y-2 pt-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                          <Truck className="w-4 h-4 text-[#0E9AA7]" />
                          Preferência de Entrega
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
                                    ? "border-[#16A34A] bg-[#F0FDF4]"
                                    : "border-[#E2E8F0] hover:border-[#16A34A]/50"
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
                                    className="accent-[#16A34A]"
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

                    <div>
                      <label className="block text-xs font-bold text-[#334155] mb-1">
                        Observação para o atendente (opcional)
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        maxLength={280}
                        placeholder="Ex: Quero pagar no Pix com 5% OFF / Melhor horário de entrega..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#16A34A]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2.5 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-bold py-4 px-6 rounded-xl text-base shadow-lg shadow-[#16A34A]/25 transition-all cursor-pointer"
                    >
                      {submitting ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <MessageCircle className="w-5 h-5" />
                      )}
                      <span>
                        {submitting
                          ? "Preparando pedido..."
                          : "Enviar Pedido no WhatsApp"}
                      </span>
                    </button>
                  </form>
                )}

                {step === "sent" && sentResult && (
                  <div className="bg-white rounded-2xl border border-[#BBF7D0] p-6 sm:p-7 space-y-5">
                    <div className="flex flex-col items-center text-center space-y-2.5">
                      <div className="w-14 h-14 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <span className="inline-block bg-[#DCFCE7] text-[#15803D] text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
                        Pedido #{sentResult.order.id} Pronto!
                      </span>
                      <h3 className="font-display text-2xl font-extrabold text-[#0B2545]">
                        Finalize agora no nosso WhatsApp
                      </h3>
                      <p className="text-sm text-[#475569] max-w-md">
                        Caso a janela do WhatsApp não tenha aberto sozinha,
                        toque no botão verde abaixo para enviar seu pedido para{" "}
                        <strong className="text-[#0B2545]">
                          {STORE_CONFIG.whatsappDisplay}
                        </strong>
                        .
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <a
                        href={sentResult.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-4 px-5 rounded-xl text-base shadow-lg shadow-[#16A34A]/25"
                      >
                        <MessageCircle className="w-5 h-5" />
                        <span>Abrir Conversa no WhatsApp</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>

                      <button
                        type="button"
                        onClick={handleCopyMessage}
                        className="inline-flex items-center justify-center gap-2 bg-[#FAF7F2] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[#0B2545] font-bold py-4 px-4 rounded-xl text-sm cursor-pointer"
                      >
                        {copiedMsg ? (
                          <>
                            <Check className="w-4 h-4 text-[#15803D]" />
                            <span>Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copiar Resumo</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="bg-[#FAF7F2] border border-[#E7E1D7] rounded-2xl p-4 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Prévia da mensagem do pedido:
                      </p>
                      <pre className="text-xs text-[#334155] whitespace-pre-wrap font-sans leading-relaxed max-h-52 overflow-y-auto">
                        {sentResult.whatsappMessage}
                      </pre>
                    </div>

                    <button
                      type="button"
                      onClick={handleFinishAndClear}
                      className="w-full bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-5 rounded-xl text-sm cursor-pointer"
                    >
                      Limpar Carrinho e Voltar à Loja
                    </button>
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

                {step === "form" && (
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
                            className="w-full pl-8 pr-2 py-2 rounded-xl border border-[#E2E8F0] text-xs uppercase focus:outline-none focus:border-[#16A34A]"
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
