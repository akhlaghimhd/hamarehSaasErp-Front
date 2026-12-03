"use client";

import { useState } from "react";
import { mfgService } from "../services/mfg-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PageHeader } from "@/shared/components/layout/page-header";

export function ManufacturingHubPage() {
  const [companyId, setCompanyId] = useState("");
  const [fgVariant, setFgVariant] = useState("");
  const [compVariant, setCompVariant] = useState("");
  const [compQty, setCompQty] = useState("1");
  const [bomId, setBomId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [poId, setPoId] = useState("");
  const [qtyPlanned, setQtyPlanned] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const onBom = async () => {
    setError(null);
    try {
      const bom = await mfgService.createBom({
        company_id: companyId.trim(),
        finished_variant_id: fgVariant.trim(),
        version_code: "V1",
        components: [
          {
            component_variant_id: compVariant.trim(),
            quantity: Number(compQty) || 1,
          },
        ],
      });
      const id = bom.bom_id ?? bom.mfg_bom_id ?? "";
      setBomId(id);
      setOk(`BOM: ${id}`);
    } catch {
      setError("ایجاد BOM ناموفق بود.");
    }
  };

  const onPo = async () => {
    setError(null);
    try {
      const po = await mfgService.createProductionOrder({
        company_id: companyId.trim(),
        finished_variant_id: fgVariant.trim(),
        bom_id: bomId.trim() || undefined,
        warehouse_id: warehouseId.trim() || undefined,
        qty_planned: Number(qtyPlanned) || 1,
      });
      const id = po.production_order_id ?? po.mfg_production_order_id ?? "";
      setPoId(id);
      setOk(`PO: ${id}`);
    } catch {
      setError("ایجاد سفارش تولید ناموفق بود.");
    }
  };

  const onRelease = async () => {
    if (!poId) return;
    try {
      await mfgService.release(poId, warehouseId.trim() || undefined);
      setOk("Release + رزرو مواد انجام شد.");
    } catch {
      setError("Release ناموفق (موجودی مواد؟).");
    }
  };

  const onComplete = async () => {
    if (!poId) return;
    try {
      await mfgService.complete(poId, Number(qtyPlanned) || undefined);
      setOk("Complete: مصرف مواد + ورود FG.");
    } catch {
      setError("Complete ناموفق بود.");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="تولید"
        description="BOM → سفارش تولید → Release → Complete (بدون لیست API)"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <div className="grid max-w-xl gap-3 rounded-lg border border-border/70 p-4">
        <Label>company_id</Label>
        <Input className="font-mono text-xs" value={companyId} onChange={(e) => setCompanyId(e.target.value)} />
        <Label>finished_variant_id</Label>
        <Input className="font-mono text-xs" value={fgVariant} onChange={(e) => setFgVariant(e.target.value)} />
        <Label>component_variant_id</Label>
        <Input className="font-mono text-xs" value={compVariant} onChange={(e) => setCompVariant(e.target.value)} />
        <Input type="number" value={compQty} onChange={(e) => setCompQty(e.target.value)} placeholder="qty جزء" />
        <Button size="sm" onClick={() => void onBom()}>
          ایجاد BOM
        </Button>
        <Label>bom_id</Label>
        <Input className="font-mono text-xs" value={bomId} onChange={(e) => setBomId(e.target.value)} />
        <Label>warehouse_id</Label>
        <Input className="font-mono text-xs" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} />
        <Input type="number" value={qtyPlanned} onChange={(e) => setQtyPlanned(e.target.value)} placeholder="qty_planned" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void onPo()}>
            ایجاد PO
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void onRelease()}>
            Release
          </Button>
          <Button size="sm" variant="outline" onClick={() => void onComplete()}>
            Complete
          </Button>
        </div>
        <Label>production_order_id</Label>
        <Input className="font-mono text-xs" value={poId} onChange={(e) => setPoId(e.target.value)} />
      </div>
    </div>
  );
}
