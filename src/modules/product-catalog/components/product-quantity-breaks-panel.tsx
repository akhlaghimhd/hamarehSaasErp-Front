"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto } from "../types";
import { Button } from "@/shared/components/ui/button";
import { toFaDigits } from "@/shared/lib/format";

type BreakRow = {
  product_variant_id?: string;
  sku?: string | null;
  price_list_id?: string;
  price_list_name?: string | null;
  company_id?: string | null;
  currency_code?: string | null;
  min_qty?: number | string | null;
  unit_price?: number | string | null;
};

function pickStr(r: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = r[k];
    if (v != null && String(v) !== "") return String(v);
  }
  return "—";
}

function pickNum(r: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === "number" && Number.isFinite(v)) return toFaDigits(String(v));
    if (typeof v === "string" && v.trim() !== "") return toFaDigits(v);
  }
  return "—";
}

/**
 * Read-only quantity breaks from Catalog→Pricing link API.
 * Does not replace ProductPricingPanel write flows.
 */
export function ProductQuantityBreaksPanel({
  template,
}: {
  template: ProductTemplateDto;
}) {
  const id = template.product_template_id;
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<BreakRow[]>([]);
  const [summary, setSummary] = useState<{
    line_count: number;
    price_list_count: number;
    pricing_module_present: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, breaks] = await Promise.all([
        productCatalogService.getPricingSummary(id).catch(() => null),
        productCatalogService.listQuantityBreaks(id).catch(() => []),
      ]);
      if (s) {
        setSummary({
          line_count: Number(s.line_count ?? 0),
          price_list_count: Number(s.price_list_count ?? 0),
          pricing_module_present: !!s.pricing_module_present,
        });
      } else {
        setSummary(null);
      }
      setRows(
        (breaks as Array<Record<string, unknown>>).map((r) => ({
          product_variant_id: pickStr(r, ["product_variant_id"]),
          sku: pickStr(r, ["sku", "variant_sku"]),
          price_list_name: pickStr(r, ["price_list_name", "list_name"]),
          currency_code: pickStr(r, ["currency_code", "currency"]),
          min_qty: r.min_qty as number | string | null,
          unit_price: (r.unit_price ?? r.price) as number | string | null,
        }))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "بارگذاری پلکان قیمت ناموفق بود.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mb-4 space-y-3 rounded-xl border border-border/70 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">پلکان قیمت (فقط نمایش)</h3>
          <p className="text-xs text-muted-foreground">
            از ماژول قیمت‌گذاری خوانده می‌شود؛ ویرایش قیمت در بخش زیر انجام می‌شود.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          به‌روزرسانی
        </Button>
      </div>

      {summary ? (
        <p className="text-xs text-muted-foreground">
          {summary.pricing_module_present ? (
            <>
              {toFaDigits(String(summary.line_count))} ردیف قیمت ·{" "}
              {toFaDigits(String(summary.price_list_count))} لیست قیمت
            </>
          ) : (
            "ماژول قیمت‌گذاری در این محیط در دسترس نیست."
          )}
        </p>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          در حال بارگذاری…
        </div>
      ) : error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">پلکان قیمتی برای این محصول ثبت نشده است.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border/60">
          <table className="w-full min-w-[480px] text-start text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">SKU</th>
                <th className="px-3 py-2 font-medium">لیست قیمت</th>
                <th className="px-3 py-2 font-medium">حداقل تعداد</th>
                <th className="px-3 py-2 font-medium">قیمت واحد</th>
                <th className="px-3 py-2 font-medium">ارز</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border/50">
                  <td className="px-3 py-2 font-mono text-xs">{r.sku ?? "—"}</td>
                  <td className="px-3 py-2">{r.price_list_name ?? "—"}</td>
                  <td className="px-3 py-2">
                    {r.min_qty != null && String(r.min_qty) !== ""
                      ? toFaDigits(String(r.min_qty))
                      : "—"}
                  </td>
                  <td className="px-3 py-2">
                    {r.unit_price != null && String(r.unit_price) !== ""
                      ? toFaDigits(String(r.unit_price))
                      : "—"}
                  </td>
                  <td className="px-3 py-2">{r.currency_code ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
