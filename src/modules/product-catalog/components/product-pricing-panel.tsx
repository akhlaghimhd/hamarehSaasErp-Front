"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import {
  pricingService,
  type PriceListDto,
  type PriceListItemDto,
} from "@/modules/pricing/services/pricing-service";
import { commercialLookups, labelCompany } from "@/shared/commercial/lookups";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { toFaDigits } from "@/shared/lib/utils";

const PERM_VIEW = "pricing.list.view";
const PERM_MANAGE = "pricing.list.manage";
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type TierDraft = { min_qty: string; unit_price: string };
type SortKey = "sku" | "name" | "status" | "tiers" | "price";
type SortDir = "asc" | "desc";

function attrLabel(v: ProductVariantDto): string {
  const parts = (v.attribute_values ?? [])
    .map((a) => a.value_name || a.value_code)
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : "";
}

function num(v: number | string | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function isVariantActive(v: { is_active?: boolean | number | string | null }): boolean {
  const a = v.is_active;
  if (a === false || a === 0 || a === "0") return false;
  if (a === true || a === 1 || a === "1") return true;
  return true;
}

function formatMoneyDisplay(value: number | string | null | undefined): string {
  const n = num(value);
  if (!Number.isFinite(n)) return "";
  const rounded = Math.round(n * 100) / 100;
  const hasFraction = Math.abs(rounded - Math.trunc(rounded)) > 1e-9;
  const fixed = hasFraction
    ? rounded.toFixed(2).replace(/\.?0+$/, "")
    : String(Math.trunc(rounded));
  const [intPart, frac] = fixed.split(".");
  const withSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const joined = frac != null && frac !== "" ? `${withSep}.${frac}` : withSep;
  return toFaDigits(joined);
}

function parseMoneyInput(raw: string): number {
  const latin = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[,\s،]/g, "")
    .trim();
  if (!latin) return NaN;
  const n = Number(latin);
  return Number.isFinite(n) ? n : NaN;
}

function parseQtyInput(raw: string): number {
  const latin = String(raw)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d.]/g, "");
  const n = Number(latin);
  return Number.isFinite(n) ? n : NaN;
}

function baseTier(items: PriceListItemDto[]): PriceListItemDto | null {
  if (!items.length) return null;
  return [...items].sort((a, b) => num(a.min_qty) - num(b.min_qty))[0] ?? null;
}

