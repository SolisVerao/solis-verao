import type { Metadata } from "next";
import { DM_Sans, Plus_Jakarta_Sans } from "next/font/google";
import { CartProvider } from "@/context/CartContext";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Solis Verão | Natal e Réveillon Garantido — Todo o Site com 50% OFF",
  description:
    "Natal e Réveillon garantido com produtos Solis Verão! Não fique de fora: todo o site com 50% OFF + 5% no Pix e envio rápido.",
  keywords: [
    "cadeira de praia",
    "cooler térmico",
    "piscina inflável",
    "kit praia",
    "guarda-sol",
    "ventilador turbo",
    "ofertas de verão",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${plusJakarta.variable} ${dmSans.variable} scroll-smooth`}
    >
      <body className="min-h-screen bg-[#FAF7F2] text-[#0B2545] antialiased selection:bg-[#0E9AA7]/20 selection:text-[#0B2545]">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
