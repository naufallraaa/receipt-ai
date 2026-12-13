"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatRupiah } from "@/lib/parsers/rupiah";
import type { CategoryStat, MonthlyTrendPoint } from "@/lib/stats/summary";

interface DashboardChartsProps {
  byCategory: CategoryStat[];
  monthlyTrend: MonthlyTrendPoint[];
  periodHeading: string;
}

function formatCompactRupiah(value: number): string {
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `Rp ${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1).replace(".", ",")} jt`;
  }
  if (value >= 1_000) {
    return `Rp ${Math.round(value / 1_000)} rb`;
  }
  return `Rp ${value}`;
}

function truncateCategoryLabel(label: string): string {
  if (label.length <= 16) {
    return label;
  }
  return `${label.slice(0, 15)}...`;
}

interface CustomTooltipPayloadItem {
  value?: number;
  payload?: {
    category?: string;
    label?: string;
    count?: number;
    percentage?: number;
  };
}

function CategoryTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0];
  const amount = typeof item?.value === "number" ? item.value : 0;
  const meta = item?.payload;

  return (
    <div className="rounded-[6px] border border-hairline bg-surface px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-ink">{meta?.category ?? "Kategori"}</p>
      <p className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
        {formatRupiah(amount)}
      </p>
      <p className="mt-0.5 text-muted">
        {meta?.count ?? 0} struk ({meta?.percentage ?? 0}%)
      </p>
    </div>
  );
}

function MonthlyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0];
  const amount = typeof item?.value === "number" ? item.value : 0;
  const meta = item?.payload;

  return (
    <div className="rounded-[6px] border border-hairline bg-surface px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-ink">{meta?.label ?? "Bulan"}</p>
      <p className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
        {formatRupiah(amount)}
      </p>
      <p className="mt-0.5 text-muted">{meta?.count ?? 0} struk</p>
    </div>
  );
}

export function DashboardCharts({
  byCategory,
  monthlyTrend,
  periodHeading,
}: DashboardChartsProps) {
  const categoryChartHeight = Math.max(220, byCategory.length * 42 + 24);
  const hasTrendData = monthlyTrend.some((point) => point.total > 0);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <section
        aria-labelledby="category-chart-heading"
        className="rounded-[10px] border border-hairline bg-surface p-5"
      >
        <div className="space-y-0.5">
          <h2
            id="category-chart-heading"
            className="text-base font-semibold text-ink"
          >
            Pengeluaran per kategori
          </h2>
          <p className="text-xs text-muted">{periodHeading}</p>
        </div>

        {byCategory.length === 0 ? (
          <p className="mt-6 text-sm text-muted">
            Belum ada pengeluaran terkonfirmasi pada rentang tanggal ini.
          </p>
        ) : (
          <div
            className="mt-4 w-full"
            style={{ height: `${categoryChartHeight}px` }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={byCategory}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#E5E3DC"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tickFormatter={(val: number) => formatCompactRupiah(val)}
                  tick={{ fill: "#57534E", fontSize: 11 }}
                  axisLine={{ stroke: "#E5E3DC" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={126}
                  tickFormatter={truncateCategoryLabel}
                  tick={{ fill: "#1C1917", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F3F1EC" }}
                  content={<CategoryTooltip />}
                />
                <Bar dataKey="total" radius={[0, 4, 4, 0]} maxBarSize={24}>
                  {byCategory.map((entry, index) => (
                    <Cell
                      key={entry.category}
                      fill={index === 0 ? "#1B5E3F" : "#78716C"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section
        aria-labelledby="trend-chart-heading"
        className="rounded-[10px] border border-hairline bg-surface p-5"
      >
        <div className="space-y-0.5">
          <h2
            id="trend-chart-heading"
            className="text-base font-semibold text-ink"
          >
            Tren pengeluaran 6 bulan terakhir
          </h2>
          <p className="text-xs text-muted">
            Total struk terkonfirmasi per bulan (WIB)
          </p>
        </div>

        {!hasTrendData ? (
          <p className="mt-6 text-sm text-muted">
            Belum ada riwayat pengeluaran dalam 6 bulan terakhir.
          </p>
        ) : (
          <div className="mt-4 h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlyTrend}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#E5E3DC"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#57534E", fontSize: 11 }}
                  axisLine={{ stroke: "#E5E3DC" }}
                  tickLine={false}
                />
                <YAxis
                  width={68}
                  tickFormatter={(val: number) => formatCompactRupiah(val)}
                  tick={{ fill: "#57534E", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<MonthlyTooltip />} />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke="#1B5E3F"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#1B5E3F", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#144830", strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
