"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { inventoryService } from "../services/inventory-service";
import type { StockBalanceDto, WarehouseDto } from "../types";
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
import { commercialLookups, labelCompany } from "@/shared/commercial/lookups";
import { EntitySelect } from "@/shared/commercial/EntitySelect";

export function InventoryHubPage() {
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [stock, setStock] = useState<StockBalanceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [dirty, setDirty] = useState(false);
  const [companyOpts, setCompanyOpts] = useState<{ value: string; label: string }[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wh, bal] = await Promise.all([
        inventoryService.listWarehouses(),
        inventoryService.listStockBalances(),
      ]);
      setWarehouses(wh);
      setStock(bal);
    } catch {
      setError("بارگذاری انبار یا موجودی ناموفق بود. مجوز inventory.* را بررسی کنید.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void commercialLookups.companies().then((cos) =>
      setCompanyOpts(cos.map((c) => ({ value: c.company_id, label: labelCompany(c) })))
    );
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
    if (!companyId.trim() || !code.trim() || !name.trim()) {
      setFormError("شناسه شرکت، کد و نام الزامی است.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await inventoryService.createWarehouse({
        company_id: companyId,
        code,
        name,
      });
      setOpen(false);
      resetForm();
      await load();
    } catch {
      setFormError("ایجاد انبار ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="انبار و موجودی"
        description="انبارها و موجودی روی variant (W0)"
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="ms-1 h-4 w-4" />
            انبار جدید
          </Button>
        }
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <section className="space-y-2">
        <h2 className="text-sm font-medium">انبارها</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">در حال بارگذاری…</p>
        ) : warehouses.length === 0 ? (
          <p className="text-sm text-muted-foreground">انباری ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2 font-medium">کد</th>
                  <th className="px-3 py-2 font-medium">نام</th>
                  <th className="px-3 py-2 font-medium">فعال</th>
                </tr>
              </thead>
              <tbody>
                {warehouses.map((w) => (
                  <tr key={w.warehouse_id} className="border-t border-border/60">
                    <td className="px-3 py-2 font-mono text-xs">{w.code}</td>
                    <td className="px-3 py-2">{w.name}</td>
                    <td className="px-3 py-2">{w.is_active === false ? "خیر" : "بله"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">موجودی (variant)</h2>
        {loading ? null : stock.length === 0 ? (
          <p className="text-sm text-muted-foreground">موجودی ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2 font-medium">Variant</th>
                  <th className="px-3 py-2 font-medium">انبار</th>
                  <th className="px-3 py-2 font-medium">موجودی</th>
                  <th className="px-3 py-2 font-medium">رزرو</th>
                </tr>
              </thead>
              <tbody>
                {stock.map((s, i) => (
                  <tr
                    key={s.stock_balance_id ?? `${s.warehouse_id}-${s.product_variant_id}-${i}`}
                    className="border-t border-border/60"
                  >
                    <td className="px-3 py-2 font-mono text-xs">{s.product_variant_id}</td>
                    <td className="px-3 py-2 font-mono text-xs">{s.warehouse_id}</td>
                    <td className="px-3 py-2">{String(s.quantity_on_hand ?? "—")}</td>
                    <td className="px-3 py-2">{String(s.quantity_reserved ?? "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : closeDrawer())}>
        <SheetContent side="left" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>انبار جدید</SheetTitle>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
            <EntitySelect
              id="inv-company"
              label="شرکت"
              value={companyId}
              onChange={(v) => {
                setCompanyId(v);
                setDirty(true);
              }}
              options={companyOpts}
            />
            <div className="space-y-2">
              <Label htmlFor="inv-code">کد</Label>
              <Input
                id="inv-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inv-name">نام</Label>
              <Input
                id="inv-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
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
