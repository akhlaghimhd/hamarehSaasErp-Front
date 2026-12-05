"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FolderTree,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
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

const PAGE_SIZE = 20;

const UOM_OPTIONS = [
  { value: "PCS", label: "عدد (PCS)" },
  { value: "KG", label: "کیلوگرم (KG)" },
  { value: "G", label: "گرم (G)" },
  { value: "M", label: "متر (M)" },
  { value: "L", label: "لیتر (L)" },
  { value: "HR", label: "ساعت (HR)" },
  { value: "DAY", label: "روز (DAY)" },
  { value: "MO", label: "ماه (MO)" },
  { value: "BOX", label: "جعبه (BOX)" },
];

type LifeFilter = "all" | "1" | "2" | "3" | "4";
type KindFilter = "all" | ProductKind;
type SortKey = "code" | "name" | "sku" | "status" | "category";
type SortDir = "asc" | "desc";

type TemplateListRow = ProductTemplateDto & { variants_count?: number };

type CreateForm = {
  kind: ProductKind;
  code: string;
  name: string;
  description: string;
  defaultSku: string;
  categoryId: string;
  baseUom: string;
  isSellable: boolean;
  isPurchasable: boolean;
  isStockable: boolean;
};

const emptyCreate = (): CreateForm => {
  const d = defaultsForKind("physical");
  return {
    kind: "physical",
    code: "",
    name: "",
    description: "",
    defaultSku: "",
    categoryId: "",
    baseUom: d.baseUom,
    isSellable: d.isSellable,
    isPurchasable: d.isPurchasable,
    isStockable: d.isStockable,
  };
};

