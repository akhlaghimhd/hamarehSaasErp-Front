"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  productCatalogService,
  type CompanyOverlayDto,
} from "../services/product-catalog-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

/**
 * Company-local SKU / barcode / name overlay (F02).
 * Additive only — does not change core variant form fields.
 */
export function VariantCompanyOverlayPanel({
  variantId,
  canEdit,
}: {
  variantId: string;
  canEdit: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<CompanyOverlayDto[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [localSku, setLocalSku] = useState("");
  const [localBarcode, setLocalBarcode] = useState("");
  const [localName, setLocalName] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await productCatalogService.listCompanyOverlays(variantId);
      setRows(list);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری کدهای محلی شرکت ناموفق بود.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [variantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onAdd = async () => {
    const cid = companyId.trim();
    if (!cid) {
      toast.error("شناسه شرکت الزامی است.");
      return;
    }
    setSaving(true);
    try {
      const next = [
        ...rows.filter((r) => r.company_id !== cid),
        {
          company_id: cid,
          local_sku: localSku.trim() || null,
          local_barcode: localBarcode.trim() || null,
          local_name: localName.trim() || null,
        },
      ];
      const saved = await productCatalogService.putCompanyOverlays(variantId, next);
      setRows(saved);
      setCompanyId("");
      setLocalSku("");
      setLocalBarcode("");
      setLocalName("");
      toast.success("کد محلی شرکت ذخیره شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ذخیره ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  const onRemove = async (cid: string) => {
    setSaving(true);
    try {
      await productCatalogService.deleteCompanyOverlay(variantId, cid);
      setRows((prev) => prev.filter((r) => r.company_id !== cid));
      toast.success("حذف شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-border/60 bg-muted/10 p-3">
      <div>
        <h5 className="text-xs font-semibold text-muted-foreground">کد محلی شرکت (F02)</h5>
        <p className="text-[11px] text-muted-foreground">
          SKU / بارکد / نام مخصوص هر شرکت؛ در صورت نبود، همان کد tenant اعمال می‌شود.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          بارگذاری…
        </div>
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">هنوز overlay شرکتی ثبت نشده است.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.company_id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-border/50 bg-background px-2 py-1.5 text-xs"
            >
              <div className="space-y-0.5 font-mono">
                <div>company: {r.company_id}</div>
                <div className="text-muted-foreground">
                  sku={r.local_sku || "—"} · barcode={r.local_barcode || "—"} · name=
                  {r.local_name || "—"}
                </div>
              </div>
              {canEdit ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-destructive"
                  disabled={saving}
                  onClick={() => void onRemove(r.company_id)}
                >
                  <Trash2 className="h-3 w-3" />
                  حذف
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canEdit ? (
        <div className="grid gap-2 border-t border-border/40 pt-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">شناسه شرکت (UUID)</Label>
            <Input
              className="font-mono text-xs"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              placeholder="company_id"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">SKU محلی</Label>
            <Input className="font-mono text-xs" value={localSku} onChange={(e) => setLocalSku(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">بارکد محلی</Label>
            <Input
              className="font-mono text-xs"
              value={localBarcode}
              onChange={(e) => setLocalBarcode(e.target.value)}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">نام محلی</Label>
            <Input value={localName} onChange={(e) => setLocalName(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Button type="button" size="sm" className="gap-1" disabled={saving} onClick={() => void onAdd()}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              افزودن / به‌روزرسانی overlay
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
