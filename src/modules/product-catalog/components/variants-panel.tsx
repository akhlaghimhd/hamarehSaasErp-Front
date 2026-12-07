"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService, type TemplateMatrixLine } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import {
  defaultsFromTemplate,
  formFromVariant,
  formToPayload,
  suggestBarcode,
  suggestSku,
  VALUATION_OPTIONS,
  type VariantForm,
} from "./variant-form-utils";
import { VariantImageGallery } from "./variant-image-gallery";
import { VariantCompanyOverlayPanel } from "./variant-company-overlay-panel";
import { VariantAttrPicker } from "./variant-attr-picker";
import { VariantTableBlock } from "./variant-table-block";
import { usePermission } from "@/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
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

type Props = { template: ProductTemplateDto; onChanged?: () => void };

export function VariantsPanel({ template, onChanged }: Props) {
  const canCreate = usePermission(PERM_V_CREATE);
  const canUpdate = usePermission(PERM_V_UPDATE);
  const canDelete = usePermission(PERM_V_DELETE);

  const [rows, setRows] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [bucket, setBucket] = useState<"active" | "trash">("active");
  const [form, setForm] = useState<VariantForm>(defaultsFromTemplate(template, []));
  const [editing, setEditing] = useState<ProductVariantDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formMoreOpen, setFormMoreOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [forceTarget, setForceTarget] = useState<ProductVariantDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [matrix, setMatrix] = useState<TemplateMatrixLine[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<"sku_asc" | "sku_desc" | "name_asc" | "name_desc" | "status">("sku_asc");
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, mx] = await Promise.all([
        productCatalogService.listVariants(template.product_template_id, {
          onlyTrashed: bucket === "trash",
        }),
        productCatalogService
          .getTemplateMatrix(template.product_template_id)
          .catch(() => [] as TemplateMatrixLine[]),
      ]);
      setRows(list);
      setMatrix(mx);
      setSelectedIds(new Set());
      setPage(1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "╪ذ╪د╪▒┌»╪░╪د╪▒█î ┘ê╪د╪ص╪»┘ç╪د█î ┘╪▒┘ê╪┤ ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id, bucket]);

  useEffect(() => {
    void load();
  }, [load]);

  const startCreate = () => {
    setEditing(null);
    setForm(defaultsFromTemplate(template, rows));
    setFormMoreOpen(true);
    setFormError(null);
    setShowForm(true);
  };

  const startEdit = (v: ProductVariantDto) => {
    setEditing(v);
    setForm(formFromVariant(v, template));
    setFormMoreOpen(true);
    setFormError(null);
    setShowForm(true);
  };

  const onSave = async () => {
    if (!form.sku.trim()) {
      setFormError("SKU ╪د┘╪▓╪د┘à█î ╪د╪│╪ز.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = formToPayload(form);
      if (editing) {
        await productCatalogService.updateVariant(editing.product_variant_id, payload);
        toast.success("┘ê╪د╪ص╪» ┘╪▒┘ê╪┤ ╪ذ┘çظî╪▒┘ê╪▓ ╪┤╪».");
      } else {
        await productCatalogService.createVariant(template.product_template_id, payload);
        toast.success("┘ê╪د╪ص╪» ┘╪▒┘ê╪┤ ╪د█î╪ش╪د╪» ╪┤╪».");
      }
      setShowForm(false);
      setEditing(null);
      await load();
      onChanged?.();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "╪░╪«█î╪▒┘ç ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (v: ProductVariantDto) => {
    if (!canUpdate || bucket === "trash") return;
    const next = v.is_active === false;
    setBusy(true);
    try {
      await productCatalogService.updateVariant(v.product_variant_id, { is_active: next });
      toast.success(next ? "┘╪╣╪د┘ ╪┤╪»." : "╪║█î╪▒┘╪╣╪د┘ ╪┤╪».");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "╪ز╪║█î█î╪▒ ┘ê╪╢╪╣█î╪ز ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await productCatalogService.deleteVariant(deleteTarget.product_variant_id);
      toast.success("╪ذ┘ç ╪│╪╖┘ ╪ص╪░┘ ┘à┘╪ز┘é┘ ╪┤╪».");
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "╪ص╪░┘ ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setBusy(false);
    }
  };

  const onRestore = async (v: ProductVariantDto) => {
    setBusy(true);
    try {
      await productCatalogService.restoreVariant(v.product_variant_id);
      toast.success("╪ذ╪د╪▓█î╪د╪ذ█î ╪┤╪».");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "╪ذ╪د╪▓█î╪د╪ذ█î ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setBusy(false);
    }
  };

  const onForceDelete = async () => {
    if (!forceTarget) return;
    setBusy(true);
    try {
      await productCatalogService.forceDeleteVariant(forceTarget.product_variant_id);
      toast.success("╪ذ╪▒╪د█î ┘ç┘à█î╪┤┘ç ╪ص╪░┘ ╪┤╪».");
      setForceTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "╪ص╪░┘ ╪»╪د╪خ┘à ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setBusy(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleSelectPage = () => {
    const sorted = [...rows];
    const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);
    const all = pageRows.length > 0 && pageRows.every((r) => selectedIds.has(r.product_variant_id));
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (all) pageRows.forEach((r) => n.delete(r.product_variant_id));
      else pageRows.forEach((r) => n.add(r.product_variant_id));
      return n;
    });
  };

  const bulkSetActive = async (active: boolean) => {
    if (!selectedIds.size) return;
    setBusy(true);
    for (const id of selectedIds) {
      try { await productCatalogService.updateVariant(id, { is_active: active }); } catch { /* */ }
    }
    setBusy(false);
    await load();
  };

  const bulkDelete = async () => {
    if (!selectedIds.size) return;
    setBusy(true);
    for (const id of selectedIds) {
      try {
        if (bucket === "trash") await productCatalogService.forceDeleteVariant(id);
        else await productCatalogService.deleteVariant(id);
      } catch { /* */ }
    }
    setBusy(false);
    await load();
  };

  const generateFromMatrix = async () => {
    setGenerating(true);
    try {
      const res = await productCatalogService.generateVariants(template.product_template_id);
      toast.success(
        `${toFaDigits(String(res.created))} ┘ê╪د╪ص╪» ╪│╪د╪«╪ز┘ç ╪┤╪»` +
          (res.skipped ? ` (${toFaDigits(String(res.skipped))} ╪د╪▓ ┘é╪ذ┘ ╪ذ┘ê╪»)` : "")
      );
      setBucket("active");
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "╪ز┘ê┘█î╪» ╪د╪▓ ┘ê█î┌ء┌»█îظî┘ç╪د ┘╪د┘à┘ê┘┘é ╪ذ┘ê╪».");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">┘ê╪د╪ص╪»┘ç╪د█î ┘╪▒┘ê╪┤ (SKU)</p>
          <p className="text-xs text-muted-foreground">
            {loading ? "╪ذ╪د╪▒┌»╪░╪د╪▒█îظخ" : `${toFaDigits(String(rows.length))} ┘à┘ê╪▒╪»`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border/70 bg-muted/20 p-0.5">
            <Button type="button" size="sm" variant={bucket === "active" ? "secondary" : "ghost"} className="h-8 px-3 text-xs" onClick={() => setBucket("active")}>
              ┘╪╣╪د┘
            </Button>
            <Button type="button" size="sm" variant={bucket === "trash" ? "secondary" : "ghost"} className="h-8 gap-1 px-3 text-xs" onClick={() => setBucket("trash")}>
              <Trash2 className="h-3 w-3" />
              ╪│╪╖┘ ╪ص╪░┘
            </Button>
          </div>
          {bucket === "active" && canCreate ? (
            <>
              <Button size="sm" variant="secondary" className="gap-1" disabled={generating} onClick={() => void generateFromMatrix()}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                ╪ز┘ê┘█î╪» ╪د╪▓ ┘ê█î┌ء┌»█îظî┘ç╪د
              </Button>
              <Button size="sm" className="gap-1" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                ╪س╪ذ╪ز ╪»╪│╪ز█î
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {showForm && bucket === "active" ? (
        <div className="space-y-4 rounded-xl border border-primary/25 bg-card p-4 shadow-sm">
          <div className="border-b border-border/50 pb-3">
            <h4 className="text-sm font-semibold">{editing ? "┘ê█î╪▒╪د█î╪┤ ┘ê╪د╪ص╪» ┘╪▒┘ê╪┤" : "┘ê╪د╪ص╪» ┘╪▒┘ê╪┤ ╪ش╪»█î╪»"}</h4>
            <p className="text-xs text-muted-foreground">
              ┘à╪ص╪╡┘ê┘: {template.name}{template.code ? ` ┬╖ ${template.code}` : ""}
              {!editing ? " ظ¤ ╪ز╪▒┌ر█î╪ذ ┘ê█î┌ء┌»█î╪î SKU ┘ê ╪ذ╪د╪▒┌ر╪» ┘╛█î╪┤┘┘ç╪د╪» ┘à█îظî╪┤┘ê┘╪»." : ""}
            </p>
          </div>

          <VariantAttrPicker
            matrix={matrix}
            form={form}
            setForm={setForm}
            templateCode={template.code || ""}
            templateName={template.name || ""}
            editing={!!editing}
            existing={rows}
          />

          <section className="space-y-3">
            <h5 className="text-xs font-semibold text-muted-foreground">┘ç┘ê█î╪ز ┘ê ╪┤┘╪د╪│╪د█î█î</h5>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>SKU *</Label>
                  {!editing ? (
                    <button type="button" className="text-[11px] text-primary hover:underline" onClick={() => { const sku = suggestSku(template.code || template.name || "SKU", rows); setForm((f) => ({ ...f, sku, barcode: suggestBarcode(sku, rows) })); }}>╪ز┘ê┘█î╪» ┘à╪ش╪»╪»</button>
                  ) : null}
                </div>
                <Input className="font-mono" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>┘╪د┘à ┘┘à╪د█î╪┤█î</Label>
                <Input value={form.nameOverride} onChange={(e) => setForm((f) => ({ ...f, nameOverride: e.target.value }))} placeholder="┘à╪س┘╪د┘ï ┘é╪▒┘à╪▓ ظ¤ █┤█▓" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>╪ذ╪د╪▒┌ر╪»</Label>
                  {!editing ? (
                    <button type="button" className="text-[11px] text-primary hover:underline" onClick={() => setForm((f) => ({ ...f, barcode: suggestBarcode(f.sku || template.code || "SKU", rows) }))}>╪ز┘ê┘█î╪» ┘à╪ش╪»╪»</button>
                  ) : null}
                </div>
                <Input className="font-mono" value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} />
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h5 className="text-xs font-semibold text-muted-foreground">┘ê╪╢╪╣█î╪ز ┘ê ╪▒╪»█î╪د╪ذ█î</h5>
            <div className="flex flex-wrap gap-4 rounded-lg border border-border/60 bg-muted/15 px-3 py-3">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.isActive} onCheckedChange={(c) => setForm((f) => ({ ...f, isActive: !!c }))} />┘╪╣╪د┘</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.requiresBatch} onCheckedChange={(c) => setForm((f) => ({ ...f, requiresBatch: !!c }))} />╪ذ┌</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.requiresSerial} onCheckedChange={(c) => setForm((f) => ({ ...f, requiresSerial: !!c }))} />╪│╪▒█î╪د┘</label>
            </div>
          </section>

          {editing ? (
            <>
              <VariantImageGallery variantId={editing.product_variant_id} canEdit={canUpdate} />
              <VariantCompanyOverlayPanel
                variantId={editing.product_variant_id}
                canEdit={!!canUpdate}
              />
            </>
          ) : (
            <p className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-3 py-2 text-xs text-muted-foreground">
              ┘╛╪│ ╪د╪▓ ╪░╪«█î╪▒┘ç┘¤ ┘ê╪د╪ص╪» ┘╪▒┘ê╪┤╪î ╪»╪▒ ┘ê█î╪▒╪د█î╪┤ ┘à█îظî╪ز┘ê╪د┘█î╪» ┌»╪د┘╪▒█î ╪ز╪╡╪د┘ê█î╪▒ ╪▒╪د ┘à╪»█î╪▒█î╪ز ┌ر┘█î╪».
            </p>
          )}

          <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setFormMoreOpen((o) => !o)}>
            {formMoreOpen ? "╪ذ╪│╪ز┘ ╪ش╪▓╪خ█î╪د╪ز ╪د┘╪ذ╪د╪▒╪î ╪د╪ذ╪╣╪د╪» ┘ê ┘╪▒┘ê╪┤" : "╪ش╪▓╪خ█î╪د╪ز ╪د┘╪ذ╪د╪▒╪î ╪د╪ذ╪╣╪د╪» ╪ذ╪│╪ز┘çظî╪ذ┘╪»█î ┘ê ┘╪▒┘ê╪┤"}
          </button>

          {formMoreOpen ? (
            <div className="space-y-4">
              <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">╪د┘╪ذ╪د╪▒ ┘ê ╪د╪▒╪▓╪┤ظî┌»╪░╪د╪▒█î</h5>
                <label className="flex flex-wrap items-center gap-2 text-sm">
                  <Checkbox checked={form.isStockable} onCheckedChange={(c) => setForm((f) => ({ ...f, isStockable: !!c, valuationMethod: c ? f.valuationMethod || "2" : "" }))} />
                  ┘é╪د╪ذ┘ ┘à┘ê╪ش┘ê╪»█îظî╪┤╪»┘
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>╪▒┘ê╪┤ ╪د╪▒╪▓╪┤ظî┌»╪░╪د╪▒█î</Label>
                    <Select value={form.valuationMethod || "none"} onValueChange={(v) => setForm((f) => ({ ...f, valuationMethod: v === "none" ? "" : v }))} disabled={!form.isStockable}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">ظ¤</SelectItem>
                        {VALUATION_OPTIONS.map((o) => (<SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>┘ê╪د╪ص╪» ┘ê╪▓┘</Label>
                    <Select value={form.weightUom || "KG"} onValueChange={(v) => setForm((f) => ({ ...f, weightUom: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="KG">┌ر█î┘┘ê┌»╪▒┘à</SelectItem>
                        <SelectItem value="G">┌»╪▒┘à</SelectItem>
                        <SelectItem value="LB">┘╛┘ê┘╪»</SelectItem>
                        <SelectItem value="OZ">╪د┘ê┘╪│</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>┘ê╪▓┘ ╪«╪د┘╪╡</Label><Input type="number" min={0} step="any" value={form.weightNet} onChange={(e) => setForm((f) => ({ ...f, weightNet: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>┘ê╪▓┘ ┘╪د╪«╪د┘╪╡</Label><Input type="number" min={0} step="any" value={form.weightGross} onChange={(e) => setForm((f) => ({ ...f, weightGross: e.target.value }))} /></div>
                </div>
              </section>

              <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">╪د╪ذ╪╣╪د╪» ╪ذ╪│╪ز┘çظî╪ذ┘╪»█î</h5>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1.5"><Label>╪╖┘ê┘</Label><Input type="number" min={0} step="any" value={form.lengthVal} onChange={(e) => setForm((f) => ({ ...f, lengthVal: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>╪╣╪▒╪╢</Label><Input type="number" min={0} step="any" value={form.widthVal} onChange={(e) => setForm((f) => ({ ...f, widthVal: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>╪د╪▒╪ز┘╪د╪╣</Label><Input type="number" min={0} step="any" value={form.heightVal} onChange={(e) => setForm((f) => ({ ...f, heightVal: e.target.value }))} /></div>
                  <div className="space-y-1.5">
                    <Label>┘ê╪د╪ص╪»</Label>
                    <Select value={form.dimensionUom || "CM"} onValueChange={(v) => setForm((f) => ({ ...f, dimensionUom: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CM">╪│╪د┘╪ز█îظî┘à╪ز╪▒</SelectItem>
                        <SelectItem value="MM">┘à█î┘█îظî┘à╪ز╪▒</SelectItem>
                        <SelectItem value="M">┘à╪ز╪▒</SelectItem>
                        <SelectItem value="IN">╪د█î┘┌</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>

              <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">┘é┘ê╪د╪╣╪» ┘╪▒┘ê╪┤</h5>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>╪ص╪»╪د┘é┘ ╪│┘╪د╪▒╪┤</Label><Input type="number" min={0} step="any" value={form.minOrderQty} onChange={(e) => setForm((f) => ({ ...f, minOrderQty: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>┘à╪╢╪▒╪ذ ┘╪▒┘ê╪┤</Label><Input type="number" min={0} step="any" value={form.orderMultiple} onChange={(e) => setForm((f) => ({ ...f, orderMultiple: e.target.value }))} placeholder="┘à╪س┘╪د┘ï █▒█▓" /></div>
                </div>
              </section>

              <section className="space-y-2 rounded-lg border border-border/60 bg-muted/15 p-3">
                <h5 className="text-xs font-semibold">█î╪د╪»╪»╪د╪┤╪ز ╪»╪د╪«┘█î</h5>
                <textarea className="min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="╪ز┘ê╪╢█î╪ص ╪ذ╪▒╪د█î ╪د┘╪ذ╪د╪▒ █î╪د ┘╪▒┘ê╪┤ظخ" maxLength={2000} />
              </section>
            </div>
          ) : null}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <div className="flex gap-2 border-t border-border/50 pt-3">
            <Button disabled={saving} onClick={() => void onSave()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "╪░╪«█î╪▒┘ç"}</Button>
            <Button variant="outline" disabled={saving} onClick={() => { setShowForm(false); setEditing(null); }}>╪د┘╪╡╪▒╪د┘</Button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : rows.length === 0 ? (
        <EmptyState title={bucket === "trash" ? "╪│╪╖┘ ╪ص╪░┘ ╪«╪د┘█î ╪د╪│╪ز" : "┘ê╪د╪ص╪» ┘╪▒┘ê╪┤█î ╪س╪ذ╪ز ┘╪┤╪»┘ç"} description={bucket === "active" ? "╪ذ╪د ╪ز┘ê┘█î╪» ╪د╪▓ ┘ê█î┌ء┌»█îظî┘ç╪د █î╪د ╪س╪ذ╪ز ╪»╪│╪ز█î ╪┤╪▒┘ê╪╣ ┌ر┘█î╪»." : undefined} />
      ) : (
        <VariantTableBlock
          rows={rows}
          bucket={bucket}
          canUpdate={canUpdate}
          canDelete={canDelete}
          busy={busy}
          selectedIds={selectedIds}
          sortKey={sortKey}
          pageSize={pageSize}
          page={page}
          onSortKey={setSortKey}
          onPageSize={(n) => { setPageSize(n); setPage(1); }}
          onPage={setPage}
          onToggleSelect={toggleSelect}
          onToggleSelectPage={toggleSelectPage}
          onBulkSetActive={(a) => void bulkSetActive(a)}
          onBulkDelete={() => void bulkDelete()}
          onToggleActive={(v) => void toggleActive(v)}
          onEdit={startEdit}
          onDelete={setDeleteTarget}
          onRestore={(v) => void onRestore(v)}
          onForce={setForceTarget}
        />
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>╪ص╪░┘ ┘ê╪د╪ص╪» ┘╪▒┘ê╪┤╪ا</DialogTitle>
            <DialogDescription>SKU ┬س{deleteTarget?.sku}┬╗ ╪ذ┘ç ╪│╪╖┘ ╪ص╪░┘ ┘à█îظî╪▒┘ê╪».</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setDeleteTarget(null)}>╪د┘╪╡╪▒╪د┘</Button>
            <Button variant="destructive" disabled={busy} onClick={() => void onDelete()}>{busy ? "ظخ" : "╪ص╪░┘"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!forceTarget} onOpenChange={(o) => !o && setForceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>╪ص╪░┘ ╪»╪د╪خ┘à╪ا</DialogTitle>
            <DialogDescription>SKU ┬س{forceTarget?.sku}┬╗ ╪ذ╪▒╪د█î ┘ç┘à█î╪┤┘ç ┘╛╪د┌ر ┘à█îظî╪┤┘ê╪».</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setForceTarget(null)}>╪د┘╪╡╪▒╪د┘</Button>
            <Button variant="destructive" disabled={busy} onClick={() => void onForceDelete()}>{busy ? "ظخ" : "╪ص╪░┘ ╪»╪د╪خ┘à"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
