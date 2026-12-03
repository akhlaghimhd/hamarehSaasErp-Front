"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import {
  productCatalogService,
  type ProductVariantDto,
} from "../services/product-catalog-service";
import type { ProductTemplateDto } from "../types";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/shared/components/ui/sheet";
import { PageHeader } from "@/shared/components/layout/page-header";

export function ProductTemplatesListPage() {
  const [rows, setRows] = useState<ProductTemplateDto[]>([]);
  const [variants, setVariants] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, v] = await Promise.all([
        productCatalogService.listTemplates(),
        productCatalogService.listVariants().catch(() => [] as ProductVariantDto[]),
      ]);
      setRows(t);
      setVariants(v);
    } catch {
      setError("بارگذاری قالب‌های محصول ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setCode("");
    setName("");
    setDirty(false);
    setFormError(null);
  };

  const closeDrawer = () => {
    if (dirty && !window.confirm("تغییرات ذخیره‌نشده دارید. خارج شوید؟")) {
      return;
    }
    setOpen(false);
    resetForm();
  };

  const onSubmit = async () => {
    if (!code.trim() || !name.trim()) {
      setFormError("کد و نام الزامی است.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await productCatalogService.createTemplate({ code, name });
      setOpen(false);
      resetForm();
      await load();
    } catch {
      setFormError("ایجاد قالب ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="کاتالوگ محصول"
        description="قالب‌ها و variantهای قابل فروش"
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="ms-1 h-4 w-4" />
            قالب جدید
          </Button>
        }
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">در حال بارگذاری…</p>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-medium">قالب‌ها</h2>
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">قالبی ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border/70">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr className="text-right">
                      <th className="px-3 py-2 font-medium">کد</th>
                      <th className="px-3 py-2 font-medium">نام</th>
                      <th className="px-3 py-2 font-medium">انباردار</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.product_template_id} className="border-t border-border/60">
                        <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                        <td className="px-3 py-2">{r.name}</td>
                        <td className="px-3 py-2">{r.is_stockable ? "بله" : "خیر"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-6 space-y-2">
            <h2 className="text-sm font-medium">Variants (SKU)</h2>
            {variants.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                variantای نیست — با ساخت قالب و create_default_variant ساخته می‌شود.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border/70">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr className="text-right">
                      <th className="px-3 py-2 font-medium">SKU</th>
                      <th className="px-3 py-2 font-medium">variant_id</th>
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v) => (
                      <tr key={v.product_variant_id} className="border-t border-border/60">
                        <td className="px-3 py-2">{v.sku ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-xs">{v.product_variant_id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : closeDrawer())}>
        <SheetContent side="left" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>قالب محصول جدید</SheetTitle>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
            <div className="space-y-2">
              <Label htmlFor="pc-code">کد</Label>
              <Input
                id="pc-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setDirty(true);
                }}
                placeholder="مثلاً SKU-BASE"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pc-name">نام</Label>
              <Input
                id="pc-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                placeholder="نام نمایشی"
              />
            </div>
          </div>
          <SheetFooter className="mt-8 gap-2">
            <Button variant="outline" onClick={closeDrawer} disabled={saving}>
              انصراف
            </Button>
            <Button onClick={() => void onSubmit()} disabled={saving}>
              {saving ? "در حال ذخیره…" : "ذخیره"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