function formatCreatedAt(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return toFaDigits(
      new Intl.DateTimeFormat("fa-IR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(iso))
    );
  } catch {
    return "—";
  }
}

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
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(emptyCreate());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [catOpen, setCatOpen] = useState(false);
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catSaving, setCatSaving] = useState(false);

  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TemplateListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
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

  const categoryName = useCallback(
    (id?: string | null) => {
      if (!id) return "";
      return categories.find((c) => c.product_category_id === id)?.name ?? "";
    },
    [categories]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (
        q &&
        !r.code?.toLowerCase().includes(q) &&
        !r.name?.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (lifeFilter !== "all" && String(r.lifecycle_status ?? 1) !== lifeFilter) return false;
      if (kindFilter !== "all" && inferKind(r) !== kindFilter) return false;
      if (categoryFilter !== "all") {
        if (categoryFilter === "__none__") {
          if (r.product_category_id) return false;
        } else if (r.product_category_id !== categoryFilter) {
          return false;
        }
      }
      return true;
    });

    const dir = sortDir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      let av = "";
      let bv = "";
      switch (sortKey) {
        case "code":
          av = a.code ?? "";
          bv = b.code ?? "";
          break;
        case "name":
          av = a.name ?? "";
          bv = b.name ?? "";
          break;
        case "sku":
          return (
            ((typeof a.variants_count === "number" ? a.variants_count : 0) -
              (typeof b.variants_count === "number" ? b.variants_count : 0)) *
            dir
          );
        case "status":
          return ((a.lifecycle_status ?? 0) - (b.lifecycle_status ?? 0)) * dir;
        case "category":
          av = categoryName(a.product_category_id) || a.category?.name || "";
          bv = categoryName(b.product_category_id) || b.category?.name || "";
          break;
        default:
          break;
      }
      return av.localeCompare(bv, "fa") * dir;
    });

    return list;
  }, [rows, query, lifeFilter, kindFilter, categoryFilter, sortKey, sortDir, categoryName]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount);
  const pageRows = useMemo(() => {
    const start = (pageSafe - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, pageSafe]);

  useEffect(() => {
    setPage(1);
  }, [query, lifeFilter, kindFilter, categoryFilter, sortKey, sortDir]);

  const variantCount = (row: TemplateListRow) =>
    typeof row.variants_count === "number" ? row.variants_count : row.variants?.length ?? 0;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3" />
    ) : (
      <ArrowDown className="h-3 w-3" />
    );
  };

  const openDetail = (row: TemplateListRow) => {
    setProductFocus(row.product_template_id);
    router.push(PRODUCT_DETAIL_HREF);
  };

  const openCreate = () => {
    setForm(emptyCreate());
    setDirty(false);
    setFormError(null);
    setNewCatName("");
    setOpen(true);
  };

  const closeDrawer = () => {
    if (dirty && !window.confirm("تغییرات ذخیره‌نشده دارید. خارج شوید؟")) return;
    setOpen(false);
    setForm(emptyCreate());
    setDirty(false);
  };

  const applyKind = (kind: ProductKind) => {
    const d = defaultsForKind(kind);
    setForm((f) => ({
      ...f,
      kind,
      baseUom: d.baseUom,
      isSellable: d.isSellable,
      isPurchasable: d.isPurchasable,
      isStockable: d.isStockable,
    }));
    setDirty(true);
  };

  const onCreateInlineCategory = async () => {
    const name = newCatName.trim();
    if (!name) {
      toast.error("نام دسته را وارد کنید.");
      return;
    }
    setCreatingCat(true);
    try {
      const code =
        name
          .replace(/\s+/g, "-")
          .replace(/[^\w\u0600-\u06FF-]/g, "")
          .slice(0, 24) || `CAT-${Date.now().toString(36)}`;
      const created = await productCatalogService.createCategory({ code, name });
      setCategories((prev) => [...prev, created]);
      setForm((f) => ({ ...f, categoryId: created.product_category_id }));
      setNewCatName("");
      setDirty(true);
      toast.success("دسته ایجاد و انتخاب شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد دسته ناموفق بود.");
    } finally {
      setCreatingCat(false);
    }
  };

  const onCreate = async () => {
    if (!form.name.trim() || !form.code.trim()) {
      setFormError("کد و نام الزامی است.");
      return;
    }
    if (rows.some((r) => r.code?.toLowerCase() === form.code.trim().toLowerCase())) {
      setFormError("این کد از قبل در فهرست وجود دارد.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const d = defaultsForKind(form.kind);
      const created = await productCatalogService.createTemplate({
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        product_category_id: form.categoryId || undefined,
        is_stockable: form.isStockable,
        is_sellable: form.isSellable,
        is_purchasable: form.isPurchasable,
        is_manufacturable: d.isManufacturable,
        is_service: d.isService,
        is_digital: d.isDigital,
        is_license: d.isLicense,
        is_subscription: d.isSubscription,
        is_bundle: d.isBundle,
        lifecycle_status: 2,
        base_uom_code: form.baseUom || d.baseUom,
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

  const onCreateCategorySheet = async () => {
    if (!catCode.trim() || !catName.trim()) {
      toast.error("کد و نام دسته الزامی است.");
      return;
    }
    setCatSaving(true);
    try {
      const created = await productCatalogService.createCategory({
        code: catCode.trim(),
        name: catName.trim(),
      });
      setCategories((prev) => [...prev, created]);
      setCatCode("");
      setCatName("");
      toast.success("دسته ثبت شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ثبت دسته ناموفق بود.");
    } finally {
      setCatSaving(false);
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
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-1" onClick={() => setCatOpen(true)}>
              <FolderTree className="h-4 w-4" />
              دسته‌ها
            </Button>
            {canCreate ? (
              <Button className="gap-1" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                افزودن محصول
              </Button>
            ) : null}
          </div>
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
            <SelectItem value="1">پیش‌نویس</SelectItem>
            <SelectItem value="2">فعال</SelectItem>
            <SelectItem value="3">متوقف</SelectItem>
            <SelectItem value="4">منسوخ</SelectItem>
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
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="دسته" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">همه دسته‌ها</SelectItem>
            <SelectItem value="__none__">بدون دسته</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.product_category_id} value={c.product_category_id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-2 rounded-xl border border-border/60 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="text-destructive">{error}</p>
          <Button className="mt-2" size="sm" variant="outline" onClick={() => void load()}>
            تلاش مجدد
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="محصولی یافت نشد"
          description={
            rows.length === 0
              ? "با افزودن محصول سریع شروع کنید؛ جزئیات کامل در صفحه محصول است."
              : "فیلتر یا جستجو نتیجه‌ای نداشت."
          }
          action={
            canCreate && rows.length === 0 ? (
              <Button size="sm" onClick={openCreate}>
                افزودن محصول
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/60">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-right">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1"
                      onClick={() => toggleSort("code")}
                    >
                      کد <SortIcon k="code" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1"
                      onClick={() => toggleSort("name")}
                    >
                      نام <SortIcon k="name" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">نوع</TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1"
                      onClick={() => toggleSort("status")}
                    >
                      وضعیت <SortIcon k="status" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1"
                      onClick={() => toggleSort("category")}
                    >
                      دسته <SortIcon k="category" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">واحد</TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1"
                      onClick={() => toggleSort("sku")}
                    >
                      SKU <SortIcon k="sku" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right hidden sm:table-cell">ایجاد</TableHead>
                  {canDelete ? <TableHead className="w-12" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((row) => {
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
                        <StatusChip label={life.label} tone={life.tone} />
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {row.category?.name ||
                          categoryName(row.product_category_id) ||
                          "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {row.base_uom_code || "—"}
                      </TableCell>
                      <TableCell>{toFaDigits(String(variantCount(row)))}</TableCell>
                      <TableCell className="text-xs text-muted-foreground hidden sm:table-cell">
                        {formatCreatedAt(row.created_at)}
                      </TableCell>
                      {canDelete ? (
                        <TableCell
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(row);
                          }}
                        >
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            aria-label="حذف"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-4 py-2 text-xs text-muted-foreground">
            <span>
              نمایش {toFaDigits(String(pageRows.length))} از{" "}
              {toFaDigits(String(filtered.length))}
              {filtered.length !== rows.length
                ? ` (کل ${toFaDigits(String(rows.length))})`
                : ""}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={pageSafe <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                قبلی
              </Button>
              <span>
                {toFaDigits(String(pageSafe))} / {toFaDigits(String(pageCount))}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={pageSafe >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                بعدی
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Create product */}
      <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : closeDrawer())}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader className="text-right">
            <SheetTitle>افزودن محصول</SheetTitle>
            <SheetDescription>
              حداقل کد و نام کافی است. جزئیات کامل بعداً در صفحه محصول.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-2 overflow-y-auto px-1 py-2">
            <div className="space-y-1">
              <Label>نوع محصول</Label>
              <Select value={form.kind} onValueChange={(v) => applyKind(v as ProductKind)}>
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
              <p className="text-[11px] leading-tight text-muted-foreground">
                {PRODUCT_KIND_OPTIONS.find((o) => o.value === form.kind)?.hint}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              <div className="space-y-1">
                <Label>
                  کد <span className="text-destructive">*</span>
                </Label>
                <Input
                  className="font-mono"
                  value={form.code}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, code: e.target.value }));
                    setDirty(true);
                  }}
                />
              </div>
              <div className="space-y-1">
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
            </div>
            <div className="space-y-1">
              <Label>
                نام <span className="text-destructive">*</span>
              </Label>
              <Input
                value={form.name}
                onChange={(e) => {
                  setForm((f) => ({ ...f, name: e.target.value }));
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label>توضیح کوتاه</Label>
              <Input
                value={form.description}
                onChange={(e) => {
                  setForm((f) => ({ ...f, description: e.target.value }));
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1">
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
              <div className="flex gap-2">
                <Input
                  placeholder="دسته جدید…"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-9 shrink-0"`n                  disabled={creatingCat}
                  onClick={() => void onCreateInlineCategory()}
                >
                  {creatingCat ? <Loader2 className="h-4 w-4 animate-spin" /> : "ایجاد"}
                </Button>
              </div>
            </div>
            <div className="space-y-1">
              <Label>واحد پایه</Label>
              <Select
                value={form.baseUom}
                onValueChange={(v) => {
                  setForm((f) => ({ ...f, baseUom: v }));
                  setDirty(true);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UOM_OPTIONS.map((u) => (
                    <SelectItem key={u.value} value={u.value}>
                      {u.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm">
              {(
                [
                  ["isSellable", "قابل فروش"],
                  ["isPurchasable", "قابل خرید"],
                  ["isStockable", "انبارداری"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form[key]}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, [key]: e.target.checked }));
                      setDirty(true);
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>
          <SheetFooter className="mt-2 gap-2 border-t border-border/40 pt-3">
            <Button variant="outline" disabled={saving} onClick={closeDrawer}>
              انصراف
            </Button>
            <Button disabled={saving} onClick={() => void onCreate()}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ثبت و ادامه"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Categories manager */}
      <Sheet open={catOpen} onOpenChange={setCatOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader className="text-right">
            <SheetTitle>دسته‌بندی محصولات</SheetTitle>
            <SheetDescription>
              دسته‌ها برای فیلتر و گروه‌بندی در کاتالوگ استفاده می‌شوند. ویرایش/حذف دسته در API فعلی
              در دسترس نیست؛ فعلاً ایجاد پشتیبانی می‌شود.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-4 overflow-y-auto py-4">
            <div className="space-y-2 rounded-lg border border-border/60 p-3">
              <p className="text-xs font-medium text-muted-foreground">دسته جدید</p>
              <Input
                className="font-mono"
                placeholder="کد"
                value={catCode}
                onChange={(e) => setCatCode(e.target.value)}
              />
              <Input
                placeholder="نام"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
              <Button
                size="sm"
                disabled={catSaving}
                onClick={() => void onCreateCategorySheet()}
              >
                {catSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ثبت دسته"}
              </Button>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                فهرست ({toFaDigits(String(categories.length))})
              </p>
              {categories.length === 0 ? (
                <p className="text-sm text-muted-foreground">هنوز دسته‌ای ثبت نشده.</p>
              ) : (
                <ul className="divide-y divide-border/50 rounded-lg border border-border/60">
                  {categories.map((c) => (
                    <li
                      key={c.product_category_id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <span className="font-medium">{c.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{c.code}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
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
