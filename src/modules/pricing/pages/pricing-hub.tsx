"use client";

import { useCallback, useEffect, useState } from "react";
import { pricingService, type PriceListDto } from "../services/pricing-service";
import { commercialLookups, labelCompany } from "@/shared/commercial/lookups";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PageHeader } from "@/shared/components/layout/page-header";

export function PricingHubPage() {
  const [lists, setLists] = useState<PriceListDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [companyOpts, setCompanyOpts] = useState<{ value: string; label: string }[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [code, setCode] = useState("STD");
  const [name, setName] = useState("لیست استاندارد");
  const [currency, setCurrency] = useState("IRR");
  const [listId, setListId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [unitPrice, setUnitPrice] = useState("0");
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    void commercialLookups.companies().then((cos) => {
      const opts = cos.map((c) => ({ value: c.company_id, label: labelCompany(c) }));
      setCompanyOpts(opts);
      if (opts[0] && !companyId) setCompanyId(opts[0].value);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    if (!companyId.trim()) {
      setLists([]);
      return;
    }
    try {
      setLists(await pricingService.list(companyId.trim()));
      setError(null);
    } catch {
      setError("بارگذاری لیست قیمت ناموفق (pricing.list.view / company_id).");
    }
  }, [companyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreateList = async () => {
    setError(null);
    if (!companyId.trim()) {
      setError("شرکت الزامی است.");
      return;
    }
    try {
      const list = await pricingService.createList({
        company_id: companyId.trim(),
        code: code.trim(),
        name: name.trim(),
        currency_code: currency.trim() || "IRR",
        is_default: true,
      });
      setListId(list.price_list_id);
      setOk(`لیست ایجاد شد: ${list.code}`);
      await load();
    } catch {
      setError("ایجاد لیست ناموفق بود.");
    }
  };

  const onAddItem = async () => {
    if (!listId.trim() || !variantId.trim()) {
      setError("شناسه لیست و variant الزامی است.");
      return;
    }
    try {
      await pricingService.addItem(listId, {
        product_variant_id: variantId,
        unit_price: Number(unitPrice) || 0,
      });
      setOk("قلم قیمت ذخیره شد.");
    } catch {
      setError("افزودن قلم ناموفق بود.");
    }
  };

  const onResolve = async () => {
    try {
      const r = await pricingService.resolve({
        company_id: companyId.trim(),
        product_variant_id: variantId.trim(),
        price_list_id: listId.trim() || undefined,
      });
      setResolved(JSON.stringify(r, null, 2));
      setOk("قیمت resolve شد.");
    } catch {
      setError("resolve ناموفق بود.");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="قیمت‌گذاری"
        description="لیست قیمت per company — برای قیمت روی محصول از کاتالوگ → جزئیات → تب قیمت استفاده کنید"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <div className="max-w-xl space-y-2">
        <Label>شرکت</Label>
        <select
          className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
        >
          <option value="">انتخاب…</option>
          {companyOpts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">لیست‌های این شرکت</h2>
        {lists.length === 0 ? (
          <p className="text-sm text-muted-foreground">خالی — یک لیست بسازید.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {lists.map((l) => (
              <li key={l.price_list_id} className="font-mono text-xs">
                {l.code} — {l.name}
                {l.is_default ? " · پیش‌فرض" : ""} — {l.price_list_id}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid max-w-xl gap-3 rounded-lg border border-border/70 p-4">
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="کد" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input placeholder="نام" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Input placeholder="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} />
        <Button size="sm" onClick={() => void onCreateList()}>
          ایجاد لیست پیش‌فرض
        </Button>
        <Label>price_list_id</Label>
        <Input className="font-mono text-xs" value={listId} onChange={(e) => setListId(e.target.value)} />
        <Label>product_variant_id</Label>
        <Input className="font-mono text-xs" value={variantId} onChange={(e) => setVariantId(e.target.value)} />
        <Input type="number" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="قیمت" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => void onAddItem()}>
            ذخیره قلم
          </Button>
          <Button size="sm" variant="outline" onClick={() => void onResolve()}>
            Resolve قیمت
          </Button>
        </div>
        {resolved ? <pre className="overflow-x-auto rounded bg-muted/40 p-2 text-xs">{resolved}</pre> : null}
      </div>
    </div>
  );
}
