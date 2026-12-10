"use client";

import { useState } from "react";
import { formatBRL } from "@/lib/format";
import type {
  BreakdownRow,
  FunnelStep,
  TimelineBucket,
} from "@/types/analytics";

export function TimelineChart({ data }: { data: TimelineBucket[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7E1D7] p-6 text-center text-sm text-[#64748B]">
        Sem dados temporais para este período ainda.
      </div>
    );
  }

  const maxTraffic = Math.max(
    1,
    ...data.map((d) => Math.max(d.clicks, d.pageviews))
  );
  const maxRevenue = Math.max(1, ...data.map((d) => d.revenue));

  const chartW = 720;
  const chartH = 220;
  const padL = 10;
  const padR = 10;
  const padT = 18;
  const padB = 26;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const slotW = innerW / data.length;
  const barW = Math.max(4, Math.min(18, slotW * 0.34));

  const revenuePoints = data
    .map((d, i) => {
      const x = padL + i * slotW + slotW / 2;
      const y = padT + innerH - (d.revenue / maxRevenue) * (innerH * 0.85);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-base text-[#0B2545]">
            Evolução de Visitas, Cliques &amp; Receita
          </h3>
          <p className="text-xs text-[#64748B]">
            Passe o mouse sobre as barras para ver detalhes por período
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" />
            Pageviews
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#0E9AA7]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0E9AA7]" />
            Cliques
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#F97316]">
            <span className="w-3 h-0.5 bg-[#F97316]" />
            Receita
          </span>
        </div>
      </div>

      {/* Tooltip bar fixa para evitar overflow */}
      <div className="min-h-[28px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#E7E1D7] flex flex-wrap items-center justify-between gap-2 text-xs">
        {activePoint ? (
          <>
            <span className="font-bold text-[#0B2545]">
              Período: {activePoint.label}
            </span>
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              <span>
                Visitas: <strong>{activePoint.pageviews}</strong>
              </span>
              <span className="text-[#0E9AA7]">
                Cliques: <strong>{activePoint.clicks}</strong>
              </span>
              <span>
                Checkouts: <strong>{activePoint.checkouts}</strong>
              </span>
              <span className="text-[#15803D]">
                Pagos: <strong>{activePoint.orders}</strong> (
                {formatBRL(activePoint.revenue)})
              </span>
            </div>
          </>
        ) : (
          <span className="text-[#64748B]">
            Passe o cursor sobre qualquer coluna do gráfico para inspecionar.
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="w-full min-w-[520px] h-56 select-none"
          role="img"
          aria-label="Gráfico de visitas, cliques e receita"
        >
          {/* Linhas de grade */}
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + innerH * (1 - frac);
            return (
              <line
                key={frac}
                x1={padL}
                x2={chartW - padR}
                y1={y}
                y2={y}
                stroke="#F1ECE3"
                strokeWidth="1"
              />
            );
          })}

          {/* Barras */}
          {data.map((d, i) => {
            const centerX = padL + i * slotW + slotW / 2;
            const pvH = (d.pageviews / maxTraffic) * innerH;
            const clkH = (d.clicks / maxTraffic) * innerH;
            const isHovered = hoverIdx === i;

            return (
              <g
                key={d.key}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padL + i * slotW}
                  y={padT}
                  width={slotW}
                  height={innerH}
                  fill={isHovered ? "#FAF7F2" : "transparent"}
                />
                {/* Barra Pageviews */}
                <rect
                  x={centerX - barW - 1}
                  y={padT + innerH - pvH}
                  width={barW}
                  height={Math.max(1, pvH)}
                  rx={3}
                  fill={isHovered ? "#94A3B8" : "#CBD5E1"}
                />
                {/* Barra Cliques */}
                <rect
                  x={centerX + 1}
                  y={padT + innerH - clkH}
                  width={barW}
                  height={Math.max(1, clkH)}
                  rx={3}
                  fill={isHovered ? "#0B2545" : "#0E9AA7"}
                />
                {/* Rótulo X a cada passo legível */}
                {(data.length <= 14 || i % 2 === 0) && (
                  <text
                    x={centerX}
                    y={chartH - 7}
                    textAnchor="middle"
                    className="fill-[#64748B] text-[9px] font-medium"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Linha de Receita */}
          {data.length > 1 && data.some((d) => d.revenue > 0) && (
            <polyline
              fill="none"
              stroke="#F97316"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={revenuePoints}
              className="pointer-events-none"
            />
          )}
          {data.map((d, i) => {
            if (d.revenue <= 0) return null;
            const x = padL + i * slotW + slotW / 2;
            const y = padT + innerH - (d.revenue / maxRevenue) * (innerH * 0.85);
            return (
              <circle
                key={`pt-${d.key}`}
                cx={x}
                cy={y}
                r={hoverIdx === i ? 4.5 : 3}
                fill="#F97316"
                stroke="#FFFFFF"
                strokeWidth="1.5"
                className="pointer-events-none"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ConversionFunnelChart({ steps }: { steps: FunnelStep[] }) {
  const maxCount = Math.max(1, ...steps.map((s) => s.count));

  return (
    <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
      <div>
        <h3 className="font-display font-bold text-base text-[#0B2545]">
          Funil de Conversão Completo
        </h3>
        <p className="text-xs text-[#64748B]">
          Acompanhe onde o lead avança ou abandona até a compra paga
        </p>
      </div>

      <div className="space-y-3">
        {steps.map((step, idx) => {
          const widthPct = Math.max(
            step.count > 0 ? 6 : 0,
            Math.round((step.count / maxCount) * 100)
          );
          const barColors = [
            "bg-[#0B2545]",
            "bg-[#0E9AA7]",
            "bg-[#0284C7]",
            "bg-[#F59E0B]",
            "bg-[#F97316]",
            "bg-[#EA580C]",
            "bg-[#15803D]",
          ];

          return (
            <div key={step.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0B2545]">
                  {idx + 1}. {step.label}
                </span>
                <div className="flex items-center gap-2 tabular-nums">
                  <strong className="text-sm text-[#0B2545]">{step.count}</strong>
                  <span className="text-[#64748B]">({step.percentOfStart}%)</span>
                  {idx > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FAF7F2] border border-[#E7E1D7] text-[#475569]">
                      {step.stepRate}% da etapa ant.
                    </span>
                  )}
                </div>
              </div>
              <div className="h-3 w-full bg-[#FAF7F2] rounded-full overflow-hidden border border-[#F1ECE3]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    barColors[idx] ?? "bg-[#0B2545]"
                  }`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ScrollDepthWidget({
  scrollDepth,
}: {
  scrollDepth: {
    totalSessions: number;
    p25: number;
    p50: number;
    p75: number;
    p100: number;
  };
}) {
  const denom = Math.max(1, scrollDepth.totalSessions);
  const rows = [
    { label: "Rolou 25% da página (Hero / Trust)", count: scrollDepth.p25 },
    { label: "Rolou 50% da página (Catálogo)", count: scrollDepth.p50 },
    { label: "Rolou 75% da página (Kit & Avaliações)", count: scrollDepth.p75 },
    { label: "Chegou até o final (100% / Rodapé)", count: scrollDepth.p100 },
  ];

  return (
    <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
      <div>
        <h3 className="font-display font-bold text-base text-[#0B2545]">
          Profundidade de Rolagem (Scroll Depth)
        </h3>
        <p className="text-xs text-[#64748B]">
          Mede até onde os visitantes descem na landing page
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {rows.map((r) => {
          const pct = Math.min(100, Math.round((r.count / denom) * 100));
          return (
            <div
              key={r.label}
              className="rounded-xl bg-[#FAF7F2] border border-[#E7E1D7] p-3.5 space-y-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-extrabold text-[#0B2545] tabular-nums">
                  {pct}%
                </span>
                <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                  {r.count} sessões
                </span>
              </div>
              <div className="h-2 bg-white rounded-full overflow-hidden border border-[#E7E1D7]">
                <div
                  className="h-full bg-[#0E9AA7] rounded-full"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-[11px] font-medium text-[#475569]">
                {r.label}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HorizontalBreakdownCard({
  title,
  subtitle,
  rows,
  emptyLabel = "Sem registros neste período.",
  barColor = "bg-[#0E9AA7]",
}: {
  title: string;
  subtitle?: string;
  rows: BreakdownRow[];
  emptyLabel?: string;
  barColor?: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
      <div>
        <h3 className="font-display font-bold text-base text-[#0B2545]">
          {title}
        </h3>
        {subtitle && <p className="text-xs text-[#64748B]">{subtitle}</p>}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[#64748B] py-4 text-center">{emptyLabel}</p>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#0B2545] truncate">
                  {row.label}
                  {row.extra && (
                    <span className="ml-1.5 text-[10px] font-bold text-[#64748B] bg-[#FAF7F2] px-1.5 py-0.5 rounded">
                      {row.extra}
                    </span>
                  )}
                </span>
                <span className="font-bold text-[#0B2545] tabular-nums shrink-0">
                  {row.count}{" "}
                  <span className="text-[#64748B] font-normal">
                    ({row.percent}%)
                  </span>
                </span>
              </div>
              <div className="h-2 w-full bg-[#FAF7F2] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${Math.min(100, Math.max(3, row.percent))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
