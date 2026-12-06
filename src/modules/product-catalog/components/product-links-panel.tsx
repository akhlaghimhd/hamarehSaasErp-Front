"use client";

/**
 * Read-only links panel for settled backend contracts (MFG / pricing summary / approval).
 * Additive UI — does not replace pricing write panel or overview form.
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto } from "../types";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { toFaDigits } from "@/shared/lib/utils";

const PERM_VIEW = "product-catalog.template.view";
const PERM_UPDATE = "product-catalog.template.update";

type Props = {
  template: ProductTemplateDto;
  onTemplatePatched?: (row: ProductTemplateDto) => void;
};

export function ProductLinksPanel({ template, onTemplatePatched }: Props) {
  const canView = usePermission(PERM_VIEW);
  const canUpdate = usePermission(PERM_UPDATE);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mfg, setMfg] = useState<{
    bom_count: number;
    active_bom_count: number;
    production_order_count: number;
    manufacturing_module_present: boolean;
  } | null>(null);
  const [price, setPrice] = useState<{
    line_count: number;
    variant_count: number;
    price_list_count: number;
    pricing_module_present: boolean;
  } | null>(null);

  const load = useCallback(async () => {
    if (!template.product_template_id || !canView) return;
    setLoading(true);
    try {
      const [m, p] = await Promise.all([
        productCatalogService.getManufacturingSummary(template.product_template_id),
        productCatalogService.getPricingSummary(template.product_template_id),
      ]);
      setMfg(m);
      setPrice(p);
    } catch {
      setMfg(null);
      setPrice(null);
      toast.error("بارگذاری خلاصه تولید/قیمت ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id, canView]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runApproval(
    action: "request" | "approve" | "reject"
  ): Promise<void> {
    if (!template.product_template_id || !canUpdate) return;
    setBusy(true);
    try {
      const row =
        action === "request"
          ? await productCatalogService.requestApproval(template.product_template_id)
          : action === "approve"
            ? await productCatalogService.approveTemplate(template.product_template_id)
            : await productCatalogService.rejectTemplate(template.product_template_id);
      onTemplatePatched?.(row);
      toast.success(
        action === "request"
          ? "درخواست تأیید ثبت شد."
          : action === "approve"
            ? "قالب تأیید شد."
            : "قالب رد شد."
      );
    } catch {
      toast.error("عملیات تأیید ناموفق بود.");
    } finally {
      setBusy(false);
    }
  }

  if (!canView) {
    return (
      <p className="text-sm text-muted-foreground">مجوز مشاهده این بخش را ندارید.</p>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-5">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">لینک‌های تولید و قیمت</h3>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={busy}>
          <RefreshCw className="size-3.5" />
          تازه‌سازی
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-card p-4 text-sm">
          <div className="mb-2 font-medium">تولید (Manufacturing)</div>
          {!mfg?.manufacturing_module_present ? (
            <p className="text-muted-foreground">ماژول تولید در این محیط فعال نیست یا جدولی ندارد.</p>
          ) : (
            <ul className="space-y-1 text-muted-foreground">
              <li>نسخه BOM: {toFaDigits(String(mfg.bom_count))}</li>
              <li>BOM فعال: {toFaDigits(String(mfg.active_bom_count))}</li>
              <li>سفارش تولید: {toFaDigits(String(mfg.production_order_count))}</li>
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-4 text-sm">
          <div className="mb-2 font-medium">قیمت (خلاصه فقط‌خواندنی)</div>
          {!price?.pricing_module_present ? (
            <p className="text-muted-foreground">ماژول قیمت در این محیط جدول ندارد.</p>
          ) : (
            <ul className="space-y-1 text-muted-foreground">
              <li>سطر قیمت: {toFaDigits(String(price.line_count))}</li>
              <li>واحد فروش دارای قیمت: {toFaDigits(String(price.variant_count))}</li>
              <li>لیست قیمت: {toFaDigits(String(price.price_list_count))}</li>
            </ul>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            ویرایش قیمت همچنان در تب «قیمت» انجام می‌شود.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border/70 bg-card p-4 text-sm">
        <div className="mb-2 font-medium">تأیید قالب</div>
        <p className="mb-3 text-muted-foreground">
          وضعیت فعلی:{" "}
          {toFaDigits(String((template as { approval_status?: number }).approval_status ?? 1))}{" "}
          (۱ پیش‌نویس · ۲ در انتظار · ۳ تأیید · ۴ رد)
        </p>
        {canUpdate ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runApproval("request")}
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
              درخواست تأیید
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runApproval("approve")}
            >
              تأیید
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runApproval("reject")}
            >
              رد
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
