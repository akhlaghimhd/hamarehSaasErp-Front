"use client";

import { useCallback, useEffect, useState } from "react";
import { pricingService, type PriceListDto } from "../services/pricing-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PageHeader } from "@/shared/components/layout/page-header";

export function PricingHubPage() {
  const [lists, setLists] = useState<PriceListDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("IRR");
  const [listId, setListId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [unitPrice, setUnitPrice] = useState("0");
  const [resolved, setResolved] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLists(await pricingService.list());
    } catch {
      setError("بارگذاری لیست قیمت ناموفق (pricing.list.view).");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreateList = async () => {
    setError(null);
    try {
      const list = await pricingService.createList({
        company_id: companyId.trim(),
        code: code.trim(),
        name: name.trim(),
        currency_code: currency.trim() || "IRR",
      });
      setListId(list.price_list_id);
      setOk(`لیست ایجاد شد: ${list.price_list_id}`);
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
      setOk("قلم قیمت اضافه شد.");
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
      setResolved(JSON.stringify(r));
      setOk("قیمت resolve شد.");
    } catch {
      setError("resolve ناموفق بود.");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="قیمت‌گذاری" description="لیست قیمت و resolve (W0)" />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <section className="space-y-2">
        <h2 className="text-sm font-medium">لیست‌های موجود</h2>
        {lists.length === 0 ? (
          <p className="text-sm text-muted-foreground">خالی</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {lists.map((l) => (
              <li key={l.price_list_id} className="font-mono text-xs">
                {l.code} — {l.name} — {l.price_list_id}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid max-w-xl gap-3 rounded-lg border border-border/70 p-4">
        <Label>company_id</Label>
        <Input className="font-mono text-xs" value={companyId} onChange={(e) => setCompanyId(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="کد" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input placeholder="نام" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Input placeholder="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} />
        <Button size="sm" onClick={() => void onCreateList()}>
          ایجاد لیست
        </Button>
        <Label>price_list_id</Label>
        <Input className="font-mono text-xs" value={listId} onChange={(e) => setListId(e.target.value)} />
        <Label>product_variant_id</Label>
        <Input className="font-mono text-xs" value={variantId} onChange={(e) => setVariantId(e.target.value)} />
        <Input type="number" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="قیمت" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => void onAddItem()}>
            افزودن قلم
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
