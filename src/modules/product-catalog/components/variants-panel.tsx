"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import {
  defaultsFromTemplate,
  formFromVariant,
  formToPayload,
  suggestBarcode,
  suggestSku,
  VALUATION_OPTIONS,
  type VariantForm,
} from "./variant-form-utils";
import { VariantImageGallery } from "./variant-image-gallery";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { StatusChip } from "@/shared/components/data-display/status-chip";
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

type Props = { template: ProductTemplateDto; onChanged?: () => void };

export function VariantsPanel({ template, onChanged }: Props) {
  const canCreate = usePermission(PERM_V_CREATE);
  const canUpdate = usePermission(PERM_V_UPDATE);
  const canDelete = usePermission(PERM_V_DELETE);

  const [rows, setRows] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [bucket, setBucket] = useState<"active" | "trash">("active");
  const [form, setForm] = useState<VariantForm>(defaultsFromTemplate(template, []));
  const [editing, setEditing] = useState<ProductVariantDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formMoreOpen, setFormMoreOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [forceTarget, setForceTarget] = useState<ProductVariantDto | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(
        await productCatalogService.listVariants(template.product_template_id, {
          onlyTrashed: bucket === "trash",
        })
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری واحدهای فروش ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id, bucket]);

  useEffect(() => {
    void load();
  }, [load]);

  const startCreate = () => {
    setEditing(null);
    setForm(defaultsFromTemplate(template, rows));
    setFormMoreOpen(true);
    setFormError(null);
    setShowForm(true);
  };

  const startEdit = (v: ProductVariantDto) => {
    setEditing(v);
    setForm(formFromVariant(v, template));
    setFormMoreOpen(true);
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
      const payload = formToPayload(form);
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

  const toggleActive = async (v: ProductVariantDto) => {
    if (!canUpdate || bucket === "trash") return;
    const next = v.is_active === false;
    setBusy(true);
    try {
      await productCatalogService.updateVariant(v.product_variant_id, { is_active: next });
      toast.success(next ? "فعال شد." : "غیرفعال شد.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تغییر وضعیت ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await productCatalogService.deleteVariant(deleteTarget.product_variant_id);
      toast.success("به سطل حذف منتقل شد.");
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const onRestore = async (v: ProductVariantDto) => {
    setBusy(true);
    try {
      await productCatalogService.restoreVariant(v.product_variant_id);
      toast.success("بازیابی شد.");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بازیابی ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const onForceDelete = async () => {
    if (!forceTarget) return;
    setBusy(true);
    try {
      await productCatalogService.forceDeleteVariant(forceTarget.product_variant_id);
      toast.success("برای همیشه حذف شد.");
      setForceTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف دائم ناموفق بود.");
    } finally {
      setBusy(false);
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
      setBucket("active");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تولید از ویژگی‌ها ناموفق بود.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">واحدهای فروش (SKU)</p>
          <p className="text-xs text-muted-foreground">
            {loading ? "بارگذاری…" : `${toFaDigits(String(rows.length))} مورد`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border/70 bg-muted/20 p-0.5">
            <Button type="button" size="sm" variant={bucket === "active" ? "secondary" : "ghost"} className="h-8 px-3 text-xs" onClick={() => setBucket("active")}>
              فعال
            </Button>
            <Button type="button" size="sm" variant={bucket === "trash" ? "secondary" : "ghost"} className="h-8 gap-1 px-3 text-xs" onClick={() => setBucket("trash")}>
              <Trash2 className="h-3 w-3" />
              سطل حذف
            </Button>
          </div>
          {bucket === "active" && canCreate ? (
            <>
              <Button size="sm" variant="secondary" className="gap-1" disabled={generating} onClick={() => void generateFromMatrix()}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                تولید از ویژگی‌ها
              </Button>
              <Button size="sm" className="gap-1" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                ثبت دستی
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {showForm && bucket === "active" ? (
        <div className="space-y-4 rounded-xl border border-primary/25 bg-card p-4 shadow-sm">
          <div className="border-b border-border/50 pb-3">
            <h4 className="text-sm font-semibold">{editing ? "ویرایش واحد فروش" : "واحد فروش جدید"}</h4>
            <p className="text-xs text-muted-foreground">
              محصول: {template.name}{template.code ? ` · ${template.code}` : ""}
              {!editing ? " — SKU و بارکد پیشنهاد شده‌اند و قابل ویرایش‌اند." : ""}
            </p>
          </div>

          <section className="space-y-3">
            <h5 className="text-xs font-semibold text-muted-foreground">هویت و شناسایی</h5>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>SKU *</Label>
                  {!editing ? (
                    <button type="button" className="text-[11px] text-primary hover:underline" onClick={() => { const sku = suggestSku(template.code || template.name || "SKU", rows); setForm((f) => ({ ...f, sku, barcode: suggestBarcode(sku, rows) })); }}>تولید مجدد</button>
                  ) : null}
                </div>
                <Input className="font-mono" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>نام نمایشی</Label>
                <Input value={form.nameOverride} onChange={(e) => setForm((f) => ({ ...f, nameOverride: e.target.value }))} placeholder="مثلاً قرمز — ۴۲" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>بارکد</Label>
                  {!editing ? (
                    <button type="button" className="text-[11px] text-primary hover:underline" onClick={() => setForm((f) => ({ ...f, barcode: suggestBarcode(f.sku || template.code || "SKU", rows) }))}>تولید مجدد</button>
                  ) : null}
                </div>
                <Input className="font-mono" value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} />
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h5 className="text-xs font-semibold text-muted-foreground">وضعیت و ردیابی</h5>
            <div className="flex flex-wrap gap-4 rounded-lg border border-border/60 bg-muted/15 px-3 py-3">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.isActive} onCheckedChange={(c) => setForm((f) => ({ ...f, isActive: !!c }))} />فعال</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.requiresBatch} onCheckedChange={(c) => setForm((f) => ({ ...f, requiresBatch: !!c }))} />بچ</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.requiresSerial} onCheckedChange={(c) => setForm((f) => ({ ...f, requiresSerial: !!c }))} />سریال</label>
            </div>
          </section>

          {editing ? (
            <VariantImageGallery variantId={editing.product_variant_id} canEdit={canUpdate} />
          ) : (
            <p className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-3 py-2 text-xs text-muted-foreground">
              پس از ذخیرهٔ واحد فروش، در ویرایش می‌توانید گالری تصاویر را مدیریت کنید.
            </p>
          )}

          <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setFormMoreOpen((o) => !o)}>
            {formMoreOpen ? "بستن جزئیات انبار، ابعاد و فروش" : "جزئیات انبار، ابعاد بسته‌بندی و فروش"}
          </button>

          {formMoreOpen ? (
            <div className="space-y-4">
              <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">انبار و ارزش‌گذاری</h5>
                <label className="flex flex-wrap items-center gap-2 text-sm">
                  <Checkbox checked={form.isStockable} onCheckedChange={(c) => setForm((f) => ({ ...f, isStockable: !!c, valuationMethod: c ? f.valuationMethod || "2" : "" }))} />
                  قابل موجودی‌شدن
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>روش ارزش‌گذاری</Label>
                    <Select value={form.valuationMethod || "none"} onValueChange={(v) => setForm((f) => ({ ...f, valuationMethod: v === "none" ? "" : v }))} disabled={!form.isStockable}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">—</SelectItem>
                        {VALUATION_OPTIONS.map((o) => (<SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>واحد وزن</Label>
                    <Select value={form.weightUom || "KG"} onValueChange={(v) => setForm((f) => ({ ...f, weightUom: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="KG">کیلوگرم</SelectItem>
                        <SelectItem value="G">گرم</SelectItem>
                        <SelectItem value="LB">پوند</SelectItem>
                        <SelectItem value="OZ">اونس</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>وزن خالص</Label><Input type="number" min={0} step="any" value={form.weightNet} onChange={(e) => setForm((f) => ({ ...f, weightNet: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>وزن ناخالص</Label><Input type="number" min={0} step="any" value={form.weightGross} onChange={(e) => setForm((f) => ({ ...f, weightGross: e.target.value }))} /></div>
                </div>
              </section>

              <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">ابعاد بسته‌بندی</h5>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1.5"><Label>طول</Label><Input type="number" min={0} step="any" value={form.lengthVal} onChange={(e) => setForm((f) => ({ ...f, lengthVal: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>عرض</Label><Input type="number" min={0} step="any" value={form.widthVal} onChange={(e) => setForm((f) => ({ ...f, widthVal: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>ارتفاع</Label><Input type="number" min={0} step="any" value={form.heightVal} onChange={(e) => setForm((f) => ({ ...f, heightVal: e.target.value }))} /></div>
                  <div className="space-y-1.5">
                    <Label>واحد</Label>
                    <Select value={form.dimensionUom || "CM"} onValueChange={(v) => setForm((f) => ({ ...f, dimensionUom: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CM">سانتی‌متر</SelectItem>
                        <SelectItem value="MM">میلی‌متر</SelectItem>
                        <SelectItem value="M">متر</SelectItem>
                        <SelectItem value="IN">اینچ</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>

              <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">قواعد فروش</h5>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>حداقل سفارش</Label><Input type="number" min={0} step="any" value={form.minOrderQty} onChange={(e) => setForm((f) => ({ ...f, orderMultiple: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>مضرب فروش</Label><Input type="number" min={0} step="any" value={form.orderMultiple} onChange={(e) => setForm((f) => ({ ...f, orderMultiple: e.target.value }))} placeholder="مثلاً ۱۲" /></div>
                </div>
              </section>

              <section className="space-y-2 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">یادداشت داخلی</h5>
                <textarea className="min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="توضیح برای انبار یا فروش…" maxLength={2000} />
              </section>
            </div>
          ) : null}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <div className="flex gap-2 border-t border-border/50 pt-3">
            <Button disabled={saving} onClick={() => void onSave()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ذخیره"}</Button>
            <Button variant="outline" disabled={saving} onClick={() => { setShowForm(false); setEditing(null); }}>انصراف</Button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : rows.length === 0 ? (
        <EmptyState title={bucket === "trash" ? "سطل حذف خالی است" : "واحد فروشی ثبت نشده"} description={bucket === "active" ? "با تولید از ویژگی‌ها یا ثبت دستی شروع کنید." : undefined} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-right">SKU</TableHead>
                <TableHead className="text-right">نام</TableHead>
                <TableHead className="text-right">بارکد</TableHead>
                <TableHead className="text-center">وضعیت</TableHead>
                <TableHead className="w-[140px] text-center">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => {
                const active = v.is_active !== false;
                return (
                  <TableRow key={v.product_variant_id}>
                    <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                    <TableCell className="text-sm">{v.name_override || "—"}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{v.barcode || "—"}</TableCell>
                    <TableCell className="text-center">
                      {bucket === "trash" ? (
                        <StatusChip label="حذف‌شده" tone="neutral" />
                      ) : canUpdate ? (
                        <button type="button" disabled={busy} onClick={() => void toggleActive(v)} className="inline-flex">
                          <StatusChip label={active ? "فعال" : "غیرفعال"} tone={active ? "success" : "neutral"} className="cursor-pointer hover:ring-2 hover:ring-primary/30" />
                        </button>
                      ) : (
                        <StatusChip label={active ? "فعال" : "غیرفعال"} tone={active ? "success" : "neutral"} />
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-0.5">
                        {bucket === "trash" ? (
                          <>
                            {canUpdate ? (
                              <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={busy} onClick={() => void onRestore(v)}>
                                بازیابی
                              </Button>
                            ) : null}
                            {canDelete ? (
                              <Button size="sm" variant="ghost" className="h-8 text-xs text-destructive" disabled={busy} onClick={() => setForceTarget(v)}>
                                حذف دائم
                              </Button>
                            ) : null}
                          </>
                        ) : (
                          <>
                            {canUpdate ? (
                              <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => startEdit(v)}>
                                ویرایش
                              </Button>
                            ) : null}
                            {canDelete ? (
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => setDeleteTarget(v)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف واحد فروش؟</DialogTitle>
            <DialogDescription>SKU «{deleteTarget?.sku}» به سطل حذف می‌رود.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setDeleteTarget(null)}>انصراف</Button>
            <Button variant="destructive" disabled={busy} onClick={() => void onDelete()}>{busy ? "…" : "حذف"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!forceTarget} onOpenChange={(o) => !o && setForceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف دائم؟</DialogTitle>
            <DialogDescription>SKU «{forceTarget?.sku}» برای همیشه پاک می‌شود.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setForceTarget(null)}>انصراف</Button>
            <Button variant="destructive" disabled={busy} onClick={() => void onForceDelete()}>{busy ? "…" : "حذف دائم"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
