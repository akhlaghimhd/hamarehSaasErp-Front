"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { EmptyState } from "@/shared/components/feedback/empty-state";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { toFaDigits } from "@/shared/lib/utils";

const PERM_V_CREATE = "product-catalog.variant.create";
const PERM_V_UPDATE = "product-catalog.variant.update";
const PERM_V_DELETE = "product-catalog.variant.delete";

type Props = {
  template: ProductTemplateDto;
  onChanged?: () => void;
};

export function VariantsPanel({ template, onChanged }: Props) {
  const canCreate = usePermission(PERM_V_CREATE);
  const canUpdate = usePermission(PERM_V_UPDATE);
  const canDelete = usePermission(PERM_V_DELETE);

  const [rows, setRows] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [bucket, setBucket] = useState<"active" | "trash">("active");
  const [generating, setGenerating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [forceTarget, setForceTarget] = useState<ProductVariantDto | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(
        await productCatalogService.listVariants(template.product_template_id, {
          onlyTrashed: bucket === "trash",
        })
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری واحدهای فروش ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id, bucket]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleActive = async (v: ProductVariantDto) => {
    if (!canUpdate || bucket === "trash") return;
    const next = v.is_active === false;
    setBusy(true);
    try {
      await productCatalogService.updateVariant(v.product_variant_id, { is_active: next });
      toast.success(next ? "فعال شد." : "غیرفعال شد.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تغییر وضعیت ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await productCatalogService.deleteVariant(deleteTarget.product_variant_id);
      toast.success("به سطل حذف منتقل شد.");
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const onRestore = async (v: ProductVariantDto) => {
    setBusy(true);
    try {
      await productCatalogService.restoreVariant(v.product_variant_id);
      toast.success("بازیابی شد.");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بازیابی ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const onForceDelete = async () => {
    if (!forceTarget) return;
    setBusy(true);
    try {
      await productCatalogService.forceDeleteVariant(forceTarget.product_variant_id);
      toast.success("برای همیشه حذف شد.");
      setForceTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف دائم ناموفق بود.");
    } finally {
      setBusy(false);
    }
  };

  const generateFromMatrix = async () => {
    setGenerating(true);
    try {
      const res = await productCatalogService.generateVariants(template.product_template_id);
      toast.success(
        `${toFaDigits(String(res.created))} واحد ساخته شد` +
          (res.skipped ? ` (${toFaDigits(String(res.skipped))} از قبل بود)` : "")
      );
      setBucket("active");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "تولید از ویژگی‌ها ناموفق بود. ابتدا در تب ویژگی‌ها مقادیر را تنظیم کنید."
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">واحدهای فروش (SKU)</p>
          <p className="text-xs text-muted-foreground">
            {loading ? "بارگذاری…" : `${toFaDigits(String(rows.length))} مورد`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border/70 bg-muted/20 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={bucket === "active" ? "secondary" : "ghost"}
              className="h-8 px-3 text-xs"
              onClick={() => setBucket("active")}
            >
              فعال
            </Button>
            <Button
              type="button"
              size="sm"
              variant={bucket === "trash" ? "secondary" : "ghost"}
              className="h-8 gap-1 px-3 text-xs"
              onClick={() => setBucket("trash")}
            >
              <Trash2 className="h-3 w-3" />
              سطل حذف
            </Button>
          </div>
          {bucket === "active" && canCreate ? (
            <Button
              size="sm"
              variant="secondary"
              className="gap-1"
              disabled={generating}
              onClick={() => void generateFromMatrix()}
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              تولید از ویژگی‌ها
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={bucket === "trash" ? "سطل حذف خالی است" : "واحد فروشی ثبت نشده"}
          description={
            bucket === "trash"
              ? "موارد حذف‌شده اینجا دیده می‌شوند."
              : "از «تولید از ویژگی‌ها» ترکیب بسازید."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-right">SKU</TableHead>
                <TableHead className="text-right">نام / ترکیب</TableHead>
                <TableHead className="text-right">بارکد</TableHead>
                <TableHead className="text-center">وضعیت</TableHead>
                <TableHead className="w-[140px] text-center">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => {
                const active = v.is_active !== false;
                return (
                  <TableRow key={v.product_variant_id}>
                    <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                    <TableCell className="text-sm">{v.name_override || "—"}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {v.barcode || "—"}
                    </TableCell>
                    <TableCell className="text-center">
                      {bucket === "trash" ? (
                        <StatusChip label="حذف‌شده" tone="neutral" />
                      ) : canUpdate ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleActive(v)}
                          className="inline-flex"
                          title={active ? "کلیک برای غیرفعال" : "کلیک برای فعال"}
                        >
                          <StatusChip
                            label={active ? "فعال" : "غیرفعال"}
                            tone={active ? "success" : "neutral"}
                            className="cursor-pointer transition hover:ring-2 hover:ring-primary/30"
                          />
                        </button>
                      ) : (
                        <StatusChip
                          label={active ? "فعال" : "غیرفعال"}
                          tone={active ? "success" : "neutral"}
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-0.5">
                        {bucket === "trash" ? (
                          <>
                            {canUpdate ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-xs"
                                disabled={busy}
                                onClick={() => void onRestore(v)}
                              >
                                بازیابی
                              </Button>
                            ) : null}
                            {canDelete ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-xs text-destructive"
                                disabled={busy}
                                onClick={() => setForceTarget(v)}
                              >
                                حذف دائم
                              </Button>
                            ) : null}
                          </>
                        ) : canDelete ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(v)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف واحد فروش؟</DialogTitle>
            <DialogDescription>
              SKU «{deleteTarget?.sku}» به سطل حذف می‌رود و قابل بازیابی است.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setDeleteTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void onDelete()}>
              {busy ? "…" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!forceTarget} onOpenChange={(o) => !o && setForceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف دائم؟</DialogTitle>
            <DialogDescription>
              SKU «{forceTarget?.sku}» برای همیشه پاک می‌شود و قابل بازیابی نیست.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setForceTarget(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void onForceDelete()}>
              {busy ? "…" : "حذف دائم"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
