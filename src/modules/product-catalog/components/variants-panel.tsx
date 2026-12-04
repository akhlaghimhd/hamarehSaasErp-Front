"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  Banknote,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import { pricingService, type PriceListDto } from "@/modules/pricing/services/pricing-service";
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
import { cn, toFaDigits } from "@/shared/lib/utils";

const PERM_V_CREATE = "product-catalog.variant.create";
const PERM_V_UPDATE = "product-catalog.variant.update";
const PERM_V_DELETE = "product-catalog.variant.delete";
const PAGE_SIZES = [10, 25, 50, 100] as const;

type SortKey = "sku" | "name" | "status" | "created";
type SortDir = "asc" | "desc";

type VariantForm = {
  sku: string;
  barcode: string;
  nameOverride: string;
  isActive: boolean;
  requiresBatch: boolean;
  requiresSerial: boolean;
};

const emptyVariant = (): VariantForm => ({
  sku: "",
  barcode: "",
  nameOverride: "",
  isActive: true,
  requiresBatch: false,
  requiresSerial: false,
});

function dominantGroup(v: ProductVariantDto): string {
  const n = (v.name_override || "").trim();
  if (!n) return "بدون ترکیب";
  const part = n.split(/\s*\/\s*/)[0]?.trim();
  return part || "بدون ترکیب";
}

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
  const [bucket, setBucket] = useState<"active" | "trash">("active");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<SortKey>("sku");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [groupByDominant, setGroupByDominant] = useState(true);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [form, setForm] = useState<VariantForm>(emptyVariant());
  const [editing, setEditing] = useState<ProductVariantDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [forceTarget, setForceTarget] = useState<ProductVariantDto | null>(null);
  const [confirmBulkForce, setConfirmBulkForce] = useState(false);
  const [forceBusy, setForceBusy] = useState(false);
  const [priceTarget, setPriceTarget] = useState<ProductVariantDto | null>(null);
  const [priceLists, setPriceLists] = useState<PriceListDto[]>([]);
  const [priceListId, setPriceListId] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [priceSaving, setPriceSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setSelected(new Set());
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

  useEffect(() => {
    setPage(1);
  }, [bucket, pageSize, search, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const filteredSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (!q) return true;
      return (
        r.sku.toLowerCase().includes(q) ||
        (r.name_override || "").toLowerCase().includes(q) ||
        (r.barcode || "").toLowerCase().includes(q)
      );
    });
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "sku") cmp = a.sku.localeCompare(b.sku, "en");
      else if (sortKey === "name")
        cmp = (a.name_override || "").localeCompare(b.name_override || "", "fa");
      else if (sortKey === "status") {
        cmp = (a.is_active === false ? 0 : 1) - (b.is_active === false ? 0 : 1);
      } else cmp = (a.created_at || "").localeCompare(b.created_at || "");
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [rows, search, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / pageSize));
  const pageSafe = Math.min(page, totalPages);
  const pageRows = filteredSorted.slice((pageSafe - 1) * pageSize, pageSafe * pageSize);

  const grouped = useMemo(() => {
    if (!groupByDominant || bucket === "trash") return [{ key: "", rows: pageRows }];
    const map = new Map<string, ProductVariantDto[]>();
    for (const r of pageRows) {
      const g = dominantGroup(r);
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(r);
    }
    return Array.from(map.entries()).map(([key, rows]) => ({ key, rows }));
  }, [pageRows, groupByDominant, bucket]);

  const allPageIds = pageRows.map((r) => r.product_variant_id);
  const allSelected = allPageIds.length > 0 && allPageIds.every((id) => selected.has(id));
  const someSelected = allPageIds.some((id) => selected.has(id));

  const toggleAllPage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) allPageIds.forEach((id) => next.delete(id));
      else allPageIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroup = (ids: string[]) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const allOn = ids.length > 0 && ids.every((id) => next.has(id));
      if (allOn) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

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

  const toggleActive = async (v: ProductVariantDto) => {
    if (!canUpdate || bucket === "trash") return;
    const next = v.is_active === false;
    setBusyId(v.product_variant_id);
    try {
      await productCatalogService.updateVariant(v.product_variant_id, { is_active: next });
      setRows((prev) =>
        prev.map((r) =>
          r.product_variant_id === v.product_variant_id ? { ...r, is_active: next } : r
        )
      );
      toast.success(next ? "فعال شد." : "غیرفعال شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تغییر وضعیت ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  };

  const onDeleteOne = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productCatalogService.deleteVariant(deleteTarget.product_variant_id);
      toast.success("به سطل حذف منتقل شد.");
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setDeleting(false);
    }
  };

  const onRestore = async (v: ProductVariantDto) => {
    setBusyId(v.product_variant_id);
    try {
      await productCatalogService.restoreVariant(v.product_variant_id);
      toast.success("بازیابی شد.");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بازیابی ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  };

  const bulkSetActive = async (active: boolean) => {
    if (selected.size === 0) return;
    setBulkBusy(true);
    let ok = 0;
    for (const id of selected) {
      try {
        await productCatalogService.updateVariant(id, { is_active: active });
        ok++;
      } catch {
        /* continue */
      }
    }
    toast.success(`${toFaDigits(String(ok))} مورد ${active ? "فعال" : "غیرفعال"} شد.`);
    setBulkBusy(false);
    await load();
    onChanged?.();
  };

  const bulkDelete = async () => {
    setBulkBusy(true);
    let ok = 0;
    for (const id of selected) {
      try {
        await productCatalogService.deleteVariant(id);
        ok++;
      } catch {
        /* continue */
      }
    }
    toast.success(`${toFaDigits(String(ok))} مورد به سطل حذف رفت.`);
    setConfirmBulkDelete(false);
    setBulkBusy(false);
    await load();
    onChanged?.();
  };

  const bulkRestore = async () => {
    setBulkBusy(true);
    let ok = 0;
    for (const id of selected) {
      try {
        await productCatalogService.restoreVariant(id);
        ok++;
      } catch {
        /* continue */
      }
    }
    toast.success(`${toFaDigits(String(ok))} مورد بازیابی شد.`);
    setBulkBusy(false);
    await load();
    onChanged?.();
  };

  const forceDeleteOne = async () => {
    if (!forceTarget) return;
    setForceBusy(true);
    try {
      await productCatalogService.forceDeleteVariant(forceTarget.product_variant_id);
      toast.success("برای همیشه حذف شد.");
      setForceTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف دائم ناموفق بود.");
    } finally {
      setForceBusy(false);
    }
  };

  const bulkForceDelete = async () => {
    setForceBusy(true);
    let ok = 0;
    for (const id of selected) {
      try {
        await productCatalogService.forceDeleteVariant(id);
        ok++;
      } catch {
        /* continue */
      }
    }
    toast.success(`${toFaDigits(String(ok))} مورد برای همیشه حذف شد.`);
    setConfirmBulkForce(false);
    setForceBusy(false);
    await load();
    onChanged?.();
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
      toast.error(
        e instanceof Error
          ? e.message
          : "تولید از ویژگی‌ها ناموفق بود. ابتدا در تب ویژگی‌ها مقادیر را تنظیم کنید."
      );
    } finally {
      setGenerating(false);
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

  const SortBtn = ({ k, label }: { k: SortKey; label: string }) => (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      onClick={() => toggleSort(k)}
    >
      {label}
      {sortKey === k ? (
        sortDir === "asc" ? (
          <ArrowDownAZ className="h-3 w-3" />
        ) : (
          <ArrowUpAZ className="h-3 w-3" />
        )
      ) : null}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">واحدهای فروش (SKU)</p>
          <p className="text-xs text-muted-foreground">
            {loading
              ? "بارگذاری…"
              : `${toFaDigits(String(filteredSorted.length))} مورد${search ? " (فیلترشده)" : ""}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border/70 bg-muted/20 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={bucket === "active" ? "secondary" : "ghost"}
              className="h-8 px-3 text-xs"
              onClick={() => setBucket("active")}
            >
              فعال
            </Button>
            <Button
              type="button"
              size="sm"
              variant={bucket === "trash" ? "secondary" : "ghost"}
              className="h-8 gap-1 px-3 text-xs"
              onClick={() => setBucket("trash")}
            >
              <Trash2 className="h-3 w-3" />
              سطل حذف
            </Button>
          </div>
          {bucket === "active" && canCreate ? (
            <>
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
              <Button size="sm" className="gap-1" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                ثبت دستی
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="h-9 max-w-xs"
          placeholder="جستجوی SKU، نام یا بارکد…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Checkbox
            checked={groupByDominant}
            onCheckedChange={(c) => setGroupByDominant(!!c)}
            disabled={bucket === "trash"}
          />
          گروه‌بندی بر اساس ویژگی غالب
        </label>
        {selected.size > 0 ? (
          <div className="mr-auto flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5">
            <span className="text-xs font-medium">
              {toFaDigits(String(selected.size))} انتخاب‌شده
            </span>
            {bucket === "active" ? (
              <>
                {canUpdate ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={bulkBusy}
                      onClick={() => void bulkSetActive(true)}
                    >
                      فعال‌سازی
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={bulkBusy}
                      onClick={() => void bulkSetActive(false)}
                    >
                      غیرفعال
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    disabled={bulkBusy}
                    onClick={() => setConfirmBulkDelete(true)}
                  >
                    حذف
                  </Button>
                ) : null}
              </>
            ) : (
              <>
                {canUpdate ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 gap-1 text-xs"
                    disabled={bulkBusy || forceBusy}
                    onClick={() => void bulkRestore()}
                  >
                    <RotateCcw className="h-3 w-3" />
                    بازیابی
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    disabled={bulkBusy || forceBusy}
                    onClick={() => setConfirmBulkForce(true)}
                  >
                    حذف دائم
                  </Button>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      {showForm && bucket === "active" ? (
        <div className="space-y-3 rounded-xl border border-primary/25 bg-card p-4 shadow-sm">
          <h4 className="text-sm font-semibold">
            {editing ? "ویرایش واحد فروش" : "واحد فروش جدید"}
            <span className="mr-2 text-xs font-normal text-muted-foreground">· {template.name}</span>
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
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : filteredSorted.length === 0 && !showForm ? (
        <EmptyState
          title={bucket === "trash" ? "سطل حذف خالی است" : "واحد فروشی ثبت نشده"}
          description={
            bucket === "trash"
              ? "موارد حذف‌شده اینجا دیده می‌شوند."
              : "از «تولید از ویژگی‌ها» ترکیب بسازید یا SKU دستی ثبت کنید."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10 text-center">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={() => toggleAllPage()}
                  />
                </TableHead>
                <TableHead className="text-right">
                  <SortBtn k="sku" label="SKU" />
                </TableHead>
                <TableHead className="text-right">
                  <SortBtn k="name" label="نام / ترکیب" />
                </TableHead>
                <TableHead className="text-right">بارکد</TableHead>
                <TableHead className="text-center">
                  <SortBtn k="status" label="وضعیت" />
                </TableHead>
                <TableHead className="w-[130px] text-center">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grouped.map((g) => (
                <Fragment key={g.key || "all"}>
                  {g.key ? (
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableCell className="text-center">
                        <Checkbox
                          checked={
                            g.rows.length > 0 &&
                            g.rows.every((r) => selected.has(r.product_variant_id))
                              ? true
                              : g.rows.some((r) => selected.has(r.product_variant_id))
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={() =>
                            toggleGroup(g.rows.map((r) => r.product_variant_id))
                          }
                        />
                      </TableCell>
                      <TableCell colSpan={5} className="py-2 text-xs font-semibold text-foreground">
                        {g.key}
                        <span className="mr-2 font-normal text-muted-foreground">
                          ({toFaDigits(String(g.rows.length))})
                        </span>
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {g.rows.map((v) => {
                    const active = v.is_active !== false;
                    return (
                      <TableRow
                        key={v.product_variant_id}
                        className={cn(
                          selected.has(v.product_variant_id) && "bg-primary/5",
                          bucket === "trash" && "opacity-80"
                        )}
                      >
                        <TableCell className="text-center">
                          <Checkbox
                            checked={selected.has(v.product_variant_id)}
                            onCheckedChange={() => toggleOne(v.product_variant_id)}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                        <TableCell className="text-sm">{v.name_override || "—"}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {v.barcode || "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          {bucket === "trash" ? (
                            <StatusChip label="حذف‌شده" tone="neutral" />
                          ) : canUpdate ? (
                            <button
                              type="button"
                              disabled={busyId === v.product_variant_id}
                              onClick={() => void toggleActive(v)}
                              className="inline-flex"
                              title={active ? "کلیک برای غیرفعال" : "کلیک برای فعال"}
                            >
                              {busyId === v.product_variant_id ? (
                                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                              ) : (
                                <StatusChip
                                  label={active ? "فعال" : "غیرفعال"}
                                  tone={active ? "success" : "neutral"}
                                  className="cursor-pointer transition hover:ring-2 hover:ring-primary/30"
                                />
                              )}
                            </button>
                          ) : (
                            <StatusChip
                              label={active ? "فعال" : "غیرفعال"}
                              tone={active ? "success" : "neutral"}
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-center gap-0.5">
                            {bucket === "trash" ? (
                              <>
                                {canUpdate ? (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8"
                                    disabled={busyId === v.product_variant_id || forceBusy}
                                    title="بازیابی"
                                    onClick={() => void onRestore(v)}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  </Button>
                                ) : null}
                                {canDelete ? (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8 text-destructive"
                                    disabled={forceBusy}
                                    title="حذف دائم"
                                    onClick={() => setForceTarget(v)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                ) : null}
                              </>
                            ) : (
                              <>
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
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
                                  onClick={() => void openPrice(v)}
                                >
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
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </Fragment>
              ))}
            </TableBody>
          </Table>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-3 py-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>در هر صفحه</span>
              <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                <SelectTrigger className="h-8 w-[72px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {toFaDigits(String(n))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                disabled={pageSafe <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                قبلی
              </Button>
              <span className="text-xs text-muted-foreground">
                {toFaDigits(String(pageSafe))} / {toFaDigits(String(totalPages))}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                disabled={pageSafe >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                بعدی
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف واحد فروش؟</DialogTitle>
            <DialogDescription>
              SKU «{deleteTarget?.sku}» به سطل حذف می‌رود و قابل بازیابی است.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void onDeleteOne()}>
              {deleting ? "…" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف گروهی؟</DialogTitle>
            <DialogDescription>
              {toFaDigits(String(selected.size))} واحد فروش به سطل حذف منتقل می‌شود.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={bulkBusy} onClick={() => setConfirmBulkDelete(false)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={bulkBusy} onClick={() => void bulkDelete()}>
              {bulkBusy ? "…" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!forceTarget} onOpenChange={(o) => !o && setForceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف دائم؟</DialogTitle>
            <DialogDescription>
              SKU «{forceTarget?.sku}» برای همیشه پاک می‌شود و قابل بازیابی نیست.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={forceBusy} onClick={() => setForceTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={forceBusy} onClick={() => void forceDeleteOne()}>
              {forceBusy ? "…" : "حذف دائم"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmBulkForce} onOpenChange={setConfirmBulkForce}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف دائم گروهی؟</DialogTitle>
            <DialogDescription>
              {toFaDigits(String(selected.size))} واحد فروش برای همیشه حذف می‌شود و قابل بازیابی نیست.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={forceBusy} onClick={() => setConfirmBulkForce(false)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={forceBusy} onClick={() => void bulkForceDelete()}>
              {forceBusy ? "…" : "حذف دائم"}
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
            <Button
              disabled={priceSaving || priceLists.length === 0}
              onClick={() => void savePrice()}
            >
              {priceSaving ? "…" : "ثبت قیمت"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
