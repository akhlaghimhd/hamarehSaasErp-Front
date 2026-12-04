"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, RefreshCw, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import { pricingService, type PriceListDto } from "@/modules/pricing/services/pricing-service";
import { commercialLookups, labelCompany } from "@/shared/commercial/lookups";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { cn, toFaDigits } from "@/shared/lib/utils";

const PERM_VIEW = "pricing.list.view";
const PERM_MANAGE = "pricing.list.manage";
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type RowPrice = {
  input: string;
  minQty: string;
  resolved: number | null;
  currency: string | null;
  saving: boolean;
  status: "empty" | "ok" | "missing" | "error";
  dirty: boolean;
};

type SortKey = "sku" | "name" | "status" | "priceStatus" | "price";
type SortDir = "asc" | "desc";

function attrLabel(v: ProductVariantDto): string {
  const parts = (v.attribute_values ?? [])
    .map((a) => a.value_name || a.value_code)
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : "";
}

function emptyRow(): RowPrice {
  return {
    input: "",
    minQty: "1",
    resolved: null,
    currency: null,
    saving: false,
    status: "empty",
    dirty: false,
  };
}

export function ProductPricingPanel({ template }: { template: ProductTemplateDto }) {
  const canView = usePermission(PERM_VIEW);
  const canManage = usePermission(PERM_MANAGE);
  const loadAbortRef = useRef(0);

  const [variants, setVariants] = useState<ProductVariantDto[]>([]);
  const [lists, setLists] = useState<PriceListDto[]>([]);
  const [companyOpts, setCompanyOpts] = useState<{ value: string; label: string }[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [priceListId, setPriceListId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingLists, setLoadingLists] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, RowPrice>>({});

  const [newListCode, setNewListCode] = useState("STD");
  const [newListName, setNewListName] = useState("لیست استاندارد");
  const [newListCurrency, setNewListCurrency] = useState("IRR");
  const [newListDefault, setNewListDefault] = useState(true);
  const [creatingList, setCreatingList] = useState(false);
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);

  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [skuQuery, setSkuQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [sortKey, setSortKey] = useState<SortKey>("sku");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const activeList = useMemo(
    () => lists.find((l) => l.price_list_id === priceListId) ?? null,
    [lists, priceListId]
  );

  const companyLabel = useMemo(
    () => companyOpts.find((c) => c.value === companyId)?.label ?? "",
    [companyOpts, companyId]
  );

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
      const init: Record<string, RowPrice> = {};
      for (const v of vs) init[v.product_variant_id] = emptyRow();
      setPrices(init);
    } catch (e) {
      setError(e instanceof Error ? e.message : "بارگذاری قیمت‌گذاری ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id]);

  const loadListsForCompany = useCallback(async (cid: string) => {
    if (!cid) {
      setLists([]);
      setPriceListId("");
      return;
    }
    setLoadingLists(true);
    try {
      const ls = await pricingService.list(cid);
      const scoped = ls.filter((l) => !l.company_id || l.company_id === cid);
      setLists(scoped);
      setPriceListId((prev) => {
        if (prev && scoped.some((l) => l.price_list_id === prev)) return prev;
        const def = scoped.find((l) => l.is_default);
        return def?.price_list_id ?? scoped[0]?.price_list_id ?? "";
      });
    } catch {
      setLists([]);
      setPriceListId("");
      toast.error("بارگذاری لیست قیمت این شرکت ناموفق بود.");
    } finally {
      setLoadingLists(false);
    }
  }, []);

  useEffect(() => {
    void loadVariantsAndCompanies();
  }, [loadVariantsAndCompanies]);

  useEffect(() => {
    if (companyId) void loadListsForCompany(companyId);
  }, [companyId, loadListsForCompany]);

  const resolveRows = useCallback(
    async (rows: ProductVariantDto[]) => {
      if (!companyId.trim() || !priceListId.trim() || rows.length === 0) return;
      const token = ++loadAbortRef.current;
      setResolving(true);
      try {
        const chunk = 5;
        for (let i = 0; i < rows.length; i += chunk) {
          if (token !== loadAbortRef.current) return;
          const slice = rows.slice(i, i + chunk);
          const batch: Record<string, RowPrice> = {};
          await Promise.all(
            slice.map(async (v) => {
              const id = v.product_variant_id;
              try {
                const r = await pricingService.resolve({
                  company_id: companyId.trim(),
                  product_variant_id: id,
                  price_list_id: priceListId,
                  qty: 1,
                });
                const unit = Number(r.unit_price ?? r.price ?? NaN);
                batch[id] = {
                  input: Number.isFinite(unit) ? String(unit) : "",
                  minQty: r.min_qty != null ? String(r.min_qty) : "1",
                  resolved: Number.isFinite(unit) ? unit : null,
                  currency: r.currency_code ?? activeList?.currency_code ?? null,
                  saving: false,
                  status: Number.isFinite(unit) ? "ok" : "missing",
                  dirty: false,
                };
              } catch {
                batch[id] = {
                  input: "",
                  minQty: "1",
                  resolved: null,
                  currency: activeList?.currency_code ?? null,
                  saving: false,
                  status: "missing",
                  dirty: false,
                };
              }
            })
          );
          if (token !== loadAbortRef.current) return;
          setPrices((p) => ({ ...p, ...batch }));
        }
      } finally {
        if (token === loadAbortRef.current) setResolving(false);
      }
    },
    [companyId, priceListId, activeList?.currency_code]
  );

  const onCreateList = async () => {
    if (!canManage) {
      toast.error("مجوز مدیریت لیست قیمت را ندارید.");
      return;
    }
    if (!companyId.trim() || !newListCode.trim() || !newListName.trim()) {
      toast.error("شرکت، کد و نام لیست الزامی است.");
      return;
    }
    setCreatingList(true);
    try {
      const list = await pricingService.createList({
        company_id: companyId.trim(),
        code: newListCode.trim(),
        name: newListName.trim(),
        currency_code: newListCurrency.trim() || "IRR",
        is_default: newListDefault,
      });
      await loadListsForCompany(companyId);
      setPriceListId(list.price_list_id);
      toast.success(`لیست «${list.name}» ایجاد شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد لیست ناموفق بود.");
    } finally {
      setCreatingList(false);
    }
  };

  const markDirty = (variantId: string, patch: Partial<RowPrice>) => {
    setPrices((p) => {
      const row = p[variantId] ?? emptyRow();
      return {
        ...p,
        [variantId]: { ...row, ...patch, dirty: true },
      };
    });
  };

  const saveRow = async (variantId: string) => {
    if (!canManage) {
      toast.error("مجوز ثبت قیمت را ندارید.");
      return;
    }
    if (!priceListId.trim() || !companyId.trim()) {
      toast.error("شرکت و لیست قیمت را انتخاب کنید.");
      return;
    }
    const row = prices[variantId] ?? emptyRow();
    const amount = Number(row.input);
    const minQty = Number(row.minQty || 1);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("قیمت معتبر وارد کنید.");
      return;
    }
    if (!Number.isFinite(minQty) || minQty <= 0) {
      toast.error("حداقل مقدار نامعتبر است.");
      return;
    }
    setPrices((p) => ({ ...p, [variantId]: { ...row, saving: true } }));
    try {
      await pricingService.addItem(priceListId, {
        product_variant_id: variantId,
        unit_price: amount,
        uom_code: template.base_uom_code || "EA",
        min_qty: minQty,
      });
      setPrices((p) => ({
        ...p,
        [variantId]: {
          ...p[variantId],
          saving: false,
          resolved: amount,
          status: "ok",
          dirty: false,
          currency: activeList?.currency_code ?? p[variantId]?.currency,
        },
      }));
      toast.success("قیمت ذخیره شد.");
    } catch (e) {
      setPrices((p) => ({
        ...p,
        [variantId]: { ...p[variantId], saving: false, status: "error" },
      }));
      toast.error(e instanceof Error ? e.message : "ذخیره قیمت ناموفق بود.");
    }
  };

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
      if (onlyActive && v.is_active === false) return false;
      const row = prices[v.product_variant_id];
      if (onlyMissing && row?.status === "ok") return false;
      if (!q) return true;
      const hay = `${v.sku} ${v.name_override ?? ""} ${attrLabel(v)}`.toLowerCase();
      return hay.includes(q);
    });

    const dir = sortDir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      const ra = prices[a.product_variant_id];
      const rb = prices[b.product_variant_id];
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
          cmp = Number(b.is_active !== false) - Number(a.is_active !== false);
          break;
        case "priceStatus":
          cmp = (ra?.status || "").localeCompare(rb?.status || "");
          break;
        case "price": {
          const pa = Number(ra?.input || ra?.resolved || NaN);
          const pb = Number(rb?.input || rb?.resolved || NaN);
          cmp = (Number.isFinite(pa) ? pa : -1) - (Number.isFinite(pb) ? pb : -1);
          break;
        }
      }
      return cmp * dir;
    });
    return list;
  }, [variants, onlyActive, onlyMissing, skuQuery, prices, sortKey, sortDir, template.name]);

  const pageCount = Math.max(1, Math.ceil(filteredSorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [skuQuery, onlyActive, onlyMissing, companyId, priceListId, pageSize, sortKey, sortDir]);

  const applyBulk = async () => {
    if (!canManage || !priceListId) return;
    const amount = Number(bulkPrice);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("قیمت گروهی معتبر نیست.");
      return;
    }
    if (pageRows.length === 0) {
      toast.error("ردیفی در این صفحه نیست.");
      return;
    }
    setBulkSaving(true);
    let ok = 0;
    for (const v of pageRows) {
      try {
        await pricingService.addItem(priceListId, {
          product_variant_id: v.product_variant_id,
          unit_price: amount,
          uom_code: template.base_uom_code || "EA",
          min_qty: Number(prices[v.product_variant_id]?.minQty || 1),
        });
        setPrices((p) => ({
          ...p,
          [v.product_variant_id]: {
            ...(p[v.product_variant_id] ?? emptyRow()),
            input: String(amount),
            resolved: amount,
            status: "ok",
            dirty: false,
            currency: activeList?.currency_code ?? null,
            saving: false,
          },
        }));
        ok++;
      } catch {
        setPrices((p) => ({
          ...p,
          [v.product_variant_id]: {
            ...(p[v.product_variant_id] ?? emptyRow()),
            status: "error",
            saving: false,
          },
        }));
      }
    }
    setBulkSaving(false);
    toast.success(`قیمت گروهی برای ${toFaDigits(String(ok))} ردیف ذخیره شد.`);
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
    return (
      <p className="text-sm text-muted-foreground">
        برای مشاهده قیمت‌ها مجوز لازم را ندارید.
      </p>
    );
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
      <div className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">
        قیمت را برای واحدهای فروش لازم در <span className="text-foreground">لیست قیمت شرکت</span> ثبت
        کنید. لازم نیست همه ردیف‌ها را پر کنید.
        {companyLabel ? (
          <>
            {" "}شرکت: <span className="font-medium text-foreground">{companyLabel}</span>
          </>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label>شرکت قیمت‌گذار</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setPriceListId("");
              loadAbortRef.current++;
              setResolving(false);
            }}
          >
            <option value="">انتخاب شرکت…</option>
            {companyOpts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label>لیست قیمت همان شرکت</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={priceListId}
            disabled={!companyId || loadingLists}
            onChange={(e) => {
              setPriceListId(e.target.value);
              loadAbortRef.current++;
              setResolving(false);
            }}
          >
            <option value="">{loadingLists ? "در حال بارگذاری…" : "انتخاب لیست…"}</option>
            {lists.map((l) => (
              <option key={l.price_list_id} value={l.price_list_id}>
                {l.code} — {l.name}
                {l.is_default ? " (پیش‌فرض)" : ""}
                {l.currency_code ? ` · ${l.currency_code}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full gap-1"
            disabled={resolving || !priceListId || !companyId || pageRows.length === 0}
            onClick={() => void resolveRows(pageRows)}
          >
            {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {resolving ? "در حال خواندن…" : "خواندن قیمت این صفحه"}
          </Button>
        </div>
      </div>

      {companyId && lists.length === 0 && !loadingLists ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border/80 bg-muted/10 p-4">
          <p className="text-sm font-medium">این شرکت هنوز لیست قیمت ندارد</p>
          {canManage ? (
            <div className="grid gap-2 sm:grid-cols-5">
              <Input placeholder="کد" value={newListCode} onChange={(e) => setNewListCode(e.target.value)} />
              <Input placeholder="نام" value={newListName} onChange={(e) => setNewListName(e.target.value)} />
              <Input
                placeholder="ارز"
                value={newListCurrency}
                onChange={(e) => setNewListCurrency(e.target.value)}
              />
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={newListDefault}
                  onChange={(e) => setNewListDefault(e.target.checked)}
                />
                پیش‌فرض
              </label>
              <Button type="button" size="sm" disabled={creatingList} onClick={() => void onCreateList()}>
                {creatingList ? "…" : "ایجاد لیست"}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {companyId && lists.length > 0 && canManage ? (
        <details className="rounded-lg border border-border/50 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-muted-foreground">لیست قیمت اضافه</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-5">
            <Input placeholder="کد" value={newListCode} onChange={(e) => setNewListCode(e.target.value)} />
            <Input placeholder="نام" value={newListName} onChange={(e) => setNewListName(e.target.value)} />
            <Input
              placeholder="ارز"
              value={newListCurrency}
              onChange={(e) => setNewListCurrency(e.target.value)}
            />
            <label className="flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={newListDefault}
                onChange={(e) => setNewListDefault(e.target.checked)}
              />
              پیش‌فرض
            </label>
            <Button type="button" size="sm" disabled={creatingList} onClick={() => void onCreateList()}>
              {creatingList ? "…" : "ایجاد"}
            </Button>
          </div>
        </details>
      ) : null}

      {variants.length === 0 ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
          واحد فروشی برای این محصول ثبت نشده است.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[160px] flex-1">
              <Search className="pointer-events-none absolute start-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-8 ps-8"
                placeholder="جستجوی کد واحد یا نام…"
                value={skuQuery}
                onChange={(e) => setSkuQuery(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
              فقط فعال
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={onlyMissing}
                onChange={(e) => setOnlyMissing(e.target.checked)}
              />
              فقط بدون قیمت
            </label>
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {toFaDigits(String(n))} در صفحه
                </option>
              ))}
            </select>
            {canManage && priceListId ? (
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  className="h-8 w-32"
                  placeholder="قیمت گروهی"
                  value={bulkPrice}
                  onChange={(e) => setBulkPrice(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8"
                  disabled={bulkSaving}
                  onClick={() => void applyBulk()}
                >
                  {bulkSaving ? "…" : "اعمال روی این صفحه"}
                </Button>
              </div>
            ) : null}
            <span className="text-xs text-muted-foreground">
              {toFaDigits(String(filteredSorted.length))} واحد · صفحه{" "}
              {toFaDigits(String(safePage))} از {toFaDigits(String(pageCount))}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2.5">
                    <SortBtn k="sku" label="کد واحد فروش" />
                  </th>
                  <th className="px-3 py-2.5">
                    <SortBtn k="name" label="نام" />
                  </th>
                  <th className="px-3 py-2.5 font-medium">ویژگی</th>
                  <th className="px-3 py-2.5">
                    <SortBtn k="status" label="وضعیت واحد" />
                  </th>
                  <th className="px-3 py-2.5">
                    <SortBtn k="priceStatus" label="وضعیت قیمت" />
                  </th>
                  <th className="px-3 py-2.5">
                    <SortBtn k="price" label="قیمت واحد" />
                  </th>
                  <th className="px-3 py-2.5 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                      ردیفی نیست.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((v) => {
                    const row = prices[v.product_variant_id] ?? emptyRow();
                    const inactive = v.is_active === false;
                    const attrs = attrLabel(v);
                    const showSave = canManage && !!priceListId && (row.dirty || row.status === "error");
                    return (
                      <tr
                        key={v.product_variant_id}
                        className={cn(
                          "border-t border-border/60",
                          inactive && "bg-muted/20 text-muted-foreground",
                          row.dirty && "bg-amber-500/5"
                        )}
                      >
                        <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
                        <td className="max-w-[160px] truncate px-3 py-2" title={v.name_override || template.name}>
                          {v.name_override || template.name}
                        </td>
                        <td
                          className="max-w-[120px] truncate px-3 py-2 text-xs text-muted-foreground"
                          title={attrs || "بدون ویژگی"}
                        >
                          {attrs || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {inactive ? (
                            <StatusChip tone="neutral">غیرفعال</StatusChip>
                          ) : (
                            <StatusChip tone="success">فعال</StatusChip>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {row.status === "ok" && !row.dirty ? (
                            <StatusChip tone="success">ثبت‌شده</StatusChip>
                          ) : row.dirty ? (
                            <StatusChip tone="warning">ویرایش‌شده</StatusChip>
                          ) : row.status === "missing" ? (
                            <StatusChip tone="warning">بدون قیمت</StatusChip>
                          ) : row.status === "error" ? (
                            <StatusChip tone="danger">خطا</StatusChip>
                          ) : (
                            <StatusChip tone="neutral">خوانده‌نشده</StatusChip>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-9 min-w-[140px] w-[160px] text-base tabular-nums"
                              disabled={!canManage || !priceListId}
                              value={row.input}
                              placeholder="۰"
                              onChange={(e) => markDirty(v.product_variant_id, { input: e.target.value })}
                            />
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {row.currency || activeList?.currency_code || "ریال"}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {showSave ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-8 gap-1"
                              disabled={row.saving}
                              onClick={() => void saveRow(v.product_variant_id)}
                            >
                              {row.saving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Save className="h-3.5 w-3.5" />
                              )}
                              ذخیره
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              قبلی
            </Button>
            <span className="text-xs text-muted-foreground">
              صفحه {toFaDigits(String(safePage))} از {toFaDigits(String(pageCount))} ·{" "}
              {toFaDigits(String(pageSize))} ردیف در صفحه
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            >
              بعدی
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
