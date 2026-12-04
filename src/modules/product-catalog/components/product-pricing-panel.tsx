"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Save, Search } from "lucide-react";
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
const PAGE_SIZE = 25;

type RowPrice = {
  input: string;
  minQty: string;
  resolved: number | null;
  currency: string | null;
  saving: boolean;
  status: "empty" | "ok" | "missing" | "error";
};

function attrLabel(v: ProductVariantDto): string {
  const parts = (v.attribute_values ?? [])
    .map((a) => a.value_name || a.value_code)
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

function emptyRow(): RowPrice {
  return {
    input: "",
    minQty: "1",
    resolved: null,
    currency: null,
    saving: false,
    status: "empty",
  };
}

export function ProductPricingPanel({ template }: { template: ProductTemplateDto }) {
  const canView = usePermission(PERM_VIEW);
  const canManage = usePermission(PERM_MANAGE);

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

  const activeList = useMemo(
    () => lists.find((l) => l.price_list_id === priceListId) ?? null,
    [lists, priceListId]
  );

  const companyLabel = useMemo(
    () => companyOpts.find((c) => c.value === companyId)?.label ?? "",
    [companyOpts, companyId]
  );

  const isSingleCompany = companyOpts.length <= 1;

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

  // مهم: resolve خودکار برای همه SKUها ممنوع — باعث قفل شدن صفحه می‌شد
  const resolveRows = useCallback(
    async (rows: ProductVariantDto[]) => {
      if (!companyId.trim() || !priceListId.trim() || rows.length === 0) return;
      setResolving(true);
      const next: Record<string, RowPrice> = {};
      // سریالی / دسته‌ای کوچک تا سرور و مرورگر نترکد
      const chunk = 8;
      for (let i = 0; i < rows.length; i += chunk) {
        const slice = rows.slice(i, i + chunk);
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
              next[id] = {
                input: Number.isFinite(unit) ? String(unit) : "",
                minQty: r.min_qty != null ? String(r.min_qty) : "1",
                resolved: Number.isFinite(unit) ? unit : null,
                currency: r.currency_code ?? activeList?.currency_code ?? null,
                saving: false,
                status: Number.isFinite(unit) ? "ok" : "missing",
              };
            } catch {
              next[id] = {
                input: "",
                minQty: "1",
                resolved: null,
                currency: activeList?.currency_code ?? null,
                saving: false,
                status: "missing",
              };
            }
          })
        );
        setPrices((p) => ({ ...p, ...next }));
      }
      setResolving(false);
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
      toast.success(`لیست «${list.name}» برای ${companyLabel || "شرکت"} ایجاد شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد لیست ناموفق بود.");
    } finally {
      setCreatingList(false);
    }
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
    if (activeList?.company_id && activeList.company_id !== companyId) {
      toast.error("این لیست متعلق به شرکت دیگری است.");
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
      toast.error("حداقل مقدار باید بزرگ‌تر از صفر باشد.");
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

  const filteredVariants = useMemo(() => {
    const q = skuQuery.trim().toLowerCase();
    return variants.filter((v) => {
      if (onlyActive && v.is_active === false) return false;
      const row = prices[v.product_variant_id];
      if (onlyMissing && row?.status === "ok") return false;
      if (!q) return true;
      const hay = `${v.sku} ${v.name_override ?? ""} ${attrLabel(v)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [variants, onlyActive, onlyMissing, skuQuery, prices]);

  const pageCount = Math.max(1, Math.ceil(filteredVariants.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredVariants.slice(start, start + PAGE_SIZE);
  }, [filteredVariants, safePage]);

  useEffect(() => {
    setPage(1);
  }, [skuQuery, onlyActive, onlyMissing, companyId, priceListId]);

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
    toast.success(`قیمت گروهی برای ${toFaDigits(String(ok))} ردیف این صفحه ذخیره شد.`);
  };

  if (!canView) {
    return (
      <p className="text-sm text-muted-foreground">
        برای مشاهده قیمت‌ها مجوز <span className="font-mono text-xs">pricing.list.view</span> لازم است.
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
      <div className="space-y-2 rounded-xl border border-border/70 bg-card p-4 text-sm">
        <p className="font-medium text-foreground">قیمت روی لیست شرکت</p>
        <p className="text-muted-foreground">
          قیمت‌ها را فقط برای ردیف‌های لازم وارد کنید. بارگذاری خودکار برای همه SKUها غیرفعال است تا صفحه
          قفل نشود — از دکمه «بارگذاری قیمت‌های این صفحه» استفاده کنید.
        </p>
        <p className="text-xs text-muted-foreground">
          محصول: <span className="font-medium text-foreground">{template.name}</span>
          {companyLabel ? (
            <>
              {" · "}شرکت: <span className="font-medium text-foreground">{companyLabel}</span>
            </>
          ) : null}
          {isSingleCompany ? " · تک‌شرکتی" : null}
        </p>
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
            onChange={(e) => setPriceListId(e.target.value)}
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
            بارگذاری قیمت‌های این صفحه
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
          <summary className="cursor-pointer text-muted-foreground">لیست قیمت اضافه برای همین شرکت</summary>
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
          <p className="font-medium text-foreground">SKUای برای این محصول نیست.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute start-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-8 ps-8"
                placeholder="جستجوی SKU…"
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
            {canManage && priceListId ? (
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  className="h-8 w-28"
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
              {toFaDigits(String(filteredVariants.length))} واحد · صفحه{" "}
              {toFaDigits(String(safePage))} از {toFaDigits(String(pageCount))}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[780px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2.5 font-medium">SKU</th>
                  <th className="px-3 py-2.5 font-medium">نام</th>
                  <th className="px-3 py-2.5 font-medium">ویژگی‌ها</th>
                  <th className="px-3 py-2.5 font-medium">وضعیت</th>
                  <th className="px-3 py-2.5 font-medium">در لیست</th>
                  <th className="px-3 py-2.5 font-medium">از مقدار</th>
                  <th className="px-3 py-2.5 font-medium">قیمت واحد</th>
                  <th className="px-3 py-2.5 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                      ردیفی نیست.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((v) => {
                    const row = prices[v.product_variant_id] ?? emptyRow();
                    const inactive = v.is_active === false;
                    return (
                      <tr
                        key={v.product_variant_id}
                        className={cn(
                          "border-t border-border/60",
                          inactive && "bg-muted/20 text-muted-foreground"
                        )}
                      >
                        <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
                        <td className="px-3 py-2">{v.name_override || template.name}</td>
                        <td className="px-3 py-2 text-xs">{attrLabel(v)}</td>
                        <td className="px-3 py-2">
                          {inactive ? (
                            <StatusChip tone="neutral">غیرفعال</StatusChip>
                          ) : (
                            <StatusChip tone="success">فعال</StatusChip>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {row.status === "ok" ? (
                            <StatusChip tone="success">ثبت</StatusChip>
                          ) : row.status === "missing" ? (
                            <StatusChip tone="warning">خالی</StatusChip>
                          ) : row.status === "error" ? (
                            <StatusChip tone="danger">خطا</StatusChip>
                          ) : (
                            <StatusChip tone="neutral">—</StatusChip>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min={0.0001}
                            step="any"
                            className="h-8 w-20"
                            disabled={!canManage || !priceListId}
                            value={row.minQty}
                            onChange={(e) =>
                              setPrices((p) => ({
                                ...p,
                                [v.product_variant_id]: { ...row, minQty: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex max-w-[150px] items-center gap-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-8"
                              disabled={!canManage || !priceListId}
                              value={row.input}
                              onChange={(e) =>
                                setPrices((p) => ({
                                  ...p,
                                  [v.product_variant_id]: { ...row, input: e.target.value },
                                }))
                              }
                            />
                            <span className="text-[10px] text-muted-foreground">
                              {row.currency || activeList?.currency_code || ""}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-8 gap-1"
                            disabled={!canManage || row.saving || !priceListId}
                            onClick={() => void saveRow(v.product_variant_id)}
                          >
                            {row.saving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            ذخیره
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-2">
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
              صفحه {toFaDigits(String(safePage))} / {toFaDigits(String(pageCount))}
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