export function ProductPricingPanel({ template }: { template: ProductTemplateDto }) {
  const canView = usePermission(PERM_VIEW);
  const canManage = usePermission(PERM_MANAGE);

  const [variants, setVariants] = useState<ProductVariantDto[]>([]);
  const [lists, setLists] = useState<PriceListDto[]>([]);
  const [companyOpts, setCompanyOpts] = useState<{ value: string; label: string }[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [priceListId, setPriceListId] = useState("");
  const [itemsByVariant, setItemsByVariant] = useState<Record<string, PriceListItemDto[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadingLists, setLoadingLists] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [newListCode, setNewListCode] = useState("STD");
  const [newListName, setNewListName] = useState("لیست استاندارد");
  const [newListCurrency, setNewListCurrency] = useState("IRR");
  const [creatingList, setCreatingList] = useState(false);
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [listBusy, setListBusy] = useState(false);

  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [skuQuery, setSkuQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("sku");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draftTier, setDraftTier] = useState<Record<string, TierDraft>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [bulkTiers, setBulkTiers] = useState<TierDraft[]>([
    { min_qty: "1", unit_price: "" },
    { min_qty: "100", unit_price: "" },
  ]);
  const [bulkApplying, setBulkApplying] = useState(false);

  const activeList = useMemo(
    () => lists.find((l) => l.price_list_id === priceListId) ?? null,
    [lists, priceListId]
  );
  const companyLabel = useMemo(
    () => companyOpts.find((c) => c.value === companyId)?.label ?? "",
    [companyOpts, companyId]
  );
  const currencyLabel =
    activeList?.currency_code === "IRR" || !activeList?.currency_code
      ? "ریال"
      : activeList.currency_code;

  const loadVariantsAndCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vs, cos] = await Promise.all([
        productCatalogService.listVariants(template.product_template_id),
        commercialLookups.companies().catch(() => []),
      ]);
      setVariants(vs);
      const opts = cos.map((c) => ({ value: c.company_id, label: labelCompany(c) }));
      setCompanyOpts(opts);
      setCompanyId((prev) => prev || opts[0]?.value || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "بارگذاری ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id]);

  const loadListsForCompany = useCallback(async (cid: string, onlyTrashed = false) => {
    if (!cid) {
      setLists([]);
      setPriceListId("");
      return;
    }
    setLoadingLists(true);
    try {
      const ls = await pricingService.list(cid, { onlyTrashed });
      const scoped = ls.filter((l) => !l.company_id || l.company_id === cid);
      setLists(scoped);
      setPriceListId((prev) => {
        if (prev && scoped.some((l) => l.price_list_id === prev)) return prev;
        if (onlyTrashed) return scoped[0]?.price_list_id ?? "";
        const def = scoped.find((l) => l.is_default);
        const active = scoped.find((l) => l.status !== 0);
        return def?.price_list_id ?? active?.price_list_id ?? scoped[0]?.price_list_id ?? "";
      });
    } catch {
      setLists([]);
      setPriceListId("");
      toast.error("بارگذاری لیست قیمت ناموفق بود.");
    } finally {
      setLoadingLists(false);
    }
  }, []);

  const loadItems = useCallback(async (listId: string, vs: ProductVariantDto[]) => {
    if (!listId || vs.length === 0) {
      setItemsByVariant({});
      return;
    }
    setLoadingItems(true);
    try {
      const ids = vs.map((v) => v.product_variant_id);
      const items = await pricingService.listItems(listId, ids);
      const map: Record<string, PriceListItemDto[]> = {};
      for (const id of ids) map[id] = [];
      for (const it of items) {
        const vid = it.product_variant_id;
        if (!map[vid]) map[vid] = [];
        map[vid].push(it);
      }
      for (const id of Object.keys(map)) {
        map[id].sort((a, b) => num(a.min_qty) - num(b.min_qty));
      }
      setItemsByVariant(map);
    } catch (e) {
      setItemsByVariant({});
      toast.error(e instanceof Error ? e.message : "خواندن اقلام قیمت ناموفق بود.");
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    void loadVariantsAndCompanies();
  }, [loadVariantsAndCompanies]);

  useEffect(() => {
    if (companyId) void loadListsForCompany(companyId, showTrash);
  }, [companyId, showTrash, loadListsForCompany]);

  useEffect(() => {
    if (priceListId && variants.length) void loadItems(priceListId, variants);
    else setItemsByVariant({});
  }, [priceListId, variants, loadItems]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const filteredSorted = useMemo(() => {
    const q = skuQuery.trim().toLowerCase();
    let list = variants.filter((v) => {
      if (onlyActive && !isVariantActive(v)) return false;
      const tiers = itemsByVariant[v.product_variant_id] ?? [];
      if (onlyMissing && tiers.length > 0) return false;
      if (!q) return true;
      const hay = `${v.sku} ${v.name_override ?? ""} ${attrLabel(v)}`.toLowerCase();
      return hay.includes(q);
    });

    const dir = sortDir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      const ta = itemsByVariant[a.product_variant_id] ?? [];
      const tb = itemsByVariant[b.product_variant_id] ?? [];
      const ba = baseTier(ta);
      const bb = baseTier(tb);
      let cmp = 0;
      switch (sortKey) {
        case "sku":
          cmp = (a.sku || "").localeCompare(b.sku || "", "fa");
          break;
        case "name":
          cmp = (a.name_override || template.name || "").localeCompare(
            b.name_override || template.name || "",
            "fa"
          );
          break;
        case "status":
          cmp = Number(isVariantActive(b)) - Number(isVariantActive(a));
          break;
        case "tiers":
          cmp = ta.length - tb.length;
          break;
        case "price": {
          const pa = ba ? num(ba.unit_price) : -1;
          const pb = bb ? num(bb.unit_price) : -1;
          cmp = (Number.isFinite(pa) ? pa : -1) - (Number.isFinite(pb) ? pb : -1);
          break;
        }
      }
      return cmp * dir;
    });
    return list;
  }, [variants, onlyActive, onlyMissing, skuQuery, itemsByVariant, sortKey, sortDir, template.name]);

  const pageCount = Math.max(1, Math.ceil(filteredSorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [skuQuery, onlyActive, onlyMissing, companyId, priceListId, pageSize, sortKey, sortDir]);

  const selectedIds = useMemo(
    () => filteredSorted.map((v) => v.product_variant_id).filter((id) => selected[id]),
    [filteredSorted, selected]
  );
  const allFilteredSelected =
    filteredSorted.length > 0 && filteredSorted.every((v) => selected[v.product_variant_id]);
  const somePageSelected = pageRows.some((v) => selected[v.product_variant_id]);

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelected({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const v of filteredSorted) next[v.product_variant_id] = true;
    setSelected(next);
  };

  const toggleSelectPage = () => {
    if (pageRows.every((v) => selected[v.product_variant_id])) {
      setSelected((s) => {
        const n = { ...s };
        for (const v of pageRows) delete n[v.product_variant_id];
        return n;
      });
      return;
    }
    setSelected((s) => {
      const n = { ...s };
      for (const v of pageRows) n[v.product_variant_id] = true;
      return n;
    });
  };

  const onCreateList = async () => {
    if (!canManage || !companyId.trim()) return;
    setCreatingList(true);
    try {
      const list = await pricingService.createList({
        company_id: companyId.trim(),
        code: newListCode.trim() || "STD",
        name: newListName.trim() || "لیست استاندارد",
        currency_code: newListCurrency.trim() || "IRR",
        is_default: lists.length === 0,
      });
      setShowTrash(false);
      setShowNewListForm(false);
      await loadListsForCompany(companyId, false);
      setPriceListId(list.price_list_id);
      toast.success("لیست قیمت ایجاد شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد لیست ناموفق بود.");
    } finally {
      setCreatingList(false);
    }
  };

  const onToggleListStatus = async () => {
    if (!canManage || !activeList) return;
    const next = activeList.status === 0 ? 1 : 0;
    setListBusy(true);
    try {
      const updated = await pricingService.updateList(activeList.price_list_id, { status: next });
      setLists((ls) =>
        ls.map((l) => (l.price_list_id === updated.price_list_id ? { ...l, ...updated } : l))
      );
      toast.success(next === 1 ? "لیست فعال شد." : "لیست غیرفعال شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تغییر وضعیت لیست ناموفق بود.");
    } finally {
      setListBusy(false);
    }
  };

  const onDeleteList = async () => {
    if (!canManage || !activeList) return;
    if (!window.confirm(`لیست «${activeList.code}» به سطل حذف منتقل شود؟`)) return;
    setListBusy(true);
    try {
      await pricingService.deleteList(activeList.price_list_id);
      toast.success("لیست به سطل حذف منتقل شد.");
      await loadListsForCompany(companyId, showTrash);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف لیست ناموفق بود.");
    } finally {
      setListBusy(false);
    }
  };

  const onRestoreList = async () => {
    if (!canManage || !activeList) return;
    setListBusy(true);
    try {
      const restored = await pricingService.restoreList(activeList.price_list_id);
      toast.success("لیست بازیابی شد.");
      setShowTrash(false);
      await loadListsForCompany(companyId, false);
      setPriceListId(restored.price_list_id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بازیابی ناموفق بود.");
    } finally {
      setListBusy(false);
    }
  };

  const saveTier = async (variantId: string, minQty: number, unitPrice: number) => {
    if (!canManage || !priceListId) return;
    const key = `${variantId}:${minQty}`;
    setSavingKey(key);
    try {
      await pricingService.addItem(priceListId, {
        product_variant_id: variantId,
        unit_price: unitPrice,
        uom_code: template.base_uom_code || "EA",
        min_qty: minQty,
      });
      await loadItems(priceListId, variants);
      toast.success("پله قیمت ذخیره شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ذخیره ناموفق بود.");
    } finally {
      setSavingKey(null);
    }
  };

  const applyBulkTiers = async (scope: "selected" | "filtered") => {
    if (!canManage || !priceListId) {
      toast.error("شرکت و لیست قیمت را انتخاب کنید.");
      return;
    }
    const targets =
      scope === "selected"
        ? filteredSorted.filter((v) => selected[v.product_variant_id])
        : filteredSorted;
    if (!targets.length) {
      toast.error(scope === "selected" ? "هیچ واحدی انتخاب نشده است." : "در فیلتر فعلی واحدی نیست.");
      return;
    }
    const tiers: { min_qty: number; unit_price: number }[] = [];
    for (const t of bulkTiers) {
      const mq = parseQtyInput(t.min_qty);
      const up = parseMoneyInput(t.unit_price);
      if (!Number.isFinite(mq) || mq <= 0) continue;
      if (!Number.isFinite(up) || up < 0) {
        toast.error(`قیمت پله «از ${t.min_qty}» نامعتبر است.`);
        return;
      }
      tiers.push({ min_qty: mq, unit_price: up });
    }
    if (!tiers.length) {
      toast.error("حداقل یک پله با «از تعداد» و قیمت معتبر وارد کنید.");
      return;
    }
    setBulkApplying(true);
    let fail = 0;
    try {
      for (const v of targets) {
        for (const t of tiers) {
          try {
            await pricingService.addItem(priceListId, {
              product_variant_id: v.product_variant_id,
              unit_price: t.unit_price,
              uom_code: template.base_uom_code || "EA",
              min_qty: t.min_qty,
            });
          } catch {
            fail++;
          }
        }
      }
      await loadItems(priceListId, variants);
      toast.success(
        `اعمال شد: ${toFaDigits(String(targets.length))} واحد × ${toFaDigits(String(tiers.length))} پله` +
          (fail ? ` (خطا: ${toFaDigits(String(fail))})` : "")
      );
    } finally {
      setBulkApplying(false);
    }
  };

  const toggleActive = async (v: ProductVariantDto) => {
    if (!canManage) {
      toast.error("مجوز تغییر وضعیت واحد فروش را ندارید.");
      return;
    }
    const currentlyActive = isVariantActive(v);
    const next = !currentlyActive;
    setTogglingId(v.product_variant_id);
    try {
      const updated = await productCatalogService.updateVariant(v.product_variant_id, {
        is_active: next,
      });
      const resolvedActive =
        updated && typeof updated === "object" && "is_active" in updated
          ? isVariantActive(updated as ProductVariantDto)
          : next;
      setVariants((list) =>
        list.map((x) =>
          x.product_variant_id === v.product_variant_id
            ? { ...x, ...(updated as object), is_active: resolvedActive }
            : x
        )
      );
      toast.success(resolvedActive ? "واحد فروش فعال شد." : "واحد فروش غیرفعال شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تغییر وضعیت ناموفق بود.");
    } finally {
      setTogglingId(null);
    }
  };

  const SortBtn = ({ k, label }: { k: SortKey; label: string }) => (
    <button
      type="button"
      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
      onClick={() => toggleSort(k)}
    >
      {label}
      {sortKey === k ? (
        sortDir === "asc" ? (
          <ArrowUp className="h-3 w-3" />
        ) : (
          <ArrowDown className="h-3 w-3" />
        )
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-40" />
      )}
    </button>
  );

  if (!canView) {
    return <p className="text-sm text-muted-foreground">مجوز مشاهده قیمت را ندارید.</p>;
  }
  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-destructive">{error}</p>
        <Button size="sm" variant="outline" onClick={() => void loadVariantsAndCompanies()}>
          تلاش مجدد
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border/70 bg-card p-4 space-y-2">
        <p className="text-sm font-medium text-foreground">قیمت‌گذاری این محصول</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-muted px-2.5 py-1">شرکت: {companyLabel || "—"}</span>
          <span className="rounded-full bg-muted px-2.5 py-1">
            لیست: {activeList ? activeList.code : "—"}
          </span>
          <span className="rounded-full bg-primary/10 text-primary px-2.5 py-1">
            واحد پول: {currencyLabel}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          قیمت برای هر واحد فروش در لیست قیمت شرکت ثبت می‌شود. برای رنگ‌های هم‌قیمت، واحدها را انتخاب کنید
          و پلکان را یک‌جا اعمال کنید.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label>شرکت قیمت‌گذار</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setPriceListId("");
            }}
          >
            <option value="">انتخاب…</option>
            {companyOpts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>لیست قیمت شرکت</Label>
            <div className="flex flex-wrap gap-1">
              {canManage && companyId ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setShowNewListForm((v) => !v)}
                >
                  {showNewListForm ? "بستن فرم" : "لیست جدید"}
                </Button>
              ) : null}
              {canManage && companyId ? (
                <Button
                  type="button"
                  size="sm"
                  variant={showTrash ? "secondary" : "ghost"}
                  className="h-7 text-xs"
                  onClick={() => setShowTrash((v) => !v)}
                >
                  {showTrash ? "خروج از سطل" : "سطل حذف"}
                </Button>
              ) : null}
            </div>
          </div>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={priceListId}
            disabled={!companyId || loadingLists}
            onChange={(e) => setPriceListId(e.target.value)}
          >
            <option value="">{loadingLists ? "…" : showTrash ? "انتخاب از سطل…" : "انتخاب لیست…"}</option>
            {lists.map((l) => (
              <option key={l.price_list_id} value={l.price_list_id}>
                {l.code} — {l.name}
                {l.is_default ? " (پیش‌فرض)" : ""}
                {l.status === 0 ? " — غیرفعال" : ""}
              </option>
            ))}
          </select>
          {canManage && activeList && !showTrash ? (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                disabled={listBusy}
                onClick={() => void onToggleListStatus()}
              >
                {listBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {activeList.status === 0 ? "فعال‌سازی لیست" : "غیرفعال‌سازی لیست"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-destructive"
                disabled={listBusy}
                onClick={() => void onDeleteList()}
              >
                انتقال به سطل
              </Button>
            </div>
          ) : null}
          {canManage && activeList && showTrash ? (
            <div className="pt-1">
              <Button
                type="button"
                size="sm"
                className="h-8"
                disabled={listBusy}
                onClick={() => void onRestoreList()}
              >
                {listBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                بازیابی لیست
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {canManage && companyId && (showNewListForm || (lists.length === 0 && !loadingLists && !showTrash)) ? (
        <div className="rounded-xl border border-dashed p-4 space-y-3">
          <p className="text-sm font-medium">
            {lists.length === 0 && !showNewListForm
              ? "این شرکت لیست قیمت ندارد — یک لیست بسازید"
              : "ایجاد لیست قیمت جدید"}
          </p>
          <div className="flex flex-wrap gap-2 items-end">
            <div className="space-y-1">
              <Label className="text-xs">کد</Label>
              <Input className="h-8 w-24" value={newListCode} onChange={(e) => setNewListCode(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">نام</Label>
              <Input className="h-8 w-40" value={newListName} onChange={(e) => setNewListName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">ارز</Label>
              <Input className="h-8 w-20" value={newListCurrency} onChange={(e) => setNewListCurrency(e.target.value)} />
            </div>
            <Button size="sm" disabled={creatingList} onClick={() => void onCreateList()}>
              {creatingList ? <Loader2 className="h-4 w-4 animate-spin" /> : "ایجاد لیست"}
            </Button>
          </div>
        </div>
      ) : null}

      {canManage && priceListId && !showTrash ? (
        <div className="rounded-xl border border-border/70 bg-muted/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">اعمال گروهی پلکان قیمت</p>
            <span className="text-xs text-muted-foreground">
              انتخاب‌شده: {toFaDigits(String(selectedIds.length))} · فیلتر فعلی:{" "}
              {toFaDigits(String(filteredSorted.length))}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            وقتی همه رنگ‌ها/سایزها یک قیمت دارند، پله‌ها را بنویسید و روی انتخاب‌ها یا کل فیلتر اعمال کنید.
          </p>
          <div className="space-y-2">
            {bulkTiers.map((t, idx) => (
              <div key={idx} className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">از تعداد</Label>
                  <Input
                    className="h-8 w-24"
                    inputMode="numeric"
                    value={t.min_qty}
                    onChange={(e) =>
                      setBulkTiers((rows) =>
                        rows.map((r, i) => (i === idx ? { ...r, min_qty: e.target.value } : r))
                      )
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">قیمت واحد ({currencyLabel})</Label>
                  <Input
                    className="h-8 w-44 text-left tabular-nums"
                    dir="ltr"
                    inputMode="decimal"
                    placeholder="1,250,000"
                    value={t.unit_price}
                    onChange={(e) => {
                      const parsed = parseMoneyInput(e.target.value);
                      setBulkTiers((rows) =>
                        rows.map((r, i) =>
                          i === idx
                            ? {
                                ...r,
                                unit_price: Number.isFinite(parsed)
                                  ? formatMoneyDisplay(parsed)
                                  : e.target.value,
                              }
                            : r
                        )
                      );
                    }}
                    onBlur={() => {
                      const parsed = parseMoneyInput(t.unit_price);
                      if (Number.isFinite(parsed)) {
                        setBulkTiers((rows) =>
                          rows.map((r, i) =>
                            i === idx ? { ...r, unit_price: formatMoneyDisplay(parsed) } : r
                          )
                        );
                      }
                    }}
                  />
                </div>
                {bulkTiers.length > 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-destructive"
                    onClick={() => setBulkTiers((rows) => rows.filter((_, i) => i !== idx))}
                  >
                    حذف پله
                  </Button>
                ) : null}
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1"
              onClick={() => setBulkTiers((rows) => [...rows, { min_qty: "", unit_price: "" }])}
            >
              <Plus className="h-3.5 w-3.5" />
              پله بیشتر
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={bulkApplying || selectedIds.length === 0}
              onClick={() => void applyBulkTiers("selected")}
            >
              {bulkApplying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              اعمال روی انتخاب‌شده‌ها ({toFaDigits(String(selectedIds.length))})
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={bulkApplying || filteredSorted.length === 0}
              onClick={() => void applyBulkTiers("filtered")}
            >
              اعمال روی همهٔ فیلتر فعلی ({toFaDigits(String(filteredSorted.length))})
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 pr-8 text-sm"
            placeholder="جستجوی کد واحد یا نام…"
            value={skuQuery}
            onChange={(e) => setSkuQuery(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
          فقط فعال
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          بدون قیمت
        </label>
        <Button type="button" size="sm" variant="outline" className="h-8" onClick={toggleSelectAllFiltered}>
          {allFilteredSelected ? "لغو انتخاب فیلتر" : "انتخاب همهٔ فیلتر"}
        </Button>
        {loadingItems ? (
          <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> در حال خواندن قیمت‌ها…
          </span>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr className="text-right">
              <th className="w-10 p-2">
                <input
                  type="checkbox"
                  checked={pageRows.length > 0 && pageRows.every((v) => selected[v.product_variant_id])}
                  ref={(el) => {
                    if (el) {
                      el.indeterminate =
                        somePageSelected && !pageRows.every((v) => selected[v.product_variant_id]);
                    }
                  }}
                  onChange={toggleSelectPage}
                  title="انتخاب صفحه"
                />
              </th>
              <th className="w-8 p-2" />
              <th className="p-2">
                <SortBtn k="sku" label="کد واحد فروش" />
              </th>
              <th className="p-2">
                <SortBtn k="name" label="نام" />
              </th>
              <th className="p-2">
                <SortBtn k="status" label="وضعیت" />
              </th>
              <th className="p-2">
                <SortBtn k="tiers" label="پله‌ها" />
              </th>
              <th className="p-2">
                <SortBtn k="price" label={`قیمت پایه (${currencyLabel})`} />
              </th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-muted-foreground">
                  ردیفی نیست. فیلتر را عوض کنید یا واحد فروش بسازید.
                </td>
              </tr>
            ) : (
              pageRows.map((v) => {
                const id = v.product_variant_id;
                const tiers = itemsByVariant[id] ?? [];
                const base = baseTier(tiers);
                const open = !!expanded[id];
                const draft = draftTier[id] ?? { min_qty: "100", unit_price: "" };
                const active = isVariantActive(v);
                return (
                  <Fragment key={id}>
                    <tr className="border-t border-border/50 hover:bg-muted/20">
                      <td className="p-2">
                        <input
                          type="checkbox"
                          checked={!!selected[id]}
                          onChange={() => setSelected((s) => ({ ...s, [id]: !s[id] }))}
                        />
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          className="rounded p-1 hover:bg-muted"
                          onClick={() => setExpanded((e) => ({ ...e, [id]: !open }))}
                          aria-label="پله‌های تیراژ"
                        >
                          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="p-2 font-mono text-xs">{v.sku}</td>
                      <td className="p-2">
                        <div>{v.name_override || template.name}</div>
                        {attrLabel(v) ? (
                          <div className="text-xs text-muted-foreground">{attrLabel(v)}</div>
                        ) : null}
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          disabled={!canManage || togglingId === id}
                          className="disabled:opacity-60"
                          onClick={() => void toggleActive(v)}
                          title={canManage ? "کلیک برای فعال/غیرفعال" : undefined}
                        >
                          {togglingId === id ? (
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          ) : (
                            <StatusChip
                              status={active ? "active" : "inactive"}
                              label={active ? "فعال" : "غیرفعال"}
                            />
                          )}
                        </button>
                      </td>
                      <td className="p-2 tabular-nums">{toFaDigits(String(tiers.length))}</td>
                      <td className="p-2 tabular-nums font-medium">
                        {base ? (
                          <span>
                            {formatMoneyDisplay(base.unit_price)}{" "}
                            <span className="text-xs font-normal text-muted-foreground">{currencyLabel}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-normal">ثبت نشده</span>
                        )}
                      </td>
                    </tr>
                    {open ? (
                      <tr className="border-t border-border/30 bg-muted/15">
                        <td colSpan={7} className="p-3">
                          <div className="space-y-3 max-w-xl">
                            <p className="text-xs text-muted-foreground">
                              پله تیراژ برای همین واحد — مبالغ به{" "}
                              <span className="font-medium text-foreground">{currencyLabel}</span>.
                            </p>
                            <div className="rounded-lg border border-border/60 overflow-hidden">
                              <table className="w-full text-xs">
                                <thead className="bg-muted/50 text-muted-foreground">
                                  <tr className="text-right">
                                    <th className="p-2">از تعداد</th>
                                    <th className="p-2">قیمت واحد ({currencyLabel})</th>
                                    <th className="p-2 w-24" />
                                  </tr>
                                </thead>
                                <tbody>
                                  {tiers.map((t) => (
                                    <tr key={t.price_list_item_id} className="border-t border-border/40">
                                      <td className="p-2 tabular-nums">
                                        {toFaDigits(String(Math.trunc(num(t.min_qty) || 0)))}
                                      </td>
                                      <td className="p-2 tabular-nums">
                                        {formatMoneyDisplay(t.unit_price)} {currencyLabel}
                                      </td>
                                      <td className="p-2 text-muted-foreground">ثبت‌شده</td>
                                    </tr>
                                  ))}
                                  {!tiers.length ? (
                                    <tr>
                                      <td colSpan={3} className="p-2 text-muted-foreground">
                                        هنوز پله‌ای نیست — معمولاً اول از تعداد ۱ شروع کنید.
                                      </td>
                                    </tr>
                                  ) : null}
                                </tbody>
                              </table>
                            </div>
                            {canManage ? (
                              <div className="flex flex-wrap items-end gap-2">
                                <div className="space-y-1">
                                  <Label className="text-xs">از تعداد</Label>
                                  <Input
                                    className="h-8 w-24"
                                    inputMode="numeric"
                                    value={draft.min_qty}
                                    onChange={(e) =>
                                      setDraftTier((d) => ({
                                        ...d,
                                        [id]: { ...draft, min_qty: e.target.value },
                                      }))
                                    }
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs">قیمت واحد ({currencyLabel})</Label>
                                  <Input
                                    className="h-8 w-44 text-left tabular-nums"
                                    dir="ltr"
                                    inputMode="decimal"
                                    placeholder="1,250,000"
                                    value={draft.unit_price}
                                    onChange={(e) => {
                                      const parsed = parseMoneyInput(e.target.value);
                                      setDraftTier((d) => ({
                                        ...d,
                                        [id]: {
                                          ...draft,
                                          unit_price: Number.isFinite(parsed)
                                            ? formatMoneyDisplay(parsed)
                                            : e.target.value,
                                        },
                                      }));
                                    }}
                                    onBlur={() => {
                                      const parsed = parseMoneyInput(draft.unit_price);
                                      if (Number.isFinite(parsed)) {
                                        setDraftTier((d) => ({
                                          ...d,
                                          [id]: { ...draft, unit_price: formatMoneyDisplay(parsed) },
                                        }));
                                      }
                                    }}
                                  />
                                </div>
                                <Button
                                  size="sm"
                                  className="h-8 gap-1"
                                  disabled={savingKey?.startsWith(id)}
                                  onClick={() => {
                                    const mq = parseQtyInput(draft.min_qty);
                                    const up = parseMoneyInput(draft.unit_price);
                                    if (!Number.isFinite(mq) || mq <= 0) {
                                      toast.error("از تعداد نامعتبر است.");
                                      return;
                                    }
                                    if (!Number.isFinite(up) || up < 0) {
                                      toast.error("قیمت نامعتبر است.");
                                      return;
                                    }
                                    void saveTier(id, mq, up);
                                  }}
                                >
                                  {savingKey?.startsWith(id) ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Plus className="h-3.5 w-3.5" />
                                  )}
                                  افزودن / به‌روزرسانی پله
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {toFaDigits(String(filteredSorted.length))} واحد · صفحه {toFaDigits(String(safePage))} از{" "}
          {toFaDigits(String(pageCount))}
        </span>
        <div className="flex items-center gap-2">
          <select
            className="h-8 rounded-md border border-input bg-background px-2"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {toFaDigits(String(n))} در صفحه
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            className="h-8"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            قبلی
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8"
            disabled={safePage >= pageCount}
            onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
          >
            بعدی
          </Button>
        </div>
      </div>
    </div>
  );
}
