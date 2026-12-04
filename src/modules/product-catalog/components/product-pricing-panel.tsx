"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, Loader2, Plus, Save, Search } from "lucide-react";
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
import { cn, toFaDigits } from "@/shared/lib/utils";

const PERM_VIEW = "pricing.list.view";
const PERM_MANAGE = "pricing.list.manage";
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type TierDraft = { min_qty: string; unit_price: string };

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

  const [newListCode, setNewListCode] = useState("STD");
  const [newListName, setNewListName] = useState("لیست استاندارد");
  const [newListCurrency, setNewListCurrency] = useState("IRR");
  const [creatingList, setCreatingList] = useState(false);

  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [skuQuery, setSkuQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draftTier, setDraftTier] = useState<Record<string, TierDraft>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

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
    } catch (e) {
      setError(e instanceof Error ? e.message : "بارگذاری ناموفق بود.");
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
      toast.error("بارگذاری لیست قیمت ناموفق بود.");
    } finally {
      setLoadingLists(false);
    }
  }, []);

  /** یک درخواست برای همه پله‌های قیمت این محصول در لیست — نه resolve تکی */
  const loadItems = useCallback(
    async (listId: string, vs: ProductVariantDto[]) => {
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
    },
    []
  );

  useEffect(() => {
    void loadVariantsAndCompanies();
  }, [loadVariantsAndCompanies]);

  useEffect(() => {
    if (companyId) void loadListsForCompany(companyId);
  }, [companyId, loadListsForCompany]);

  useEffect(() => {
    if (priceListId && variants.length) void loadItems(priceListId, variants);
    else setItemsByVariant({});
  }, [priceListId, variants, loadItems]);

  const filtered = useMemo(() => {
    const q = skuQuery.trim().toLowerCase();
    return variants.filter((v) => {
      if (onlyActive && v.is_active === false) return false;
      const tiers = itemsByVariant[v.product_variant_id] ?? [];
      if (onlyMissing && tiers.length > 0) return false;
      if (!q) return true;
      const hay = `${v.sku} ${v.name_override ?? ""} ${attrLabel(v)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [variants, onlyActive, onlyMissing, skuQuery, itemsByVariant]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [skuQuery, onlyActive, onlyMissing, companyId, priceListId, pageSize]);

  const onCreateList = async () => {
    if (!canManage || !companyId.trim()) return;
    setCreatingList(true);
    try {
      const list = await pricingService.createList({
        company_id: companyId.trim(),
        code: newListCode.trim() || "STD",
        name: newListName.trim() || "لیست استاندارد",
        currency_code: newListCurrency.trim() || "IRR",
        is_default: true,
      });
      await loadListsForCompany(companyId);
      setPriceListId(list.price_list_id);
      toast.success("لیست قیمت ایجاد شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد لیست ناموفق بود.");
    } finally {
      setCreatingList(false);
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
      {/* ابعاد فعال — الگوی لیست قیمت ERP */}
      <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
        <p className="text-sm font-medium text-foreground">ابعاد قیمت این صفحه</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-muted px-2.5 py-1">شرکت: {companyLabel || "—"}</span>
          <span className="rounded-full bg-muted px-2.5 py-1">
            لیست: {activeList ? `${activeList.code} · ${activeList.currency_code ?? ""}` : "—"}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1">واحد فروش (کد واحد)</span>
          <span className="rounded-full bg-primary/10 text-primary px-2.5 py-1">تیراژ (از مقدار)</span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          مثل Dynamics / Odoo: برای هر واحد فروش چند پله «از تعداد X → قیمت واحد» تعریف می‌شود. سفارش با
          تعداد N بالاترین پله‌ای که N ≥ از مقدار باشد را می‌گیرد. نماینده و شعبه روی توافق کانال / سقف
          فروش است — نه در این جدول.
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
          <Label>لیست قیمت شرکت</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={priceListId}
            disabled={!companyId || loadingLists}
            onChange={(e) => setPriceListId(e.target.value)}
          >
            <option value="">{loadingLists ? "…" : "انتخاب لیست…"}</option>
            {lists.map((l) => (
              <option key={l.price_list_id} value={l.price_list_id}>
                {l.code} — {l.name}
                {l.is_default ? " (پیش‌فرض)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {companyId && lists.length === 0 && !loadingLists ? (
        <div className="rounded-xl border border-dashed p-4 space-y-3">
          <p className="text-sm font-medium">این شرکت لیست قیمت ندارد</p>
          {canManage ? (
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
          ) : null}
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
        {loadingItems ? (
          <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> در حال خواندن پله‌ها…
          </span>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr className="text-right">
              <th className="w-8 p-2" />
              <th className="p-2 font-medium">کد واحد فروش</th>
              <th className="p-2 font-medium">نام</th>
              <th className="p-2 font-medium">وضعیت</th>
              <th className="p-2 font-medium">پله‌ها</th>
              <th className="p-2 font-medium">قیمت پایه (از ۱)</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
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
                return (
                  <>
                    <tr key={id} className="border-t border-border/50 hover:bg-muted/20">
                      <td className="p-2">
                        <button
                          type="button"
                          className="rounded p-1 hover:bg-muted"
                          onClick={() => setExpanded((e) => ({ ...e, [id]: !open }))}
                          aria-label="پله‌های تیراژ"
                        >
                          {open ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronLeft className="h-4 w-4" />
                          )}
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
                        <StatusChip
                          status={v.is_active === false ? "inactive" : "active"}
                          label={v.is_active === false ? "غیرفعال" : "فعال"}
                        />
                      </td>
                      <td className="p-2 tabular-nums">{toFaDigits(String(tiers.length))}</td>
                      <td className="p-2 tabular-nums font-medium">
                        {base
                          ? toFaDigits(String(num(base.unit_price)))
                          : (
                              <span className="text-muted-foreground font-normal">ثبت نشده</span>
                            )}
                      </td>
                    </tr>
                    {open ? (
                      <tr key={`${id}-tiers`} className="border-t border-border/30 bg-muted/15">
                        <td colSpan={6} className="p-3">
                          <div className="space-y-3 max-w-xl">
                            <p className="text-xs text-muted-foreground">
                              پله تیراژ (از مقدار → قیمت واحد) — الگوی quantity break
                            </p>
                            <div className="rounded-lg border border-border/60 overflow-hidden">
                              <table className="w-full text-xs">
                                <thead className="bg-muted/50 text-muted-foreground">
                                  <tr className="text-right">
                                    <th className="p-2">از تعداد</th>
                                    <th className="p-2">قیمت واحد</th>
                                    <th className="p-2 w-24" />
                                  </tr>
                                </thead>
                                <tbody>
                                  {tiers.map((t) => (
                                    <tr key={t.price_list_item_id} className="border-t border-border/40">
                                      <td className="p-2 tabular-nums">{toFaDigits(String(t.min_qty))}</td>
                                      <td className="p-2 tabular-nums">{toFaDigits(String(t.unit_price))}</td>
                                      <td className="p-2 text-muted-foreground">ثبت‌شده</td>
                                    </tr>
                                  ))}
                                  {!tiers.length ? (
                                    <tr>
                                      <td colSpan={3} className="p-2 text-muted-foreground">
                                        هنوز پله‌ای نیست — از فرم زیر اضافه کنید (معمولاً از ۱ شروع کنید).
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
                                  <Label className="text-xs">قیمت واحد</Label>
                                  <Input
                                    className="h-8 w-36"
                                    inputMode="decimal"
                                    value={draft.unit_price}
                                    onChange={(e) =>
                                      setDraftTier((d) => ({
                                        ...d,
                                        [id]: { ...draft, unit_price: e.target.value },
                                      }))
                                    }
                                  />
                                </div>
                                <Button
                                  size="sm"
                                  className="h-8 gap-1"
                                  disabled={savingKey?.startsWith(id)}
                                  onClick={() => {
                                    const mq = Number(draft.min_qty);
                                    const up = Number(draft.unit_price);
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
                  </>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {toFaDigits(String(filtered.length))} واحد · صفحه {toFaDigits(String(safePage))} از{" "}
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
