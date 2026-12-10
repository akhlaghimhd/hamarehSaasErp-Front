"use client";

/**
 * Bundle composition panel (PC-DEBT-A03 / S1) — additive.
 * Visible when template.is_bundle; manages components + expand preview.
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type {
  BundleComponentDto,
  BundleExpandLineDto,
  ProductTemplateDto,
  ProductVariantDto,
} from "../types";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/shared/lib/utils";

const PERM_UPDATE = "product-catalog.template.update";

type Row = BundleComponentDto & { key: string };

type Props = {
  template: ProductTemplateDto;
};

export function ProductBundlePanel({ template }: Props) {
  const canUpdate = usePermission(PERM_UPDATE);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [expandQty, setExpandQty] = useState(1);
  const [includeOptional, setIncludeOptional] = useState(true);
  const [expandLines, setExpandLines] = useState<BundleExpandLineDto[] | null>(null);
  const [variantOptions, setVariantOptions] = useState<ProductVariantDto[]>([]);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await productCatalogService.listBundleComponents(template.product_template_id);
      setRows(
        list.map((c, i) => ({
          ...c,
          key: c.product_bundle_component_id ?? `${c.component_variant_id}-${i}`,
          qty: Number(c.qty) || 1,
        }))
      );
      setDirty(false);
      setExpandLines(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری اجزای بسته ناموفق بود.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // load a light variant list for picker (same tenant catalog)
    void productCatalogService
      .listVariants()
      .then((vs) => setVariantOptions(vs.filter((v) => v.is_active !== false)))
      .catch(() => setVariantOptions([]));
  }, []);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}`,
        component_variant_id: "",
        qty: 1,
        sort_order: prev.length,
        is_optional: false,
      },
    ]);
    setDirty(true);
  };

  const removeRow = (key: string) => {
    setRows((prev) => prev.filter((r) => r.key !== key));
    setDirty(true);
  };

  const updateRow = (key: string, patch: Partial<Row>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setDirty(true);
  };

  const onSave = async () => {
    const invalid = rows.some((r) => !r.component_variant_id || Number(r.qty) <= 0);
    if (invalid) {
      toast.error("هر ردیف باید واحد فروش و تعداد معتبر داشته باشد.");
      return;
    }
    setSaving(true);
    try {
      const saved = await productCatalogService.syncBundleComponents(
        template.product_template_id,
        rows.map((r, i) => ({
          component_variant_id: r.component_variant_id,
          qty: Number(r.qty) || 1,
          sort_order: i,
          is_optional: !!r.is_optional,
        }))
      );
      setRows(
        saved.map((c, i) => ({
          ...c,
          key: c.product_bundle_component_id ?? `${c.component_variant_id}-${i}`,
          qty: Number(c.qty) || 1,
        }))
      );
      setDirty(false);
      setExpandLines(null);
      toast.success("ترکیب بسته ذخیره شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ذخیره ترکیب بسته ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  const onExpand = async () => {
    setExpanding(true);
    try {
      const lines = await productCatalogService.expandBundle(template.product_template_id, {
        qty: expandQty,
        include_optional: includeOptional,
      });
      setExpandLines(lines);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "گسترش بسته ناموفق بود.");
      setExpandLines(null);
    } finally {
      setExpanding(false);
    }
  };

  if (!template.is_bundle) {
    return (
      <div className="rounded-xl border border-border/70 bg-card p-5 text-sm text-muted-foreground">
        این محصول به‌عنوان بسته تعریف نشده است. در تب کلیات گزینه «بسته» را فعال کنید.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-xl border border-border/70 bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">ترکیب بسته</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            اجزای فیزیکی و لایسنس/دیجیتال که با فروش این بسته تحویل می‌شوند. تعداد‌ها با مقدار سفارش
            ضرب می‌شوند.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="h-4 w-4" />
            تازه‌سازی
          </Button>
          {canUpdate ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={addRow}>
                <Plus className="h-4 w-4" />
                افزودن جزء
              </Button>
              <Button type="button" size="sm" disabled={saving || !dirty} onClick={() => void onSave()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                ذخیره ترکیب
                {dirty ? <span className="ms-1 text-[10px]">*</span> : null}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
            هنوز جزئی برای این بسته تعریف نشده است.
          </p>
        ) : (
          rows.map((r) => (
            <div
              key={r.key}
              className={cn(
                "grid gap-2 rounded-lg border border-border/60 p-3 sm:grid-cols-[1fr_100px_auto_auto]",
                r.is_optional && "bg-muted/30"
              )}
            >
              <div className="space-y-1">
                <Label className="text-xs">واحد فروش جزء</Label>
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  value={r.component_variant_id}
                  disabled={!canUpdate}
                  onChange={(e) => updateRow(r.key, { component_variant_id: e.target.value })}
                >
                  <option value="">انتخاب کنید…</option>
                  {variantOptions.map((v) => (
                    <option key={v.product_variant_id} value={v.product_variant_id}>
                      {v.sku}
                      {v.name_override ? ` — ${v.name_override}` : ""}
                    </option>
                  ))}
                </select>
                {r.sku ? (
                  <p className="text-xs text-muted-foreground">
                    {r.sku}
                    {r.name ? ` · ${r.name}` : ""}
                    {r.is_license ? " · لایسنس" : ""}
                    {r.is_digital ? " · دیجیتال" : ""}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">تعداد</Label>
                <Input
                  type="number"
                  min={0.0001}
                  step="any"
                  value={r.qty}
                  disabled={!canUpdate}
                  onChange={(e) => updateRow(r.key, { qty: Number(e.target.value) })}
                />
              </div>
              <div className="flex items-end gap-2 pb-1">
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={!!r.is_optional}
                    disabled={!canUpdate}
                    onChange={(e) => updateRow(r.key, { is_optional: e.target.checked })}
                  />
                  اختیاری
                </label>
              </div>
              {canUpdate ? (
                <div className="flex items-end">
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeRow(r.key)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>

      <div className="rounded-lg border border-border/60 bg-muted/20 p-4">
        <h3 className="mb-2 text-sm font-medium">پیش‌نمایش گسترش (برای فروش / تولید)</h3>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs">تعداد بسته</Label>
            <Input
              type="number"
              min={1}
              className="w-28"
              value={expandQty}
              onChange={(e) => setExpandQty(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
          <label className="flex items-center gap-1.5 text-xs pb-2">
            <input
              type="checkbox"
              checked={includeOptional}
              onChange={(e) => setIncludeOptional(e.target.checked)}
            />
            شامل اختیاری‌ها
          </label>
          <Button type="button" variant="secondary" size="sm" disabled={expanding} onClick={() => void onExpand()}>
            {expanding ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            محاسبه خطوط تحویل
          </Button>
        </div>
        {expandLines ? (
          <ul className="space-y-1 text-sm">
            {expandLines.map((l, i) => (
              <li key={`${l.component_variant_id}-${i}`} className="font-mono text-xs">
                ×{l.qty} — {l.sku ?? l.component_variant_id}
                {l.name ? ` · ${l.name}` : ""}
                {l.is_optional ? " (اختیاری)" : ""}
                {l.is_license ? " · لایسنس" : ""}
                {l.is_digital ? " · دیجیتال" : ""}
              </li>
            ))}
            {expandLines.length === 0 ? <li>خطی برای گسترش نیست.</li> : null}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
