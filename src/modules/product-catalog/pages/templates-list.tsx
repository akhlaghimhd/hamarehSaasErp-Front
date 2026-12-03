"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import {
  lifecycleLabel,
  type ProductTemplateDto,
  type ProductVariantDto,
} from "../types";
import { usePermission } from "@/auth";
import { PageHeader } from "@/shared/components/layout/page-header";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { EmptyState } from "@/shared/components/feedback/empty-state";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Skeleton } from "@/shared/components/ui/skeleton";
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/shared/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/components/ui/alert-dialog";
import { toFaDigits } from "@/shared/lib/utils";

const PERM_VIEW = "product-catalog.template.view";
const PERM_CREATE = "product-catalog.template.create";
const PERM_UPDATE = "product-catalog.template.update";
const PERM_DELETE = "product-catalog.template.delete";

export function ProductTemplatesListPage() {
  const canView = usePermission(PERM_VIEW);
  const canCreate = usePermission(PERM_CREATE);
  const canUpdate = usePermission(PERM_UPDATE);
  const canDelete = usePermission(PERM_DELETE);

  const [rows, setRows] = useState<ProductTemplateDto[]>([]);
  const [variants, setVariants] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductTemplateDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isStockable, setIsStockable] = useState(true);
  const [isSellable, setIsSellable] = useState(true);
  const [isPurchasable, setIsPurchasable] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<ProductTemplateDto | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    } catch (e) {
      const msg =
        e instanceof Error && e.message
          ? e.message
          : "بارگذاری کاتالوگ محصول ناموفق بود.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.code?.toLowerCase().includes(q) ||
        r.name?.toLowerCase().includes(q)
    );
  }, [rows, query]);

  const variantsByTemplate = useMemo(() => {
    const m = new Map<string, ProductVariantDto[]>();
    for (const v of variants) {
      const tid = v.product_template_id ?? "";
      if (!m.has(tid)) m.set(tid, []);
      m.get(tid)!.push(v);
    }
    return m;
  }, [variants]);

  const resetForm = () => {
    setCode("");
    setName("");
    setDescription("");
    setIsStockable(true);
    setIsSellable(true);
    setIsPurchasable(true);
    setEditing(null);
    setDirty(false);
    setFormError(null);
  };

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (row: ProductTemplateDto) => {
    setEditing(row);
    setCode(row.code);
    setName(row.name);
    setDescription(row.description ?? "");
    setIsStockable(row.is_stockable !== false);
    setIsSellable(row.is_sellable !== false && row.is_saleable !== false);
    setIsPurchasable(row.is_purchasable !== false);
    setDirty(false);
    setFormError(null);
    setOpen(true);
  };

  const closeDrawer = () => {
    if (dirty) {
      const ok = window.confirm("تغییرات ذخیره‌نشده دارید. خارج شوید؟");
      if (!ok) return;
    }
    setOpen(false);
    resetForm();
  };

  const onSubmit = async () => {
    if (!name.trim()) {
      setFormError("نام الزامی است.");
      return;
    }
    if (!editing && !code.trim()) {
      setFormError("کد الزامی است.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await productCatalogService.updateTemplate(editing.product_template_id, {
          name: name.trim(),
          description: description.trim() || null,
          is_stockable: isStockable,
          is_sellable: isSellable,
          is_purchasable: isPurchasable,
        });
        toast.success("قالب محصول به‌روزرسانی شد.");
      } else {
        await productCatalogService.createTemplate({
          code: code.trim(),
          name: name.trim(),
          description: description.trim() || undefined,
          is_stockable: isStockable,
          is_sellable: isSellable,
          is_purchasable: isPurchasable,
          create_default_variant: true,
        });
        toast.success("قالب محصول ایجاد شد.");
      }
      setOpen(false);
      resetForm();
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ذخیره ناموفق بود.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productCatalogService.deleteTemplate(deleteTarget.product_template_id);
      toast.success("قالب محصول حذف شد.");
      setDeleteTarget(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setDeleting(false);
    }
  };

  if (!canView && !loading) {
    return (
      <div className="p-4 md:p-6">
        <EmptyState
          title="دسترسی ندارید"
          description="مجوز مشاهده کاتالوگ محصول برای حساب شما فعال نیست."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="کاتالوگ محصول"
        description="قالب‌ها و واحدهای قابل فروش (Variant)"
        actions={
          canCreate ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="ms-1 h-4 w-4" />
              قالب جدید
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="ps-9"
            placeholder="جستجو در کد یا نام…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "بازنشانی"}
        </Button>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            تلاش مجدد
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2 rounded-lg border border-border/70 p-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-3/4" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={query ? "نتیجه‌ای پیدا نشد" : "قالبی ثبت نشده است"}
          description={
            query
              ? "عبارت جستجو را تغییر دهید."
              : "اولین قالب محصول را بسازید تا variant پیش‌فرض هم ایجاد شود."
          }
          actionLabel={canCreate && !query ? "قالب جدید" : undefined}
          onAction={canCreate && !query ? openCreate : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border/70">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-right">کد</TableHead>
                <TableHead className="text-right">نام</TableHead>
                <TableHead className="text-right">وضعیت</TableHead>
                <TableHead className="text-right">انبار</TableHead>
                <TableHead className="text-right">فروش</TableHead>
                <TableHead className="text-right">Variant</TableHead>
                {(canUpdate || canDelete) && (
                  <TableHead className="w-[100px] text-right">عملیات</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => {
                const life = lifecycleLabel(r.lifecycle_status);
                const vs = variantsByTemplate.get(r.product_template_id) ?? [];
                return (
                  <TableRow key={r.product_template_id}>
                    <TableCell className="font-mono text-xs">{r.code}</TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>
                      <StatusChip label={life.label} tone={life.tone} />
                    </TableCell>
                    <TableCell>{r.is_stockable ? "بله" : "خیر"}</TableCell>
                    <TableCell>
                      {r.is_sellable !== false && r.is_saleable !== false ? "بله" : "خیر"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {toFaDigits(String(vs.length))}
                      {vs[0]?.sku ? (
                        <span className="ms-1 font-mono text-xs text-foreground">
                          ({vs[0].sku}
                          {vs.length > 1 ? "، …" : ""})
                        </span>
                      ) : null}
                    </TableCell>
                    {(canUpdate || canDelete) && (
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {canUpdate ? (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              title="ویرایش"
                              onClick={() => openEdit(r)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive"
                              title="حذف"
                              onClick={() => setDeleteTarget(r)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {!loading && variants.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">همهٔ Variantها</h2>
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-right">SKU</TableHead>
                  <TableHead className="text-right">variant_id</TableHead>
                  <TableHead className="text-right">فعال</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variants.map((v) => (
                  <TableRow key={v.product_variant_id}>
                    <TableCell>{v.sku ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{v.product_variant_id}</TableCell>
                    <TableCell>
                      <StatusChip
                        label={v.is_active === false ? "غیرفعال" : "فعال"}
                        tone={v.is_active === false ? "neutral" : "success"}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}

      <Sheet
        open={open}
        onOpenChange={(v) => {
          if (v) setOpen(true);
          else closeDrawer();
        }}
      >
        <SheetContent side="left" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing ? "ویرایش قالب محصول" : "قالب محصول جدید"}</SheetTitle>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
            <div className="space-y-2">
              <Label htmlFor="pc-code">کد</Label>
              <Input
                id="pc-code"
                value={code}
                disabled={!!editing}
                onChange={(e) => {
                  setCode(e.target.value);
                  setDirty(true);
                }}
                placeholder="مثلاً PROD-001"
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
            <div className="space-y-2">
              <Label htmlFor="pc-desc">توضیح</Label>
              <Input
                id="pc-desc"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-3 rounded-lg border border-border/60 p-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isStockable}
                  onCheckedChange={(c) => {
                    setIsStockable(c === true);
                    setDirty(true);
                  }}
                />
                قابل انبارداری
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isSellable}
                  onCheckedChange={(c) => {
                    setIsSellable(c === true);
                    setDirty(true);
                  }}
                />
                قابل فروش
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isPurchasable}
                  onCheckedChange={(c) => {
                    setIsPurchasable(c === true);
                    setDirty(true);
                  }}
                />
                قابل خرید
              </label>
            </div>
          </div>
          <SheetFooter className="mt-8 gap-2">
            <Button variant="outline" onClick={closeDrawer} disabled={saving}>
              انصراف
            </Button>
            <Button onClick={() => void onSubmit()} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="ms-1 h-4 w-4 animate-spin" />
                  در حال ذخیره…
                </>
              ) : (
                "ذخیره"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(v) => {
          if (!v) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف قالب محصول</AlertDialogTitle>
            <AlertDialogDescription>
              قالب «{deleteTarget?.name}» ({deleteTarget?.code}) حذف نرم می‌شود. این عمل را تأیید
              می‌کنید؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>انصراف</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? "در حال حذف…" : "حذف"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
