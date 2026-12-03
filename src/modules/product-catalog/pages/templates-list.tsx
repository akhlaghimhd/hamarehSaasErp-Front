"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Boxes,
} from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import {
  FULFILLMENT_OPTIONS,
  LIFECYCLE_OPTIONS,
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
import { Separator } from "@/shared/components/ui/separator";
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
import { cn, toFaDigits } from "@/shared/lib/utils";

const PERM_VIEW = "product-catalog.template.view";
const PERM_CREATE = "product-catalog.template.create";
const PERM_UPDATE = "product-catalog.template.update";
const PERM_DELETE = "product-catalog.template.delete";

type LifeFilter = "all" | "1" | "2" | "3" | "4";
type KindFilter = "all" | "stockable" | "sellable" | "service";

type FormState = {
  code: string;
  name: string;
  description: string;
  defaultSku: string;
  baseUom: string;
  taxCategory: string;
  lifecycleStatus: number;
  fulfillment: number;
  isStockable: boolean;
  isSellable: boolean;
  isPurchasable: boolean;
  isManufacturable: boolean;
  isService: boolean;
  isDigital: boolean;
  isLicense: boolean;
  isSubscription: boolean;
  isBundle: boolean;
  createDefaultVariant: boolean;
};

const emptyForm = (): FormState => ({
  code: "",
  name: "",
  description: "",
  defaultSku: "",
  baseUom: "EA",
  taxCategory: "",
  lifecycleStatus: 2,
  fulfillment: 1,
  isStockable: true,
  isSellable: true,
  isPurchasable: true,
  isManufacturable: false,
  isService: false,
  isDigital: false,
  isLicense: false,
  isSubscription: false,
  isBundle: false,
  createDefaultVariant: true,
});

function formFromRow(row: ProductTemplateDto): FormState {
  return {
    code: row.code,
    name: row.name,
    description: row.description ?? "",
    defaultSku: "",
    baseUom: row.base_uom_code || "EA",
    taxCategory: row.tax_category_code || "",
    lifecycleStatus: row.lifecycle_status ?? 2,
    fulfillment: row.default_fulfillment_profile ?? 1,
    isStockable: row.is_stockable !== false,
    isSellable: row.is_sellable !== false && row.is_saleable !== false,
    isPurchasable: row.is_purchasable !== false,
    isManufacturable: !!row.is_manufacturable,
    isService: !!row.is_service,
    isDigital: !!row.is_digital,
    isLicense: !!row.is_license,
    isSubscription: !!row.is_subscription,
    isBundle: !!row.is_bundle,
    createDefaultVariant: true,
  };
}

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
  const [lifeFilter, setLifeFilter] = useState<LifeFilter>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductTemplateDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const [deleteTarget, setDeleteTarget] = useState<ProductTemplateDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const patchForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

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
      setError(e instanceof Error && e.message ? e.message : "بارگذاری کاتالوگ محصول ناموفق بود.");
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
      if (q && !r.code?.toLowerCase().includes(q) && !r.name?.toLowerCase().includes(q)) {
        return false;
      }
      if (lifeFilter !== "all" && String(r.lifecycle_status ?? 1) !== lifeFilter) return false;
      if (kindFilter === "stockable" && r.is_stockable === false) return false;
      if (kindFilter === "sellable" && r.is_sellable === false && r.is_saleable === false)
        return false;
      if (kindFilter === "service" && !r.is_service) return false;
      return true;
    });
  }, [rows, query, lifeFilter, kindFilter]);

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
    setForm(emptyForm());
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
    setForm(formFromRow(row));
    setDirty(false);
    setFormError(null);
    setOpen(true);
  };

  const closeDrawer = () => {
    if (dirty) {
      if (!window.confirm("تغییرات ذخیره‌نشده دارید. خارج شوید؟")) return;
    }
    setOpen(false);
    resetForm();
  };

  const onSubmit = async () => {
    if (!form.name.trim()) {
      setFormError("نام الزامی است.");
      return;
    }
    if (!editing && !form.code.trim()) {
      setFormError("کد الزامی است.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const common = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        is_stockable: form.isStockable,
        is_sellable: form.isSellable,
        is_purchasable: form.isPurchasable,
        is_manufacturable: form.isManufacturable,
        is_service: form.isService,
        is_digital: form.isDigital,
        is_license: form.isLicense,
        is_subscription: form.isSubscription,
        is_bundle: form.isBundle,
        lifecycle_status: form.lifecycleStatus,
        base_uom_code: form.baseUom.trim() || "EA",
        tax_category_code: form.taxCategory.trim() || undefined,
        default_fulfillment_profile: form.fulfillment,
      };
      if (editing) {
        await productCatalogService.updateTemplate(editing.product_template_id, common);
        toast.success("قالب محصول به‌روزرسانی شد.");
      } else {
        await productCatalogService.createTemplate({
          code: form.code.trim(),
          ...common,
          create_default_variant: form.createDefaultVariant,
          default_sku: form.defaultSku.trim() || undefined,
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
    <div className="space-y-4 p-3 md:p-4">
      <PageHeader
        title="کاتالوگ محصول"
        description="قالب‌ها و واحدهای قابل فروش را تعریف کنید؛ نوع فیزیکی، خدمت، دیجیتال و ترکیبی پشتیبانی می‌شود."
        actions={
          canCreate ? (
            <Button size="sm" className="gap-1.5" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              افزودن محصول
            </Button>
          ) : null
        }
      />

      {/* نوار ابزار — هم‌سبک صفحه کاربران */}
      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="relative min-w-[200px] max-w-md flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-9 ps-9"
            placeholder="کد یا نام…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={lifeFilter} onValueChange={(v) => setLifeFilter(v as LifeFilter)}>
            <SelectTrigger className="h-9 w-[140px]">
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
            <SelectTrigger className="h-9 w-[140px]">
              <SelectValue placeholder="نوع" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همه انواع</SelectItem>
              <SelectItem value="stockable">انباردار</SelectItem>
              <SelectItem value="sellable">قابل فروش</SelectItem>
              <SelectItem value="service">خدمت</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" className="h-9" onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "بازنشانی"}
          </Button>
        </div>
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
        <div className="space-y-2 rounded-xl border border-border/70 bg-card p-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title={query || lifeFilter !== "all" || kindFilter !== "all" ? "نتیجه‌ای پیدا نشد" : "محصولی ثبت نشده است"}
          description={
            query || lifeFilter !== "all" || kindFilter !== "all"
              ? "فیلتر یا عبارت جستجو را تغییر دهید."
              : "اولین قالب را با مشخصات نوع، واحد و variant پیش‌فرض بسازید."
          }
          actionLabel={canCreate && !query ? "افزودن محصول" : undefined}
          onAction={canCreate && !query ? openCreate : undefined}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-right">کد</TableHead>
                  <TableHead className="text-right">نام</TableHead>
                  <TableHead className="text-right">وضعیت</TableHead>
                  <TableHead className="text-right">واحد</TableHead>
                  <TableHead className="text-right">نوع</TableHead>
                  <TableHead className="text-right">SKU / Variant</TableHead>
                  {(canUpdate || canDelete) && (
                    <TableHead className="w-[96px] text-right">عملیات</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const life = lifecycleLabel(r.lifecycle_status);
                  const vs = variantsByTemplate.get(r.product_template_id) ?? [];
                  const kinds: string[] = [];
                  if (r.is_stockable !== false) kinds.push("انبار");
                  if (r.is_sellable !== false && r.is_saleable !== false) kinds.push("فروش");
                  if (r.is_service) kinds.push("خدمت");
                  if (r.is_digital || r.is_license) kinds.push("دیجیتال");
                  if (r.is_subscription) kinds.push("اشتراک");
                  if (r.is_bundle) kinds.push("بسته");
                  if (r.is_manufacturable) kinds.push("تولید");
                  return (
                    <TableRow key={r.product_template_id}>
                      <TableCell className="font-mono text-xs">{r.code}</TableCell>
                      <TableCell className="max-w-[220px] truncate font-medium">{r.name}</TableCell>
                      <TableCell>
                        <StatusChip label={life.label} tone={life.tone} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {r.base_uom_code || "EA"}
                      </TableCell>
                      <TableCell className="max-w-[160px] text-xs text-muted-foreground">
                        {kinds.length ? kinds.join(" · ") : "—"}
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
                          <div className="flex items-center justify-end gap-0.5">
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
          <div className="flex items-center justify-between border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
            <span>
              نمایش {toFaDigits("1")}–{toFaDigits(String(filtered.length))} از{" "}
              {toFaDigits(String(filtered.length))}
            </span>
          </div>
        </div>
      )}

      {/* Drawer ایجاد/ویرایش — الگوی اعضا: از سمت راست، سکشن‌بندی، فوتر اکشن */}
      <Sheet
        open={open}
        onOpenChange={(v) => {
          if (v) setOpen(true);
          else closeDrawer();
        }}
      >
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="space-y-1 border-b border-border/60 px-5 py-4 text-right">
            <SheetTitle>{editing ? "ویرایش محصول" : "افزودن محصول"}</SheetTitle>
            <SheetDescription>
              مشخصات قالب، نوع کالا/خدمت و variant پیش‌فرض را وارد کنید.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">هویت</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pc-code">
                    کد <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="pc-code"
                    className="h-9 font-mono text-xs"
                    value={form.code}
                    disabled={!!editing}
                    onChange={(e) => patchForm("code", e.target.value)}
                    placeholder="PROD-001"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pc-sku">SKU پیش‌فرض</Label>
                  <Input
                    id="pc-sku"
                    className="h-9 font-mono text-xs"
                    value={form.defaultSku}
                    disabled={!!editing}
                    onChange={(e) => patchForm("defaultSku", e.target.value)}
                    placeholder="اختیاری"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-name">
                  نام <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="pc-name"
                  className="h-9"
                  value={form.name}
                  onChange={(e) => patchForm("name", e.target.value)}
                  placeholder="نام نمایشی محصول"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-desc">توضیح</Label>
                <Input
                  id="pc-desc"
                  className="h-9"
                  value={form.description}
                  onChange={(e) => patchForm("description", e.target.value)}
                  placeholder="شرح کوتاه"
                />
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">عملیاتی</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>وضعیت چرخه عمر</Label>
                  <Select
                    value={String(form.lifecycleStatus)}
                    onValueChange={(v) => patchForm("lifecycleStatus", Number(v))}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LIFECYCLE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={String(o.value)}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pc-uom">واحد پایه</Label>
                  <Input
                    id="pc-uom"
                    className="h-9"
                    value={form.baseUom}
                    onChange={(e) => patchForm("baseUom", e.target.value)}
                    placeholder="EA"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>پروفایل تحویل</Label>
                  <Select
                    value={String(form.fulfillment)}
                    onValueChange={(v) => patchForm("fulfillment", Number(v))}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FULFILLMENT_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={String(o.value)}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pc-tax">کد مالیاتی</Label>
                  <Input
                    id="pc-tax"
                    className="h-9"
                    value={form.taxCategory}
                    onChange={(e) => patchForm("taxCategory", e.target.value)}
                    placeholder="اختیاری"
                  />
                </div>
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">نوع و قابلیت‌ها</h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    ["isStockable", "قابل انبارداری"],
                    ["isSellable", "قابل فروش"],
                    ["isPurchasable", "قابل خرید"],
                    ["isManufacturable", "قابل تولید"],
                    ["isService", "خدمت"],
                    ["isDigital", "دیجیتال"],
                    ["isLicense", "لایسنس"],
                    ["isSubscription", "اشتراک"],
                    ["isBundle", "بسته ترکیبی"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm",
                      form[key] && "border-primary/40 bg-primary/5"
                    )}
                  >
                    <Checkbox
                      checked={form[key]}
                      onCheckedChange={(c) => patchForm(key, c === true)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {!editing ? (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Checkbox
                    checked={form.createDefaultVariant}
                    onCheckedChange={(c) => patchForm("createDefaultVariant", c === true)}
                  />
                  ساخت خودکار variant پیش‌فرض
                </label>
              ) : null}
            </section>
          </div>

          <SheetFooter className="mt-auto flex-row gap-2 border-t border-border/60 px-5 py-3 sm:justify-start">
            <Button onClick={() => void onSubmit()} disabled={saving} className="min-w-[100px]">
              {saving ? (
                <>
                  <Loader2 className="ms-1 h-4 w-4 animate-spin" />
                  ذخیره…
                </>
              ) : editing ? (
                "ذخیره تغییرات"
              ) : (
                "ثبت محصول"
              )}
            </Button>
            <Button variant="outline" onClick={closeDrawer} disabled={saving}>
              انصراف
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف قالب محصول</DialogTitle>
            <DialogDescription>
              قالب «{deleteTarget?.name}» ({deleteTarget?.code}) حذف نرم می‌شود. تأیید می‌کنید؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
              {deleting ? "در حال حذف…" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
