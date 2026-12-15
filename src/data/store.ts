import type { CouponDefinition, FaqItem, ReviewItem } from "@/types/store";

export const STORE_CONFIG = {
  brandName: "Solis Verão",
  legalName: "Solis Praia & Verão Comércio Ltda.",
  cnpj: "48.392.104/0001-72",
  slogan: "Aproveite o verão com mais conforto, praticidade e diversão!",
  supportEmail: "atendimento@solisverao.com.br",
  whatsappNumber: "5511964409573",
  whatsappDisplay: "(11) 96440-9573",
  freeShippingThreshold: 199,
  pixDiscountRate: 0.05,
  maxInterestFreeInstallments: 6,
  maxInstallments: 12,
  monthlyInterestRate: 0.0199,
};

export const COUPONS: Record<string, CouponDefinition> = {
  NATAL10: {
    code: "NATAL10",
    discountRate: 0.1,
    minSubtotal: 0,
    description: "10% OFF extra na Promoção de Natal",
  },
  VERAO10: {
    code: "VERAO10",
    discountRate: 0.1,
    minSubtotal: 0,
    description: "10% OFF extra em todo o pedido",
  },
  FIMDEANO15: {
    code: "FIMDEANO15",
    discountRate: 0.15,
    minSubtotal: 250,
    description: "15% OFF em pedidos a partir de R$ 250,00",
  },
};

export const REVIEWS: ReviewItem[] = [
  {
    id: "rev-1",
    author: "Mariana Costa",
    location: "Santos, SP",
    productName: "Kit Praia Completo Solis",
    rating: 5,
    dateLabel: "Há 2 dias",
    comment:
      "Chegou em 3 dias antes da nossa viagem de Réveillon! O guarda-sol realmente segura o calor e as cadeiras em alumínio são super leves para carregar até a areia.",
    verified: true,
  },
  {
    id: "rev-2",
    author: "Rafael Oliveira",
    location: "Florianópolis, SC",
    productName: "Cooler Térmico Grande 45L",
    rating: 5,
    dateLabel: "Há 4 dias",
    comment:
      "Coloquei gelo às 8h da manhã e no outro dia ainda tinha bebida trincando. O dreno lateral facilita muito e cabe muita coisa.",
    verified: true,
  },
  {
    id: "rev-3",
    author: "Camila & Thiago Mendes",
    location: "Niterói, RJ",
    productName: "Piscina Inflável Familiar Grande 2.400L",
    rating: 5,
    dateLabel: "Há 1 semana",
    comment:
      "As crianças não saem de dentro! Material muito mais grosso que as piscinas comuns de mercado e encheu rapidinho no quintal.",
    verified: true,
  },
  {
    id: "rev-4",
    author: "Eduardo Henrique",
    location: "Salvador, BA",
    productName: "Cadeira Dobrável com Cooler Integrado",
    rating: 5,
    dateLabel: "Há 5 dias",
    comment:
      "Sucesso total na praia! Deixo minhas latinhas bem no braço da cadeira sem precisar levantar toda hora. Muito firme mesmo na areia fofa.",
    verified: true,
  },
  {
    id: "rev-5",
    author: "Patrícia Albuquerque",
    location: "Recife, PE",
    productName: "Ventilador Turbo 50cm Ultra Vento",
    rating: 5,
    dateLabel: "Há 6 dias",
    comment:
      "O calor aqui estava insuportável e esse turbo refrescou a sala inteira na hora. Chegou bem embalado e paguei no Pix com desconto.",
    verified: true,
  },
  {
    id: "rev-6",
    author: "Lucas Ferreira",
    location: "Belo Horizonte, MG",
    productName: "Cadeira de Praia Reclinável 8 Posições",
    rating: 5,
    dateLabel: "Há 2 semanas",
    comment:
      "Comprei o kit com 2 unidades pra levar pra Cabo Frio. A inclinação até 180 graus é ótima para pegar sol e não enferrujou nada depois de 10 dias na maresia.",
    verified: true,
  },
];

export const FAQS: FaqItem[] = [
  {
    id: "faq-entrega",
    question: "Qual o prazo de entrega para o fim de ano?",
    answer:
      "Todos os produtos estão em estoque nacional. Pedidos aprovados até 15h são enviados no mesmo dia útil com rastreio.",
  },
  {
    id: "faq-maresia",
    question: "As cadeiras e o guarda-sol enferrujam na praia?",
    answer:
      "Não. A estrutura é 100% em alumínio anticorrosivo, feita para resistir à maresia e água salgada.",
  },
  {
    id: "faq-pagamento",
    question: "Como funciona a finalização e o pagamento?",
    answer:
      "Você escolhe os produtos no carrinho e finaliza direto no nosso WhatsApp oficial (11) 96440-9573 com um atendente, garantindo 5% OFF extra no Pix e confirmação rápida.",
  },
  {
    id: "faq-frete",
    question: "Como funciona o Frete Grátis e as trocas?",
    answer:
      "Pedidos a partir de R$ 199 ou kits selecionados têm Frete Grátis. Você tem 7 dias para devolução sem custo após o recebimento.",
  },
];
