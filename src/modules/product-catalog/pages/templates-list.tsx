"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { productCatalogService } from "../services/product-catalog-service";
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await productCatalogService.listTemplates();
      setRows(data);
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
    setFormOk(null);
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
      setFormOk("قالب محصول ایجاد شد.");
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
        description="قالب‌های محصول (Product Template)"
        actions={
          <Button
            size="sm"
            onClick={() => {
              resetForm();
              setOpen(true);
            }}
          >
            <Plus className="ms-1 h-4 w-4" />
            قالب جدید
          </Button>
        }
      />

      {formOk ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm">
          {formOk}
        </div>
      ) : null}

      {loading && (
        <div className="rounded-lg border border-border/70 p-6 text-sm text-muted-foreground">
          در حال بارگذاری…
        </div>
      )}

      {!loading && error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="mb-2">{error}</p>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            تلاش مجدد
          </Button>
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="rounded-lg border border-dashed border-border/70 p-8 text-center text-sm text-muted-foreground">
          قالبی ثبت نشده است.
          <div className="mt-3">
            <Button size="sm" onClick={() => setOpen(true)}>
              ایجاد اولین قالب
            </Button>
          </div>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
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

      <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : closeDrawer())}>
        <SheetContent side="left" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>قالب محصول جدید</SheetTitle>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            {formError ? (
              <p className="text-sm text-destructive">{formError}</p>
            ) : null}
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
