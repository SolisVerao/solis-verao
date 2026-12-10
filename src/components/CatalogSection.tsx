"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { useCart } from "@/context/CartContext";
import { CATEGORIES, PRODUCTS } from "@/data/products";
import { trackEvent } from "@/lib/analytics-client";
import { calcDiscountPercent } from "@/lib/format";
import type { CategoryId } from "@/types/store";

type SortMode = "bestsellers" | "lowest_price" | "highest_discount";

export function CatalogSection() {
  const { selectedCategory, setSelectedCategory } = useCart();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("bestsellers");
  const lastTrackedSearchRef = useRef("");

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2 || trimmed === lastTrackedSearchRef.current) {
      return;
    }
    const timer = setTimeout(() => {
      lastTrackedSearchRef.current = trimmed;
      trackEvent({
        eventType: "search_query",
        label: trimmed,
        section: "Busca no Catálogo",
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryId, number> = {
      all: PRODUCTS.length,
      piscinas: 0,
      coolers: 0,
      ventiladores: 0,
      kits: 0,
      cadeiras: 0,
    };
    for (const p of PRODUCTS) {
      counts[p.category] += 1;
    }
    return counts;
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = PRODUCTS.filter((p) => {
      if (selectedCategory !== "all" && p.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });

    list = [...list].sort((a, b) => {
      if (sortMode === "lowest_price") return a.price - b.price;
      if (sortMode === "highest_discount") {
        return (
          calcDiscountPercent(b.price, b.compareAtPrice) -
          calcDiscountPercent(a.price, a.compareAtPrice)
        );
      }
      const scoreA = (a.isBestseller ? 1000 : 0) + a.reviewCount;
      const scoreB = (b.isBestseller ? 1000 : 0) + b.reviewCount;
      return scoreB - scoreA;
    });

    return list;
  }, [selectedCategory, searchQuery, sortMode]);

  const activeCategoryMeta =
    CATEGORIES.find((c) => c.id === selectedCategory) ?? CATEGORIES[0];

  return (
    <section id="catalogo" className="py-12 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Cabeçalho da Seção */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545]">
            {activeCategoryMeta.label}
          </h2>

          {/* Busca + Ordenação */}
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar cooler, cadeira, piscina..."
                aria-label="Buscar produtos no catálogo"
                className="w-full sm:w-64 pl-9 pr-8 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-sm text-[#0B2545] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0E9AA7]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0B2545] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="relative inline-flex items-center">
              <SlidersHorizontal className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Ordenar produtos"
                className="w-full sm:w-auto pl-9 pr-8 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium text-[#0B2545] focus:outline-none focus:border-[#0E9AA7] cursor-pointer"
              >
                <option value="bestsellers">Mais Vendidos</option>
                <option value="lowest_price">Menor Preço</option>
                <option value="highest_discount">Maior Desconto</option>
              </select>
            </div>
          </div>
        </div>

        {/* Abas das 5 Categorias */}
        <div
          role="tablist"
          aria-label="Filtrar por categoria"
          className="flex items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible no-scrollbar pb-1"
        >
          {CATEGORIES.map((cat) => {
            const active = cat.id === selectedCategory;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                data-category={cat.id}
                aria-selected={active}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  trackEvent({
                    eventType: "category_filter",
                    category: cat.id,
                    label: cat.label,
                    section: "Abas de Categoria",
                  });
                }}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#0B2545] text-white shadow-md"
                    : "bg-white text-[#334155] border border-[#E2E8F0] hover:border-[#0E9AA7] hover:text-[#0E9AA7]"
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#FAF7F2] text-[#64748B]"
                  }`}
                >
                  {categoryCounts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Grid de Produtos */}
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E7E1D7] p-10 text-center space-y-3">
            <p className="font-display text-lg font-bold text-[#0B2545]">
              Nenhum produto encontrado para &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="text-sm text-[#64748B]">
              Tente outro termo ou visualize toda a coleção de verão.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("all");
              }}
              className="inline-flex items-center justify-center bg-[#0B2545] text-white text-sm font-bold px-5 py-2.5 rounded-xl cursor-pointer"
            >
              Ver todos os {PRODUCTS.length} produtos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
