"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Boxes, Layers, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import { VariantsSheet } from "../components/variants-sheet";
import {
  defaultsForKind,
  inferKind,
  PRODUCT_KIND_OPTIONS,
  type ProductKind,
} from "../lib/product-kind";
import {
  FULFILLMENT_OPTIONS,
  LIFECYCLE_OPTIONS,
  lifecycleLabel,
  type ProductCategoryDto,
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
type KindFilter = "all" | ProductKind;

type FormState = {
  kind: ProductKind;
  code: string;
  name: string;
  description: string;
  categoryId: string;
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
  showAdvanced: boolean;
};

const emptyForm = (): FormState => {
  const d = defaultsForKind("physical");
  return {
    kind: "physical",
    code: "",
    name: "",
    description: "",
    categoryId: "",
    defaultSku: "",
    baseUom: d.baseUom,
    taxCategory: "",
    lifecycleStatus: 2,
    fulfillment: d.fulfillment,
    isStockable: d.isStockable,
    isSellable: d.isSellable,
    isPurchasable: d.isPurchasable,
    isManufacturable: d.isManufacturable,
    isService: d.isService,
    isDigital: d.isDigital,
    isLicense: d.isLicense,
    isSubscription: d.isSubscription,
    isBundle: d.isBundle,
    createDefaultVariant: true,
    showAdvanced: false,
  };
};

function formFromRow(row: ProductTemplateDto): FormState {
  const kind = inferKind(row);
  return {
    kind,
    code: row.code,
    name: row.name,
    description: row.description ?? "",
    categoryId: row.product_category_id ?? "",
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
    showAdvanced: false,
  };
}

export function ProductTemplatesListPage() {
  const canView = usePermission(PERM_VIEW);
  const canCreate = usePermission(PERM_CREATE);
  const canUpdate = usePermission(PERM_UPDATE);
  const canDelete = usePermission(PERM_DELETE);

  const [rows, setRows] = useState<ProductTemplateDto[]>([]);
  const [variants, setVariants] = useState<ProductVariantDto[]>([]);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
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
  const [variantsFocus, setVariantsFocus] = useState<ProductTemplateDto | null>(null);

  const patchForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const applyKind = (kind: ProductKind) => {
    const d = defaultsForKind(kind);
    setForm((prev) => ({
      ...prev,
      kind,
      isStockable: d.isStockable,
      isSellable: d.isSellable,
      isPurchasable: d.isPurchasable,
      isManufacturable: d.isManufacturable,
      isService: d.isService,
      isDigital: d.isDigital,
      isLicense: d.isLicense,
      isSubscription: d.isSubscription,
      isBundle: d.isBundle,
      fulfillment: d.fulfillment,
      baseUom: prev.baseUom && prev.kind === kind ? prev.baseUom : d.baseUom,
    }));
    setDirty(true);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, v, c] = await Promise.all([
        productCatalogService.listTemplates(),
        productCatalogService.listVariants().catch(() => [] as ProductVariantDto[]),
        productCatalogService.listCategories().catch(() => [] as ProductCategoryDto[]),
      ]);
      setRows(t);
      setVariants(v);
      setCategories(c);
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
      if (q && !r.code?.toLowerCase().includes(q) && !r.name?.toLowerCase().includes(q)) return false;
      if (lifeFilter !== "all" && String(r.lifecycle_status ?? 1) !== lifeFilter) return false;
      if (kindFilter !== "all" && inferKind(r) !== kindFilter) return false;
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

  const categoryName = (id?: string | null) =>
    categories.find((c) => c.product_category_id === id)?.name;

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
    if (dirty && !window.confirm("تغییرات ذخیره‌نشده دارید. خارج شوید؟")) return;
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
        product_category_id: form.categoryId || undefined,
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
        toast.success("قالب محصول ایجاد شد. از آیکن لایه‌ها Variant و قیمت را مدیریت کنید.");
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
        <EmptyState title="دسترسی ندارید" description="مجوز مشاهده کاتالوگ محصول فعال نیست." />
      </div>
    );
  }

  return (
    <div className="space-y-4 p-3 md:p-4">
      <PageHeader
        title="کاتالوگ محصول"
        description="نوع محصول را انتخاب کنید، قالب را بسازید، سپس با لایه‌ها واحد فروش (SKU) و قیمت را مدیریت کنید."
        actions={
          canCreate ? (
            <Button size="sm" className="gap-1.5" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              افزودن محصول
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="relative min-w-[200px] max-w-md flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 ps-9" placeholder="کد یا نام…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={lifeFilter} onValueChange={(v) => setLifeFilter(v as LifeFilter)}>
            <SelectTrigger className="h-9 w-[140px]"><SelectValue placeholder="وضعیت" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همه وضعیت‌ها</SelectItem>
              {LIFECYCLE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={kindFilter} onValueChange={(v) => setKindFilter(v as KindFilter)}>
            <SelectTrigger className="h-9 w-[150px]"><SelectValue placeholder="نوع" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همه انواع</SelectItem>
              {PRODUCT_KIND_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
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
          <Button size="sm" variant="outline" onClick={() => void load()}>تلاش مجدد</Button>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2 rounded-xl border border-border/70 bg-card p-3">
          <Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title={query ? "نتیجه‌ای پیدا نشد" : "محصولی ثبت نشده است"}
          description="نوع (فیزیکی، خدمت، دیجیتال، …) را انتخاب کنید و قالب بسازید."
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
                  <TableHead className="text-right">نوع</TableHead>
                  <TableHead className="text-right">دسته</TableHead>
                  <TableHead className="text-right">وضعیت</TableHead>
                  <TableHead className="text-right">SKU</TableHead>
                  <TableHead className="w-[120px] text-right">عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const life = lifecycleLabel(r.lifecycle_status);
                  const vs = variantsByTemplate.get(r.product_template_id) ?? [];
                  const kind = inferKind(r);
                  const kindLabel = PRODUCT_KIND_OPTIONS.find((o) => o.value === kind)?.label ?? kind;
                  return (
                    <TableRow key={r.product_template_id}>
                      <TableCell className="font-mono text-xs">{r.code}</TableCell>
                      <TableCell className="max-w-[200px] truncate font-medium">{r.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{kindLabel}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {categoryName(r.product_category_id) || "—"}
                      </TableCell>
                      <TableCell><StatusChip label={life.label} tone={life.tone} /></TableCell>
                      <TableCell className="text-muted-foreground">
                        {toFaDigits(String(vs.length))}
                        {vs[0]?.sku ? (
                          <span className="ms-1 font-mono text-xs text-foreground">
                            ({vs[0].sku}{vs.length > 1 ? "، …" : ""})
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-0.5">
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="واحدهای فروش و قیمت" onClick={() => setVariantsFocus(r)}>
                            <Layers className="h-3.5 w-3.5" />
                          </Button>
                          {canUpdate ? (
                            <Button size="icon" variant="ghost" className="h-8 w-8" title="ویرایش" onClick={() => openEdit(r)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="حذف" onClick={() => setDeleteTarget(r)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
            نمایش {toFaDigits("1")}–{toFaDigits(String(filtered.length))} از {toFaDigits(String(filtered.length))}
          </div>
        </div>
      )}

      <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : closeDrawer())}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="space-y-1 border-b border-border/60 px-5 py-4 text-right">
            <SheetTitle>{editing ? "ویرایش محصول" : "افزودن محصول"}</SheetTitle>
            <SheetDescription>
              اول نوع را مشخص کنید؛ فیلدهای مرتبط خودکار تنظیم می‌شوند. جزئیات پیشرفته اختیاری است.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">نوع محصول</h3>
              <div className="grid grid-cols-1 gap-2">
                {PRODUCT_KIND_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => applyKind(o.value)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-right transition-colors",
                      form.kind === o.value
                        ? "border-primary bg-primary/5"
                        : "border-border/60 hover:bg-muted/40"
                    )}
                  >
                    <div className="text-sm font-medium">{o.label}</div>
                    <div className="text-[11px] text-muted-foreground">{o.hint}</div>
                  </button>
                ))}
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">هویت</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>کد *</Label>
                  <Input className="h-9 font-mono text-xs" value={form.code} disabled={!!editing} onChange={(e) => patchForm("code", e.target.value)} placeholder="SHOE-RUN" />
                </div>
                <div className="space-y-1.5">
                  <Label>SKU پیش‌فرض</Label>
                  <Input className="h-9 font-mono text-xs" value={form.defaultSku} disabled={!!editing} onChange={(e) => patchForm("defaultSku", e.target.value)} placeholder="اختیاری" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>نام *</Label>
                <Input className="h-9" value={form.name} onChange={(e) => patchForm("name", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>دسته</Label>
                <Select
                  value={form.categoryId || "__none"}
                  onValueChange={(v) => patchForm("categoryId", v === "__none" ? "" : v)}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="بدون دسته" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">بدون دسته</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.product_category_id} value={c.product_category_id}>
                        {c.name} ({c.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {categories.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">هنوز دسته‌ای نیست؛ می‌توانید بعداً از API/مدیریت دسته اضافه کنید.</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label>توضیح</Label>
                <Input className="h-9" value={form.description} onChange={(e) => patchForm("description", e.target.value)} />
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">عملیاتی</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>چرخه عمر</Label>
                  <Select value={String(form.lifecycleStatus)} onValueChange={(v) => patchForm("lifecycleStatus", Number(v))}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {LIFECYCLE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>واحد پایه</Label>
                  <Input className="h-9" value={form.baseUom} onChange={(e) => patchForm("baseUom", e.target.value)} />
                </div>
              </div>
              {!editing ? (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Checkbox checked={form.createDefaultVariant} onCheckedChange={(c) => patchForm("createDefaultVariant", c === true)} />
                  ساخت خودکار یک Variant پیش‌فرض
                </label>
              ) : null}
            </section>

            <button
              type="button"
              className="text-xs text-primary underline-offset-2 hover:underline"
              onClick={() => patchForm("showAdvanced", !form.showAdvanced)}
            >
              {form.showAdvanced ? "مخفی کردن جزئیات پیشرفته" : "نمایش جزئیات پیشرفته (پرچم‌ها و تحویل)"}
            </button>

            {form.showAdvanced ? (
              <section className="space-y-3 rounded-lg border border-border/60 p-3">
                <div className="space-y-1.5">
                  <Label>پروفایل تحویل</Label>
                  <Select value={String(form.fulfillment)} onValueChange={(v) => patchForm("fulfillment", Number(v))}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FULFILLMENT_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>کد مالیاتی</Label>
                  <Input className="h-9" value={form.taxCategory} onChange={(e) => patchForm("taxCategory", e.target.value)} />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {([
                    ["isStockable", "قابل انبارداری"],
                    ["isSellable", "قابل فروش"],
                    ["isPurchasable", "قابل خرید"],
                    ["isManufacturable", "قابل تولید"],
                    ["isService", "خدمت"],
                    ["isDigital", "دیجیتال"],
                    ["isLicense", "لایسنس"],
                    ["isSubscription", "اشتراک"],
                    ["isBundle", "بسته ترکیبی"],
                  ] as const).map(([key, label]) => (
                    <label key={key} className={cn("flex cursor-pointer items-center gap-2 rounded-md border border-border/50 px-2 py-1.5 text-sm", form[key] && "border-primary/40 bg-primary/5")}>
                      <Checkbox checked={form[key]} onCheckedChange={(c) => patchForm(key, c === true)} />
                      {label}
                    </label>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          <SheetFooter className="mt-auto flex-row gap-2 border-t border-border/60 px-5 py-3 sm:justify-start">
            <Button onClick={() => void onSubmit()} disabled={saving}>
              {saving ? "ذخیره…" : editing ? "ذخیره تغییرات" : "ثبت محصول"}
            </Button>
            <Button variant="outline" onClick={closeDrawer} disabled={saving}>انصراف</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف قالب محصول</DialogTitle>
            <DialogDescription>قالب «{deleteTarget?.name}» و variantهایش حذف نرم می‌شوند.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>انصراف</Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>{deleting ? "…" : "حذف"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VariantsSheet
        template={variantsFocus}
        open={!!variantsFocus}
        onOpenChange={(v) => {
          if (!v) setVariantsFocus(null);
        }}
        onChanged={() => void load()}
      />
    </div>
  );
}
