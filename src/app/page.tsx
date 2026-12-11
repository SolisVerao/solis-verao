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
import { isMisticPayConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const misticPayConfigured = isMisticPayConfigured();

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
      <CheckoutModal misticPayConfigured={misticPayConfigured} />
      <ProductQuickViewModal />
      <MobileStickyBar />
      <ToastContainer />
    </div>
  );
}
