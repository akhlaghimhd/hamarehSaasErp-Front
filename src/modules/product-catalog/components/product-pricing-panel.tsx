"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Save } from "lucide-react";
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
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, RowPrice>>({});

  const [newListCode, setNewListCode] = useState("STD");
  const [newListName, setNewListName] = useState("لیست استاندارد");
  const [newListCurrency, setNewListCurrency] = useState("IRR");
  const [creatingList, setCreatingList] = useState(false);

  const activeList = useMemo(
    () => lists.find((l) => l.price_list_id === priceListId) ?? null,
    [lists, priceListId]
  );

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vs, ls, cos] = await Promise.all([
        productCatalogService.listVariants(template.product_template_id),
        pricingService.list().catch(() => [] as PriceListDto[]),
        commercialLookups.companies().catch(() => []),
      ]);
      // همه SKUها (فعال و غیرفعال) — قبلاً فقط فعال فیلتر می‌شد و تب خالی به نظر می‌رسید
      setVariants(vs);
      setLists(ls);
      setCompanyOpts(cos.map((c) => ({ value: c.company_id, label: labelCompany(c) })));
      if (!companyId && cos[0]?.company_id) {
        setCompanyId(cos[0].company_id);
      }
      if (!priceListId && ls[0]?.price_list_id) {
        setPriceListId(ls[0].price_list_id);
      }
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
  }, [template.product_template_id, companyId, priceListId]);

  useEffect(() => {
    void loadCore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.product_template_id]);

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
    if (companyId && priceListId && variants.length > 0) {
      void resolveAll();
    }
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
      toast.success("لیست قیمت ایجاد شد.");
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
    if (!priceListId.trim()) {
      toast.error("ابتدا یک لیست قیمت انتخاب کنید.");
      return;
    }
    const row = prices[variantId];
    const amount = Number(row?.input);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("قیمت معتبر وارد کنید.");
      return;
    }
    setPrices((p) => ({
      ...p,
      [variantId]: { ...p[variantId], saving: true },
    }));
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
      toast.success("قیمت ذخیره شد.");
    } catch (e) {
      setPrices((p) => ({
        ...p,
        [variantId]: { ...p[variantId], saving: false, status: "error" },
      }));
      toast.error(e instanceof Error ? e.message : "ذخیره قیمت ناموفق بود.");
    }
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
        <Button size="sm" variant="outline" onClick={() => void loadCore()}>
          تلاش مجدد
        </Button>
      </div>
    );
  }

  const inactiveCount = variants.filter((v) => v.is_active === false).length;

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border/60 bg-muted/20 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">کار این تب خیلی ساده است:</p>
        <ol className="mt-2 list-decimal space-y-1 pe-5">
          <li>شرکت و لیست قیمت را انتخاب کنید (مثلاً لیست استاندارد).</li>
          <li>برای هر SKU عدد قیمت را بنویسید و «ذخیره» بزنید.</li>
        </ol>
        <p className="mt-2 text-xs">
          محصول فعلی: <span className="font-medium text-foreground">{template.name}</span>
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label>شرکت</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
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
          <Label>لیست قیمت</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={priceListId}
            onChange={(e) => setPriceListId(e.target.value)}
          >
            <option value="">انتخاب لیست…</option>
            {lists.map((l) => (
              <option key={l.price_list_id} value={l.price_list_id}>
                {l.code} — {l.name}
                {l.currency_code ? ` (${l.currency_code})` : ""}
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
            disabled={resolving || !priceListId || !companyId}
            onClick={() => void resolveAll()}
          >
            {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            بارگذاری قیمت‌ها
          </Button>
        </div>
      </div>

      {lists.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border/80 bg-card p-4">
          <p className="text-sm font-medium">هنوز لیست قیمت ندارید</p>
          <p className="text-xs text-muted-foreground">یک لیست بسازید تا بتوانید قیمت SKUها را ذخیره کنید.</p>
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
                disabled={creatingList || !companyId}
                onClick={() => void onCreateList()}
              >
                {creatingList ? "…" : "ایجاد لیست"}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {variants.length === 0 ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
          <p className="font-medium text-foreground">برای این محصول هنوز هیچ واحد فروشی (SKU) ثبت نشده.</p>
          <p className="mt-1 text-muted-foreground">
            بروید تب <span className="font-medium">«واحدهای فروش»</span> → ثبت دستی یا تولید از ویژگی‌ها.
            بعد اینجا برگردید و قیمت بگذارید.
          </p>
        </div>
      ) : (
        <>
          {inactiveCount > 0 ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {toFaDigits(String(inactiveCount))} واحد فروش غیرفعال هم در جدول آمده‌اند؛ می‌توانید برایشان قیمت
              بگذارید یا در تب واحدهای فروش دوباره فعالشان کنید.
            </p>
          ) : null}
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2.5 font-medium">SKU</th>
                  <th className="px-3 py-2.5 font-medium">نام</th>
                  <th className="px-3 py-2.5 font-medium">ویژگی‌ها</th>
                  <th className="px-3 py-2.5 font-medium">SKU</th>
                  <th className="px-3 py-2.5 font-medium">وضعیت قیمت</th>
                  <th className="px-3 py-2.5 font-medium">قیمت واحد</th>
                  <th className="px-3 py-2.5 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => {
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
                          <StatusChip tone="success">ثبت‌شده</StatusChip>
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
                            disabled={!canManage || !priceListId}
                            value={row.input}
                            onChange={(e) =>
                              setPrices((p) => ({
                                ...p,
                                [v.product_variant_id]: {
                                  ...row,
                                  input: e.target.value,
                                },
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
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="text-xs text-muted-foreground">
        تعداد واحد فروش: {toFaDigits(String(variants.length))}
        {activeList ? (
          <>
            {" · "}لیست: <span className="font-medium text-foreground">{activeList.name}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}
