"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Loader2, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import { pricingService, type PriceListDto } from "@/modules/pricing/services/pricing-service";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { EmptyState } from "@/shared/components/feedback/empty-state";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { toFaDigits } from "@/shared/lib/utils";

const PERM_V_CREATE = "product-catalog.variant.create";
const PERM_V_UPDATE = "product-catalog.variant.update";
const PERM_V_DELETE = "product-catalog.variant.delete";

type VariantForm = {
  sku: string;
  barcode: string;
  nameOverride: string;
  isActive: boolean;
  requiresBatch: boolean;
  requiresSerial: boolean;
  weightNet: string;
  weightGross: string;
  weightUom: string;
};

const emptyVariant = (): VariantForm => ({
  sku: "",
  barcode: "",
  nameOverride: "",
  isActive: true,
  requiresBatch: false,
  requiresSerial: false,
  weightNet: "",
  weightGross: "",
  weightUom: "",
});

type Props = {
  template: ProductTemplateDto;
  onChanged?: () => void;
};

export function VariantsPanel({ template, onChanged }: Props) {
  const canCreate = usePermission(PERM_V_CREATE);
  const canUpdate = usePermission(PERM_V_UPDATE);
  const canDelete = usePermission(PERM_V_DELETE);

  const [rows, setRows] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [form, setForm] = useState<VariantForm>(emptyVariant());
  const [editing, setEditing] = useState<ProductVariantDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [priceTarget, setPriceTarget] = useState<ProductVariantDto | null>(null);
  const [priceLists, setPriceLists] = useState<PriceListDto[]>([]);
  const [priceListId, setPriceListId] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [priceSaving, setPriceSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await productCatalogService.listVariants(template.product_template_id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری واحدهای فروش ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const startCreate = () => {
    setEditing(null);
    setForm(emptyVariant());
    setFormError(null);
    setShowForm(true);
  };

  const startEdit = (v: ProductVariantDto) => {
    setEditing(v);
    setForm({
      sku: v.sku,
      barcode: v.barcode ?? "",
      nameOverride: v.name_override ?? "",
      isActive: v.is_active !== false,
      requiresBatch: !!v.requires_batch,
      requiresSerial: !!v.requires_serial,
      weightNet: v.weight_net != null ? String(v.weight_net) : "",
      weightGross: v.weight_gross != null ? String(v.weight_gross) : "",
      weightUom: v.weight_uom_code ?? "",
    });
    setFormError(null);
    setShowForm(true);
  };

  const onSave = async () => {
    if (!form.sku.trim()) {
      setFormError("SKU الزامی است.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        sku: form.sku.trim(),
        barcode: form.barcode.trim() || undefined,
        name_override: form.nameOverride.trim() || undefined,
        is_active: form.isActive,
        requires_batch: form.requiresBatch,
        requires_serial: form.requiresSerial,
        weight_net: form.weightNet ? Number(form.weightNet) : null,
        weight_gross: form.weightGross ? Number(form.weightGross) : null,
        weight_uom_code: form.weightUom.trim() || undefined,
      };
      if (editing) {
        await productCatalogService.updateVariant(editing.product_variant_id, payload);
        toast.success("واحد فروش به‌روز شد.");
      } else {
        await productCatalogService.createVariant(template.product_template_id, payload);
        toast.success("واحد فروش ایجاد شد.");
      }
      setShowForm(false);
      setEditing(null);
      await load();
      onChanged?.();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "ذخیره ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productCatalogService.deleteVariant(deleteTarget.product_variant_id);
      toast.success("واحد فروش حذف شد.");
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setDeleting(false);
    }
  };

  const openPrice = async (v: ProductVariantDto) => {
    setPriceTarget(v);
    setUnitPrice("");
    setPriceListId("");
    try {
      setPriceLists(await pricingService.listPriceLists());
    } catch {
      setPriceLists([]);
    }
  };

  const savePrice = async () => {
    if (!priceTarget || !priceListId) {
      toast.error("لیست قیمت را انتخاب کنید.");
      return;
    }
    const n = Number(unitPrice);
    if (!Number.isFinite(n) || n < 0) {
      toast.error("قیمت معتبر وارد کنید.");
      return;
    }
    setPriceSaving(true);
    try {
      await pricingService.addItem(priceListId, {
        product_variant_id: priceTarget.product_variant_id,
        unit_price: n,
        uom_code: template.base_uom_code || "EA",
      });
      toast.success("قیمت ثبت شد.");
      setPriceTarget(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ثبت قیمت ناموفق بود.");
    } finally {
      setPriceSaving(false);
    }
  };

  const generateFromMatrix = async () => {
    setGenerating(true);
    try {
      const res = await productCatalogService.generateVariants(template.product_template_id);
      toast.success(
        `${toFaDigits(String(res.created))} واحد ساخته شد` +
          (res.skipped ? ` (${toFaDigits(String(res.skipped))} از قبل بود)` : "")
      );
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "تولید از ویژگی‌ها ناموفق بود. ابتدا در تب ویژگی‌ها مقادیر را تنظیم کنید."
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">واحدهای فروش (SKU)</p>
            <p className="text-xs text-muted-foreground">
              {loading
                ? "بارگذاری…"
                : `${toFaDigits(String(rows.length))} واحد · ترکیب‌ها از تب ویژگی‌ها می‌آیند`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canCreate ? (
              <Button
                size="sm"
                variant="secondary"
                className="gap-1"
                disabled={generating}
                onClick={() => void generateFromMatrix()}
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                تولید از ویژگی‌ها
              </Button>
            ) : null}
            {canCreate ? (
              <Button size="sm" className="gap-1" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                ثبت دستی
              </Button>
            ) : null}
          </div>
        </div>

        {showForm ? (
          <div className="space-y-3 rounded-xl border border-primary/20 bg-muted/20 p-4">
            <h4 className="text-sm font-semibold">
              {editing ? "ویرایش واحد فروش" : "واحد فروش جدید"}
              <span className="mr-2 text-xs font-normal text-muted-foreground">
                محصول: {template.name}
              </span>
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>SKU *</Label>
                <Input
                  className="font-mono"
                  value={form.sku}
                  onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>نام نمایشی</Label>
                <Input
                  value={form.nameOverride}
                  onChange={(e) => setForm((f) => ({ ...f, nameOverride: e.target.value }))}
                  placeholder="مثلاً قرمز — ۴۲"
                />
              </div>
              <div className="space-y-1.5">
                <Label>بارکد</Label>
                <Input
                  className="font-mono"
                  value={form.barcode}
                  onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-6">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.isActive}
                    onCheckedChange={(c) => setForm((f) => ({ ...f, isActive: !!c }))}
                  />
                  فعال
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.requiresBatch}
                    onCheckedChange={(c) => setForm((f) => ({ ...f, requiresBatch: !!c }))}
                  />
                  بچ
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.requiresSerial}
                    onCheckedChange={(c) => setForm((f) => ({ ...f, requiresSerial: !!c }))}
                  />
                  سریال
                </label>
              </div>
            </div>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
            <div className="flex gap-2">
              <Button disabled={saving} onClick={() => void onSave()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ذخیره"}
              </Button>
              <Button
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              >
                انصراف
              </Button>
            </div>
          </div>
        ) : null}

        {loading ? (
          <Skeleton className="h-32 w-full" />
        ) : rows.length === 0 && !showForm ? (
          <EmptyState
            title="واحد فروشی ثبت نشده"
            description="از دکمه «تولید از ویژگی‌ها» ترکیب‌ها را بسازید یا SKU را دستی ثبت کنید."
          />
        ) : rows.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-border/70">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-right">SKU</TableHead>
                  <TableHead className="text-right">نام</TableHead>
                  <TableHead className="text-right">بارکد</TableHead>
                  <TableHead className="text-center">وضعیت</TableHead>
                  <TableHead className="w-[120px] text-center">عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((v) => (
                  <TableRow key={v.product_variant_id}>
                    <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                    <TableCell>{v.name_override || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{v.barcode || "—"}</TableCell>
                    <TableCell className="text-center text-xs">
                      {v.is_active === false ? "غیرفعال" : "فعال"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-1">
                        {canUpdate ? (
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => startEdit(v)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => void openPrice(v)}>
                          <Banknote className="h-3.5 w-3.5" />
                        </Button>
                        {canDelete ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(v)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </div>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف واحد فروش؟</DialogTitle>
            <DialogDescription>SKU «{deleteTarget?.sku}» حذف نرم می‌شود.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void onDelete()}>
              {deleting ? "…" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!priceTarget} onOpenChange={(o) => !o && setPriceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ثبت قیمت</DialogTitle>
            <DialogDescription>
              محصول «{template.name}» · SKU «{priceTarget?.sku}»
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {priceLists.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                لیست قیمتی یافت نشد. ابتدا از منوی قیمت‌گذاری یک لیست بسازید.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>لیست قیمت</Label>
                  <Select value={priceListId} onValueChange={setPriceListId}>
                    <SelectTrigger>
                      <SelectValue placeholder="انتخاب" />
                    </SelectTrigger>
                    <SelectContent>
                      {priceLists.map((pl) => (
                        <SelectItem key={pl.price_list_id} value={pl.price_list_id}>
                          {pl.name} ({pl.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>قیمت واحد</Label>
                  <Input
                    type="number"
                    min={0}
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={priceSaving} onClick={() => setPriceTarget(null)}>
              انصراف
            </Button>
            <Button disabled={priceSaving || priceLists.length === 0} onClick={() => void savePrice()}>
              {priceSaving ? "…" : "ثبت قیمت"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
