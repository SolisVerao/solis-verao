"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getProductById } from "@/data/products";
import { STORE_CONFIG } from "@/data/store";
import { trackEvent } from "@/lib/analytics-client";
import {
  calculateOrderTotals,
  type PricingCalculationResult,
} from "@/lib/pricing";
import type {
  CartItem,
  CategoryId,
  Product,
  ShippingMethodId,
} from "@/types/store";

const STORAGE_KEY = "solis_verao_cart_v1";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: "success" | "info" | "error";
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  summary: PricingCalculationResult | null;
  couponCode: string | null;
  couponError: string | null;
  shippingMethodId: ShippingMethodId | undefined;
  setShippingMethodId: (id: ShippingMethodId) => void;
  applyCoupon: (code: string) => boolean;
  removeCoupon: () => void;
  addItem: (
    productId: string,
    variantId?: string,
    quantity?: number,
    options?: { openCart?: boolean; silent?: boolean }
  ) => void;
  removeItem: (productId: string, variantId: string) => void;
  updateQuantity: (
    productId: string,
    variantId: string,
    quantity: number
  ) => void;
  clearCart: () => void;
  buyNow: (productId: string, variantId?: string, quantity?: number) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isCheckoutOpen: boolean;
  setIsCheckoutOpen: (open: boolean) => void;
  quickViewProduct: Product | null;
  setQuickViewProduct: (product: Product | null) => void;
  selectedCategory: CategoryId;
  setSelectedCategory: (cat: CategoryId) => void;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
  isHydrated: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [shippingMethodId, setShippingMethodId] = useState<
    ShippingMethodId | undefined
  >(undefined);
  const [isCartOpen, setIsCartOpenState] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpenState] = useState(false);
  const [quickViewProduct, setQuickViewProductState] =
    useState<Product | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("all");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  const setIsCartOpen = useCallback((open: boolean) => {
    setIsCartOpenState(open);
    if (open) {
      trackEvent({ eventType: "cart_open", section: "Carrinho" });
    }
  }, []);

  const setIsCheckoutOpen = useCallback((open: boolean) => {
    setIsCheckoutOpenState(open);
    if (open) {
      trackEvent({ eventType: "checkout_open", section: "Checkout" });
    }
  }, []);

  const setQuickViewProduct = useCallback((product: Product | null) => {
    setQuickViewProductState(product);
    if (product) {
      trackEvent({
        eventType: "product_view",
        productId: product.id,
        productName: product.shortName,
        category: product.category,
        value: product.price,
        section: "Catálogo",
      });
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  // Hidratação segura do carrinho a partir do localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) {
          const valid = parsed.items.filter(
            (i: CartItem) =>
              typeof i?.productId === "string" &&
              typeof i?.variantId === "string" &&
              typeof i?.quantity === "number" &&
              Boolean(getProductById(i.productId))
          );
          setItems(valid);
        }
        if (typeof parsed.couponCode === "string" && parsed.couponCode.trim()) {
          setCouponCode(parsed.couponCode.trim().toUpperCase());
        }
      }
    } catch {
      // Ignora erro de storage bloqueado
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ items, couponCode })
      );
    } catch {
      // Ignora erro de quota
    }
  }, [items, couponCode, isHydrated]);

  const summary = useMemo<PricingCalculationResult | null>(() => {
    if (items.length === 0) return null;
    try {
      return calculateOrderTotals({
        items,
        couponCode,
        shippingMethodId,
        paymentMethod: "pix",
        installments: 1,
      });
    } catch {
      return null;
    }
  }, [items, couponCode, shippingMethodId]);

  const couponError = useMemo(() => {
    if (!couponCode) return null;
    if (items.length === 0) return null;
    return summary?.couponError ?? null;
  }, [couponCode, items.length, summary]);

  const itemCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const addItem = useCallback(
    (
      productId: string,
      variantId?: string,
      quantity = 1,
      options?: { openCart?: boolean; silent?: boolean }
    ) => {
      const product = getProductById(productId);
      if (!product) return;
      const chosenVariant =
        product.variants.find((v) => v.id === variantId) ?? product.variants[0];
      if (!chosenVariant) return;

      setItems((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === productId && i.variantId === chosenVariant.id
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            quantity: Math.min(20, next[idx].quantity + quantity),
          };
          return next;
        }
        return [
          ...prev,
          { productId, variantId: chosenVariant.id, quantity },
        ];
      });

      if (!options?.silent) {
        trackEvent({
          eventType: "add_to_cart",
          productId,
          productName: product.shortName,
          variantLabel: chosenVariant.label,
          category: product.category,
          value: Math.max(1, product.price + chosenVariant.priceDelta) * quantity,
          section: "Catálogo",
        });
        addToast({
          title: "Adicionado ao carrinho",
          description: `${product.shortName} (${chosenVariant.label})`,
          tone: "success",
        });
      }
      if (options?.openCart) {
        setIsCartOpen(true);
      }
    },
    [addToast, setIsCartOpen]
  );

  const removeItem = useCallback((productId: string, variantId: string) => {
    setItems((prev) =>
      prev.filter(
        (i) => !(i.productId === productId && i.variantId === variantId)
      )
    );
  }, []);

  const updateQuantity = useCallback(
    (productId: string, variantId: string, quantity: number) => {
      if (quantity <= 0) {
        removeItem(productId, variantId);
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.productId === productId && i.variantId === variantId
            ? { ...i, quantity: Math.min(20, quantity) }
            : i
        )
      );
    },
    [removeItem]
  );

  const clearCart = useCallback(() => {
    setItems([]);
    setCouponCode(null);
    setShippingMethodId(undefined);
  }, []);

  const buyNow = useCallback(
    (productId: string, variantId?: string, quantity = 1) => {
      const product = getProductById(productId);
      if (!product) return;
      const chosenVariant =
        product.variants.find((v) => v.id === variantId) ?? product.variants[0];
      if (!chosenVariant) return;

      setItems((prev) => {
        const exists = prev.some(
          (i) => i.productId === productId && i.variantId === chosenVariant.id
        );
        if (exists) return prev;
        return [
          ...prev,
          { productId, variantId: chosenVariant.id, quantity },
        ];
      });

      setQuickViewProductState(null);
      setIsCartOpenState(false);
      trackEvent({
        eventType: "product_buy_now_click",
        productId,
        productName: product.shortName,
        variantLabel: chosenVariant.label,
        category: product.category,
        value: Math.max(1, product.price + chosenVariant.priceDelta) * quantity,
        section: "Catálogo",
      });
      setIsCheckoutOpen(true);
    },
    [setIsCheckoutOpen]
  );

  const applyCoupon = useCallback(
    (code: string) => {
      const clean = code.trim().toUpperCase();
      if (!clean) return false;
      if (items.length > 0) {
        const check = calculateOrderTotals({
          items,
          couponCode: clean,
          paymentMethod: "pix",
        });
        if (check.couponError) {
          addToast({
            title: "Atenção ao cupom",
            description: check.couponError,
            tone: "error",
          });
          return false;
        }
      }
      setCouponCode(clean);
      trackEvent({
        eventType: "coupon_apply",
        label: clean,
        section: "Cupom",
      });
      addToast({
        title: `Cupom ${clean} aplicado!`,
        description: "Desconto calculado automaticamente no seu pedido.",
        tone: "success",
      });
      return true;
    },
    [items, addToast]
  );

  const removeCoupon = useCallback(() => {
    setCouponCode(null);
  }, []);

  const value: CartContextValue = {
    items,
    itemCount,
    summary,
    couponCode,
    couponError,
    shippingMethodId,
    setShippingMethodId,
    applyCoupon,
    removeCoupon,
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    buyNow,
    isCartOpen,
    setIsCartOpen,
    isCheckoutOpen,
    setIsCheckoutOpen,
    quickViewProduct,
    setQuickViewProduct,
    selectedCategory,
    setSelectedCategory,
    toasts,
    addToast,
    dismissToast,
    isHydrated,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart deve ser usado dentro de CartProvider");
  }
  return ctx;
}

export { STORE_CONFIG };
