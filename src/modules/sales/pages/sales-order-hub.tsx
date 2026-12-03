"use client";

import { useState } from "react";
import { salesService } from "../services/sales-service";
import type { SalesOrderDto } from "../types";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PageHeader } from "@/shared/components/layout/page-header";

export function SalesOrderHubPage() {
  const [companyId, setCompanyId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [currencyId, setCurrencyId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<SalesOrderDto | null>(null);

  const onCreate = async () => {
    setError(null);
    setOk(null);
    if (!companyId.trim() || !customerId.trim() || !currencyId.trim() || !variantId.trim()) {
      setError("شناسه شرکت، مشتری، ارز و variant الزامی است.");
      return;
    }
    setSaving(true);
    try {
      const order = await salesService.createOrder({
        company_id: companyId,
        customer_id: customerId,
        currency_id: currencyId,
        items: [
          {
            product_variant_id: variantId,
            quantity: Number(quantity) || 1,
            unit_price: Number(unitPrice) || 0,
          },
        ],
      });
      setLastOrder(order);
      setOk(`سفارش ایجاد شد: ${order.sales_order_id}`);
    } catch {
      setError("ایجاد سفارش ناموفق بود. مجوز و شناسه‌ها را بررسی کنید.");
    } finally {
      setSaving(false);
    }
  };

  const onConfirm = async () => {
    if (!lastOrder?.sales_order_id) return;
    setConfirming(true);
    setError(null);
    try {
      const order = await salesService.confirmOrder(lastOrder.sales_order_id);
      setLastOrder(order);
      setOk("سفارش تأیید شد (رزرو موجودی در صورت موجودی کافی).");
    } catch {
      setError("تأیید سفارش ناموفق بود (موجودی ناکافی یا مجوز).");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="خرید و فروش"
        description="ایجاد و تأیید سفارش فروش با product_variant_id (W0) — لیست API هنوز در بک‌اند نیست"
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <div className="grid max-w-xl gap-4 rounded-lg border border-border/70 p-4">
        <div className="space-y-2">
          <Label htmlFor="so-company">شناسه شرکت</Label>
          <Input
            id="so-company"
            className="font-mono text-xs"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="so-customer">شناسه مشتری (party)</Label>
          <Input
            id="so-customer"
            className="font-mono text-xs"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="so-currency">شناسه ارز</Label>
          <Input
            id="so-currency"
            className="font-mono text-xs"
            value={currencyId}
            onChange={(e) => setCurrencyId(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="so-variant">product_variant_id</Label>
          <Input
            id="so-variant"
            className="font-mono text-xs"
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="so-qty">تعداد</Label>
            <Input
              id="so-qty"
              type="number"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="so-price">قیمت واحد</Label>
            <Input
              id="so-price"
              type="number"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void onCreate()} disabled={saving}>
            {saving ? "در حال ایجاد…" : "ایجاد سفارش"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void onConfirm()}
            disabled={!lastOrder?.sales_order_id || confirming}
          >
            {confirming ? "در حال تأیید…" : "تأیید سفارش"}
          </Button>
        </div>
      </div>

      {lastOrder ? (
        <div className="rounded-lg border border-border/70 bg-muted/20 p-3 font-mono text-xs">
          <div>sales_order_id: {lastOrder.sales_order_id}</div>
          {lastOrder.status != null ? <div>status: {String(lastOrder.status)}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
