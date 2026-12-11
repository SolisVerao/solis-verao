import { AnnouncementBar } from "@/components/AnnouncementBar";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { BenefitsSection } from "@/components/BenefitsSection";
import { CartDrawer } from "@/components/CartDrawer";
import { CatalogSection } from "@/components/CatalogSection";
import { CheckoutModal } from "@/components/CheckoutModal";
import { ComboSpotlightSection } from "@/components/ComboSpotlightSection";
import { FaqSection } from "@/components/FaqSection";
import { FinalCtaSection } from "@/components/FinalCtaSection";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HeroSection } from "@/components/HeroSection";
import { MobileStickyBar } from "@/components/MobileStickyBar";
import { ProductQuickViewModal } from "@/components/ProductQuickViewModal";
import { ReviewsSection } from "@/components/ReviewsSection";
import { ToastContainer } from "@/components/ToastContainer";
import { TrustStrip } from "@/components/TrustStrip";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";
import { getActivePaymentGateway } from "@/lib/payment-gateway";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const gateway = getActivePaymentGateway();
  const isDemoMode = gateway === "demo";
  const pixOnly = gateway === "misticpay" && !isMercadoPagoConfigured();

  return (
    <div className="min-h-screen flex flex-col">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <HeroSection />
        <TrustStrip />
        <CatalogSection />
        <ComboSpotlightSection />
        <BenefitsSection />
        <ReviewsSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />

      {/* Overlays e Fluxos de Conversão */}
      <AnalyticsTracker />
      <CartDrawer />
      <CheckoutModal isDemoMode={isDemoMode} pixOnly={pixOnly} />
      <ProductQuickViewModal />
      <MobileStickyBar />
      <ToastContainer />
    </div>
  );
}
