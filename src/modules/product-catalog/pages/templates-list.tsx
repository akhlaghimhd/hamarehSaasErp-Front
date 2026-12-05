"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import {
  defaultsForKind,
  inferKind,
  PRODUCT_KIND_OPTIONS,
  type ProductKind,
} from "../lib/product-kind";
import { setProductFocus, PRODUCT_DETAIL_HREF } from "../lib/product-focus";
import {
  LIFECYCLE_OPTIONS,
  lifecycleLabel,
  type ProductCategoryDto,
  type ProductTemplateDto,
} from "../types";
import { usePermission } from "@/auth";
import { PageHeader } from "@/shared/components/layout/page-header";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { EmptyState } from "@/shared/components/feedback/empty-state";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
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

const PERM_VIEW = "product-catalog.template.view";
const PERM_CREATE = "product-catalog.template.create";
const PERM_DELETE = "product-catalog.template.delete";

type LifeFilter = "all" | "1" | "2" | "3" | "4";
type KindFilter = "all" | ProductKind;

/** Template list row may include variants_count from API withCount. */
type TemplateListRow = ProductTemplateDto & { variants_count?: number };

type CreateForm = {
  kind: ProductKind;
  code: string;
  name: string;
  defaultSku: string;
  categoryId: string;
};

const emptyCreate = (): CreateForm => ({
  kind: "physical",
  code: "",
  name: "",
  defaultSku: "",
  categoryId: "",
});

