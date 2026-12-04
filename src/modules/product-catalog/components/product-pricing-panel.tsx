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

type RowPrice = {
  input: string;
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
  const [creatingList, setCreatingList] = useState(false);

  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [skuQuery, setSkuQuery] = useState("");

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
      for (const v of vs) {
        init[v.product_variant_id] = {
          input: "",
          resolved: null,
          currency: null,
          saving: false,
          status: "empty",
        };
      }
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
      // فقط لیست‌های همین شرکت (اگر API company_id برگرداند فیلتر اضافه)
      const scoped = ls.filter((l) => !l.company_id || l.company_id === cid);
      setLists(scoped);
      setPriceListId((prev) => {
        if (prev && scoped.some((l) => l.price_list_id === prev)) return prev;
        return scoped[0]?.price_list_id ?? "";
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

  const resolveAll = useCallback(async () => {
    if (!companyId.trim() || !priceListId.trim() || variants.length === 0) return;
    setResolving(true);
    const next: Record<string, RowPrice> = { ...prices };
    await Promise.all(
      variants.map(async (v) => {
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
            input: Number.isFinite(unit) ? String(unit) : next[id]?.input ?? "",
            resolved: Number.isFinite(unit) ? unit : null,
            currency:
              (r as { currency_code?: string }).currency_code ?? activeList?.currency_code ?? null,
            saving: false,
            status: Number.isFinite(unit) ? "ok" : "missing",
          };
        } catch {
          next[id] = {
            input: next[id]?.input ?? "",
            resolved: null,
            currency: activeList?.currency_code ?? null,
            saving: false,
            status: "missing",
          };
        }
      })
    );
    setPrices(next);
    setResolving(false);
  }, [companyId, priceListId, variants, prices, activeList?.currency_code]);

  useEffect(() => {
    if (companyId && priceListId && variants.length > 0) void resolveAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, priceListId, variants.length]);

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
      });
      setLists((prev) => [...prev, list]);
      setPriceListId(list.price_list_id);
      toast.success(`لیست «${list.name}» برای ${companyLabel || "شرکت انتخاب‌شده"} ایجاد شد.`);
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
    const row = prices[variantId];
    const amount = Number(row?.input);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("قیمت معتبر وارد کنید.");
      return;
    }
    setPrices((p) => ({ ...p, [variantId]: { ...p[variantId], saving: true } }));
    try {
      await pricingService.addItem(priceListId, {
        product_variant_id: variantId,
        unit_price: amount,
        uom_code: template.base_uom_code || "EA",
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
      toast.success("قیمت در لیست این شرکت ذخیره شد.");
    } catch (e) {
      setPrices((p) => ({
        ...p,
        [variantId]: { ...p[variantId], saving: false, status: "error" },
      }));
      toast.error(e instanceof Error ? e.message : "ذخیره قیمت ناموفق بود.");
    }
  };

  const visibleVariants = useMemo(() => {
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
      {/* سه تصمیم روی UI */}
      <div className="space-y-2 rounded-xl border border-border/70 bg-card p-4 text-sm">
        <p className="font-medium text-foreground">قواعد این تب (هلدینگ)</p>
        <ul className="list-disc space-y-1.5 pe-5 text-muted-foreground">
          <li>
            <span className="text-foreground">کاتالوگ و SKU</span> در سطح گروه (tenant) تعریف می‌شود —
            اینجا فقط قیمت می‌گذارید، کالا را دوباره نمی‌سازید.
          </li>
          <li>
            <span className="text-foreground">قیمت</span> فقط داخل{" "}
            <span className="text-foreground">لیست قیمت یک شرکت</span> ذخیره می‌شود. با عوض کردن شرکت،
            لیست‌ها و قیمت‌ها عوض می‌شوند.
          </li>
          <li>
            <span className="text-foreground">نمایندگی / کانال</span> اینجا قیمت پایه نمی‌گذارد؛ مسیر
            جدا (توافق کانال) دارد.
          </li>
        </ul>
        <p className="text-xs text-muted-foreground">
          محصول: <span className="font-medium text-foreground">{template.name}</span>
          {companyLabel ? (
            <>
              {" · "}شرکت قیمت‌گذار:{" "}
              <span className="font-medium text-foreground">{companyLabel}</span>
            </>
          ) : null}
        </p>
      </div>

      {/* انتخاب شرکت و لیست */}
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
          <p className="text-[11px] text-muted-foreground">
            فقط شرکت‌هایی که در Scope شماست در این فهرست می‌آید.
          </p>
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
                {l.currency_code ? ` (${l.currency_code})` : ""}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-muted-foreground">
            قیمت‌هایی که ذخیره می‌کنید فقط به این لیست و این شرکت تعلق دارند.
          </p>
        </div>
        <div className="flex items-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full gap-1"
            disabled={resolving || !priceListId || !companyId}
            onClick={() => void resolveAll()}
          >
            {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            بارگذاری قیمت‌های لیست
          </Button>
        </div>
      </div>

      {/* ایجاد لیست برای شرکت انتخاب‌شده */}
      {companyId && lists.length === 0 && !loadingLists ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border/80 bg-muted/10 p-4">
          <p className="text-sm font-medium">این شرکت هنوز لیست قیمت ندارد</p>
          <p className="text-xs text-muted-foreground">
            یک لیست برای <span className="font-medium text-foreground">{companyLabel}</span> بسازید.
            شرکت‌های دیگر این لیست را مالک نیستند.
          </p>
          {canManage ? (
            <div className="grid gap-2 sm:grid-cols-4">
              <Input
                placeholder="کد (مثلاً STD)"
                value={newListCode}
                onChange={(e) => setNewListCode(e.target.value)}
              />
              <Input
                placeholder="نام"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
              />
              <Input
                placeholder="ارز"
                value={newListCurrency}
                onChange={(e) => setNewListCurrency(e.target.value)}
              />
              <Button
                type="button"
                size="sm"
                disabled={creatingList}
                onClick={() => void onCreateList()}
              >
                {creatingList ? "…" : "ایجاد لیست برای این شرکت"}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">مجوز ایجاد لیست را ندارید.</p>
          )}
        </div>
      ) : null}

      {companyId && lists.length > 0 && canManage ? (
        <details className="rounded-lg border border-border/50 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-muted-foreground">لیست قیمت جدید برای همین شرکت</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            <Input
              placeholder="کد"
              value={newListCode}
              onChange={(e) => setNewListCode(e.target.value)}
            />
            <Input
              placeholder="نام"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
            />
            <Input
              placeholder="ارز"
              value={newListCurrency}
              onChange={(e) => setNewListCurrency(e.target.value)}
            />
            <Button type="button" size="sm" disabled={creatingList} onClick={() => void onCreateList()}>
              {creatingList ? "…" : "ایجاد"}
            </Button>
          </div>
        </details>
      ) : null}

      {/* فیلتر جدول SKU */}
      {variants.length === 0 ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
          <p className="font-medium text-foreground">SKUای برای این محصول نیست.</p>
          <p className="mt-1 text-muted-foreground">
            ابتدا در تب «واحدهای فروش» واحد بسازید؛ بعد اینجا فقط برای شرکت و لیست انتخاب‌شده قیمت
            بگذارید.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute start-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-8 ps-8"
                placeholder="جستجوی SKU یا ویژگی…"
                value={skuQuery}
                onChange={(e) => setSkuQuery(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="rounded border-input"
                checked={onlyActive}
                onChange={(e) => setOnlyActive(e.target.checked)}
              />
              فقط فعال
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="rounded border-input"
                checked={onlyMissing}
                onChange={(e) => setOnlyMissing(e.target.checked)}
              />
              فقط بدون قیمت در این لیست
            </label>
            <span className="text-xs text-muted-foreground">
              نمایش {toFaDigits(String(visibleVariants.length))} از {toFaDigits(String(variants.length))}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2.5 font-medium">SKU</th>
                  <th className="px-3 py-2.5 font-medium">نام</th>
                  <th className="px-3 py-2.5 font-medium">ویژگی‌ها</th>
                  <th className="px-3 py-2.5 font-medium">وضعیت واحد</th>
                  <th className="px-3 py-2.5 font-medium">قیمت در این لیست</th>
                  <th className="px-3 py-2.5 font-medium">قیمت واحد</th>
                  <th className="px-3 py-2.5 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {visibleVariants.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                      با فیلتر فعلی ردیفی نیست.
                    </td>
                  </tr>
                ) : (
                  visibleVariants.map((v) => {
                    const row = prices[v.product_variant_id] ?? {
                      input: "",
                      resolved: null,
                      currency: null,
                      saving: false,
                      status: "empty" as const,
                    };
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
                            <StatusChip tone="success">ثبت در لیست</StatusChip>
                          ) : row.status === "missing" ? (
                            <StatusChip tone="warning">بدون قیمت</StatusChip>
                          ) : row.status === "error" ? (
                            <StatusChip tone="danger">خطا</StatusChip>
                          ) : (
                            <StatusChip tone="neutral">—</StatusChip>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex max-w-[160px] items-center gap-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-8"
                              disabled={!canManage || !priceListId || !companyId}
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
                            disabled={!canManage || row.saving || !priceListId || !companyId}
                            onClick={() => void saveRow(v.product_variant_id)}
                          >
                            {row.saving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            ذخیره در لیست
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-muted-foreground">
            لازم نیست برای همه ردیف‌ها قیمت بگذارید — فقط SKUهایی که این شرکت می‌فروشد.
            {activeList ? (
              <>
                {" "}لیست فعال:{" "}
                <span className="font-medium text-foreground">
                  {activeList.code} — {activeList.name}
                </span>
              </>
            ) : null}
          </p>
        </>
      )}
    </div>
  );
}
