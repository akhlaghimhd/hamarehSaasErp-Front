"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import { usePermission } from "@/auth";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Separator } from "@/shared/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shared/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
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
  template: ProductTemplateDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
};

/**
 * مدیریت واحدهای فروش (Variant/SKU) یک قالب.
 * رنگ/سایز ساخت‌یافته Attribute در موج بعدی؛ فعلاً با SKU و نام متمایز (مثلاً RED-42).
 */
export function VariantsSheet({ template, open, onOpenChange, onChanged }: Props) {
  const canCreate = usePermission(PERM_V_CREATE);
  const canUpdate = usePermission(PERM_V_UPDATE);
  const canDelete = usePermission(PERM_V_DELETE);

  const [rows, setRows] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<VariantForm>(emptyVariant);
  const [editing, setEditing] = useState<ProductVariantDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    if (!template) return;
    setLoading(true);
    try {
      setRows(await productCatalogService.listVariants(template.product_template_id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری variant ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template]);

  useEffect(() => {
    if (open && template) {
      void load();
      setShowForm(false);
      setEditing(null);
      setForm(emptyVariant());
    }
  }, [open, template, load]);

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
    if (!template) return;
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
        weight_net: form.weightNet === "" ? null : Number(form.weightNet),
        weight_gross: form.weightGross === "" ? null : Number(form.weightGross),
        weight_uom_code: form.weightUom.trim() || undefined,
      };
      if (editing) {
        await productCatalogService.updateVariant(editing.product_variant_id, payload);
        toast.success("Variant به‌روزرسانی شد.");
      } else {
        await productCatalogService.createVariant(template.product_template_id, payload);
        toast.success("Variant ایجاد شد.");
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyVariant());
      await load();
      onChanged?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ذخیره variant ناموفق بود.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productCatalogService.deleteVariant(deleteTarget.product_variant_id);
      toast.success("Variant حذف شد.");
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ممکن نیست (حداقل یک variant لازم است).");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          <SheetHeader className="space-y-1 border-b border-border/60 px-5 py-4 text-right">
            <SheetTitle>واحدهای فروش (Variant)</SheetTitle>
            <SheetDescription>
              {template ? (
                <>
                  قالب <span className="font-medium text-foreground">{template.name}</span>{" "}
                  <span className="font-mono text-xs">({template.code})</span>
                  <br />
                  هر SKU یک واحد قابل فروش است (مثلاً رنگ قرمز / سایز ۴۲). قیمت جدا در ماژول قیمت‌گذاری
                  روی همین variant_id ثبت می‌شود.
                </>
              ) : null}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {loading ? "بارگذاری…" : `${toFaDigits(String(rows.length))} واحد`}
              </p>
              {canCreate ? (
                <Button size="sm" className="gap-1" onClick={startCreate}>
                  <Plus className="h-4 w-4" />
                  Variant جدید
                </Button>
              ) : null}
            </div>

            {showForm ? (
              <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                <h4 className="text-sm font-semibold">
                  {editing ? "ویرایش Variant" : "Variant جدید"}
                </h4>
                {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5 col-span-2 sm:col-span-1">
                    <Label>
                      SKU <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      className="h-9 font-mono text-xs"
                      value={form.sku}
                      onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                      placeholder="SHOE-RED-42"
                    />
                  </div>
                  <div className="space-y-1.5 col-span-2 sm:col-span-1">
                    <Label>بارکد</Label>
                    <Input
                      className="h-9 font-mono text-xs"
                      value={form.barcode}
                      onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>نام متمایز (رنگ / مدل / …)</Label>
                  <Input
                    className="h-9"
                    value={form.nameOverride}
                    onChange={(e) => setForm((f) => ({ ...f, nameOverride: e.target.value }))}
                    placeholder="قرمز — سایز ۴۲"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    ماتریس ویژگی ساخت‌یافته (Attribute) در موج بعد؛ تا آن زمان نام و SKU را توصیفی بگذارید.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1.5">
                    <Label>وزن خالص</Label>
                    <Input
                      className="h-9"
                      type="number"
                      value={form.weightNet}
                      onChange={(e) => setForm((f) => ({ ...f, weightNet: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>وزن ناخالص</Label>
                    <Input
                      className="h-9"
                      type="number"
                      value={form.weightGross}
                      onChange={(e) => setForm((f) => ({ ...f, weightGross: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>واحد وزن</Label>
                    <Input
                      className="h-9"
                      value={form.weightUom}
                      onChange={(e) => setForm((f) => ({ ...f, weightUom: e.target.value }))}
                      placeholder="KG"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-sm">
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={form.isActive}
                      onCheckedChange={(c) => setForm((f) => ({ ...f, isActive: c === true }))}
                    />
                    فعال
                  </label>
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={form.requiresBatch}
                      onCheckedChange={(c) =>
                        setForm((f) => ({ ...f, requiresBatch: c === true }))
                      }
                    />
                    نیاز به بچ
                  </label>
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={form.requiresSerial}
                      onCheckedChange={(c) =>
                        setForm((f) => ({ ...f, requiresSerial: c === true }))
                      }
                    />
                    نیاز به سریال
                  </label>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => void onSave()} disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ذخیره"}
                  </Button>
                  <Button
                    size="sm"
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

            <Separator />

            {loading ? (
              <p className="text-sm text-muted-foreground">در حال بارگذاری…</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">هنوز variantای ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border/70">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="text-right">SKU</TableHead>
                      <TableHead className="text-right">نام</TableHead>
                      <TableHead className="text-right">وضعیت</TableHead>
                      {(canUpdate || canDelete) && (
                        <TableHead className="w-[88px] text-right">عملیات</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((v) => (
                      <TableRow key={v.product_variant_id}>
                        <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                        <TableCell className="text-sm">{v.name_override || "—"}</TableCell>
                        <TableCell>
                          <StatusChip
                            label={v.is_active === false ? "غیرفعال" : "فعال"}
                            tone={v.is_active === false ? "neutral" : "success"}
                          />
                        </TableCell>
                        {(canUpdate || canDelete) && (
                          <TableCell>
                            <div className="flex justify-end gap-0.5">
                              {canUpdate ? (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
                                  onClick={() => startEdit(v)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              ) : null}
                              {canDelete ? (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-destructive"
                                  onClick={() => setDeleteTarget(v)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف Variant</DialogTitle>
            <DialogDescription>
              SKU «{deleteTarget?.sku}» حذف شود؟ حداقل یک variant برای هر قالب باقی می‌ماند.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void onDelete()}>
              {deleting ? "…" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