export function ProductTemplatesListPage() {
  const router = useRouter();
  const canView = usePermission(PERM_VIEW);
  const canCreate = usePermission(PERM_CREATE);
  const canDelete = usePermission(PERM_DELETE);

  const [rows, setRows] = useState<TemplateListRow[]>([]);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lifeFilter, setLifeFilter] = useState<LifeFilter>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(emptyCreate());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TemplateListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Do not fetch all tenant SKUs here — listTemplates includes variants_count.
      const [t, c] = await Promise.all([
        productCatalogService.listTemplates(),
        productCatalogService.listCategories().catch(() => [] as ProductCategoryDto[]),
      ]);
      setRows(t as TemplateListRow[]);
      setCategories(c);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "بارگذاری کاتالوگ ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !r.code?.toLowerCase().includes(q) && !r.name?.toLowerCase().includes(q)) return false;
      if (lifeFilter !== "all" && String(r.lifecycle_status ?? 1) !== lifeFilter) return false;
      if (kindFilter !== "all" && inferKind(r) !== kindFilter) return false;
      return true;
    });
  }, [rows, query, lifeFilter, kindFilter]);

  const variantCount = (row: TemplateListRow) =>
    typeof row.variants_count === "number" ? row.variants_count : 0;

  const categoryName = (id?: string | null) =>
    categories.find((c) => c.product_category_id === id)?.name;

  const openDetail = (row: TemplateListRow) => {
    setProductFocus(row.product_template_id);
    router.push(PRODUCT_DETAIL_HREF);
  };

  const openCreate = () => {
    setForm(emptyCreate());
    setDirty(false);
    setFormError(null);
    setOpen(true);
  };

  const closeDrawer = () => {
    if (dirty && !window.confirm("تغییرات ذخیره‌نشده دارید. خارج شوید؟")) return;
    setOpen(false);
    setForm(emptyCreate());
    setDirty(false);
  };

  const onCreate = async () => {
    if (!form.name.trim() || !form.code.trim()) {
      setFormError("کد و نام الزامی است.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const d = defaultsForKind(form.kind);
      const created = await productCatalogService.createTemplate({
        code: form.code.trim(),
        name: form.name.trim(),
        product_category_id: form.categoryId || undefined,
        is_stockable: d.isStockable,
        is_sellable: d.isSellable,
        is_purchasable: d.isPurchasable,
        is_manufacturable: d.isManufacturable,
        is_service: d.isService,
        is_digital: d.isDigital,
        is_license: d.isLicense,
        is_subscription: d.isSubscription,
        is_bundle: d.isBundle,
        lifecycle_status: 2,
        base_uom_code: d.baseUom,
        default_fulfillment_profile: d.fulfillment,
        create_default_variant: true,
        default_sku: form.defaultSku.trim() || form.code.trim(),
      });
      toast.success("محصول ثبت شد. در حال باز کردن جزئیات…");
      setOpen(false);
      setForm(emptyCreate());
      setDirty(false);
      setProductFocus(created.product_template_id);
      await load();
      router.push(PRODUCT_DETAIL_HREF);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "ثبت ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productCatalogService.deleteTemplate(deleteTarget.product_template_id);
      toast.success("محصول حذف شد.");
      setDeleteTarget(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setDeleting(false);
    }
  };

  if (!canView) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        برای مشاهده کاتالوگ محصول مجوز لازم را ندارید.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="کاتالوگ محصول"
        description="فهرست محصولات. برای ویژگی، واحد فروش و قیمت، روی ردیف کلیک کنید."
        actions={
          canCreate ? (
            <Button className="gap-1" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              افزودن محصول
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pr-9"
            placeholder="جستجوی کد یا نام…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select value={lifeFilter} onValueChange={(v) => setLifeFilter(v as LifeFilter)}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="وضعیت" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">همه وضعیت‌ها</SelectItem>
            {LIFECYCLE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={String(o.value)}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={kindFilter} onValueChange={(v) => setKindFilter(v as KindFilter)}>
          <SelectTrigger className="w-[150px]">
            <SelectValue placeholder="نوع" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">همه انواع</SelectItem>
            {PRODUCT_KIND_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="text-destructive">{error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void load()}>
            تلاش مجدد
          </Button>
        </div>
      ) : loading ? (
        <div className="space-y-2 rounded-xl border border-border/70 p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="محصولی ثبت نشده است"
          description="با افزودن محصول سریع شروع کنید؛ جزئیات کامل در صفحه محصول است."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">کد</TableHead>
                <TableHead className="text-right">نام</TableHead>
                <TableHead className="text-right">نوع</TableHead>
                <TableHead className="text-right">وضعیت</TableHead>
                <TableHead className="text-right">دسته</TableHead>
                <TableHead className="text-right">تعداد SKU</TableHead>
                {canDelete ? <TableHead className="w-12" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => {
                const life = lifecycleLabel(row.lifecycle_status);
                const kind = inferKind(row);
                return (
                  <TableRow
                    key={row.product_template_id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => openDetail(row)}
                  >
                    <TableCell className="font-mono text-xs">{row.code}</TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {PRODUCT_KIND_OPTIONS.find((o) => o.value === kind)?.label}
                    </TableCell>
                    <TableCell>
                      <StatusChip tone={life.tone}>{life.label}</StatusChip>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {categoryName(row.product_category_id) || "—"}
                    </TableCell>
                    <TableCell>{toFaDigits(String(variantCount(row)))}</TableCell>
                    {canDelete ? (
                      <TableCell
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(row);
                        }}
                      >
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <div className="border-t border-border/60 px-4 py-2 text-xs text-muted-foreground">
            نمایش {toFaDigits(String(filtered.length))} از {toFaDigits(String(rows.length))}
          </div>
        </div>
      )}

      <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : closeDrawer())}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader className="text-right">
            <SheetTitle>افزودن محصول</SheetTitle>
            <SheetDescription>
              ثبت سریع. پس از ذخیره، صفحهٔ کامل محصول برای ویژگی و قیمت باز می‌شود.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-4 overflow-y-auto py-4">
            <div className="space-y-1.5">
              <Label>نوع *</Label>
              <Select
                value={form.kind}
                onValueChange={(v) => {
                  setForm((f) => ({ ...f, kind: v as ProductKind }));
                  setDirty(true);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_KIND_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>کد *</Label>
              <Input
                className="font-mono"
                value={form.code}
                onChange={(e) => {
                  setForm((f) => ({ ...f, code: e.target.value }));
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>نام *</Label>
              <Input
                value={form.name}
                onChange={(e) => {
                  setForm((f) => ({ ...f, name: e.target.value }));
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>SKU پیش‌فرض</Label>
              <Input
                className="font-mono"
                placeholder="خالی = همان کد"
                value={form.defaultSku}
                onChange={(e) => {
                  setForm((f) => ({ ...f, defaultSku: e.target.value }));
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>دسته</Label>
              <Select
                value={form.categoryId || "__none__"}
                onValueChange={(v) => {
                  setForm((f) => ({ ...f, categoryId: v === "__none__" ? "" : v }));
                  setDirty(true);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="اختیاری" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">بدون دسته</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.product_category_id} value={c.product_category_id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>
          <SheetFooter className="gap-2">
            <Button variant="outline" disabled={saving} onClick={closeDrawer}>
              انصراف
            </Button>
            <Button disabled={saving} onClick={() => void onCreate()}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ثبت و ادامه"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف محصول؟</DialogTitle>
            <DialogDescription>
              «{deleteTarget?.name}» ({deleteTarget?.code}) حذف نرم می‌شود.
            </DialogDescription>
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
    </div>
  );
}
