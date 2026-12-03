"use client";

import { useCallback, useEffect, useState } from "react";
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
  const [warehouseId, setWarehouseId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<SalesOrderDto | null>(null);
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);

  const loadOrders = useCallback(async () => {
    setLoadingList(true);
    try {
      const rows = await salesService.listOrders();
      setOrders(rows);
    } catch {
      /* list may 403 until view permission */
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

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
        warehouse_id: warehouseId || undefined,
        items: [
          {
            product_variant_id: variantId,
            quantity: Number(quantity) || 1,
            unit_price: Number(unitPrice) || 0,
          },
        ],
      });
      setLastOrder(order);
      setOk(`سفارش ایجاد شد: ${order.order_number ?? order.sales_order_id}`);
      await loadOrders();
    } catch {
      setError("ایجاد سفارش ناموفق بود. مجوز و شناسه‌ها را بررسی کنید.");
    } finally {
      setSaving(false);
    }
  };

  const onConfirm = async (id?: string) => {
    const orderId = id ?? lastOrder?.sales_order_id;
    if (!orderId) return;
    setConfirming(true);
    setError(null);
    try {
      const order = await salesService.confirmOrder(orderId);
      setLastOrder(order);
      setOk("سفارش تأیید شد (رزرو موجودی در صورت موجودی و warehouse_id).");
      await loadOrders();
    } catch {
      setError("تأیید سفارش ناموفق بود (موجودی، warehouse_id یا مجوز).");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="خرید و فروش"
        description="سفارش فروش با product_variant_id — لیست + ایجاد + تأیید"
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <section className="space-y-2">
        <h2 className="text-sm font-medium">سفارش‌های اخیر</h2>
        {loadingList ? (
          <p className="text-sm text-muted-foreground">در حال بارگذاری…</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">سفارشی نیست یا مجوز view ندارید.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2 font-medium">شماره</th>
                  <th className="px-3 py-2 font-medium">وضعیت</th>
                  <th className="px-3 py-2 font-medium">مبلغ</th>
                  <th className="px-3 py-2 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.sales_order_id} className="border-t border-border/60">
                    <td className="px-3 py-2 font-mono text-xs">
                      {o.order_number ?? o.sales_order_id}
                    </td>
                    <td className="px-3 py-2">{String(o.status ?? "—")}</td>
                    <td className="px-3 py-2">{String(o.total_amount ?? "—")}</td>
                    <td className="px-3 py-2">
                      {Number(o.status) === 1 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={confirming}
                          onClick={() => void onConfirm(o.sales_order_id)}
                        >
                          تأیید
                        </Button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid max-w-xl gap-4 rounded-lg border border-border/70 p-4">
        <h2 className="text-sm font-medium">سفارش جدید</h2>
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
          <Label htmlFor="so-customer">شناسه مشتری</Label>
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
          <Label htmlFor="so-wh">انبار (برای تأیید/رزرو)</Label>
          <Input
            id="so-wh"
            className="font-mono text-xs"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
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
            {confirming ? "در حال تأیید…" : "تأیید آخرین"}
          </Button>
        </div>
      </div>
    </div>
  );
}
