"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  defaultsForKind,
  PRODUCT_KIND_OPTIONS,
  type ProductKind,
} from "../lib/product-kind";
import { inferKind } from "../lib/product-kind";
import { productCatalogService } from "../services/product-catalog-service";
import {
  FULFILLMENT_OPTIONS,
  LIFECYCLE_OPTIONS,
  type ProductCategoryDto,
  type ProductTemplateDto,
} from "../types";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Button } from "@/shared/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";
import { cn } from "@/shared/lib/utils";

const UOM_PRESETS = [
  { value: "EA", label: "ط¹ط¯ط¯ (EA)" },
  { value: "KG", label: "ع©غŒظ„ظˆع¯ط±ظ… (KG)" },
  { value: "G", label: "ع¯ط±ظ… (G)" },
  { value: "M", label: "ظ…طھط± (M)" },
  { value: "M2", label: "ظ…طھط± ظ…ط±ط¨ط¹ (M2)" },
  { value: "L", label: "ظ„غŒطھط± (L)" },
  { value: "HR", label: "ط³ط§ط¹طھ (HR)" },
  { value: "DAY", label: "ط±ظˆط² (DAY)" },
  { value: "MO", label: "ظ…ط§ظ‡ (MO)" },
  { value: "SET", label: "ط³طھ (SET)" },
  { value: "BOX", label: "ط¬ط¹ط¨ظ‡ (BOX)" },
] as const;

const FLAG_COMMERCIAL = [
  ["isSellable", "ظ‚ط§ط¨ظ„ ظپط±ظˆط´", "ط¯ط± ط³ظپط§ط±ط´ ظپط±ظˆط´طŒ ظ‚غŒظ…طھâ€Œع¯ط°ط§ط±غŒ ظˆ ظپط§ع©طھظˆط± ظپط±ظˆط´ ظ‚ط§ط¨ظ„ ط§ظ†طھط®ط§ط¨ ط§ط³طھ."],
  ["isPurchasable", "ظ‚ط§ط¨ظ„ ط®ط±غŒط¯", "ط¯ط± ط³ظپط§ط±ط´ ط®ط±غŒط¯ ظˆ ط±ط³غŒط¯ ط®ط±غŒط¯ ظ‚ط§ط¨ظ„ ط§ظ†طھط®ط§ط¨ ط§ط³طھ."],
  ["isStockable", "ط§ظ†ط¨ط§ط±ط¯ط§ط±غŒ", "ظ…ظˆط¬ظˆط¯غŒ ط§ظ†ط¨ط§ط± ط¨ط±ط§غŒ ط§غŒظ† ظ…ط­طµظˆظ„ ظ†ع¯ظ‡ ط¯ط§ط´طھظ‡ ظ…غŒâ€Œط´ظˆط¯ (ظˆط±ظˆط¯/ط®ط±ظˆط¬/ط±ط²ط±ظˆ)."],
  ["isManufacturable", "ظ‚ط§ط¨ظ„ طھظˆظ„غŒط¯", "ظ…غŒâ€Œطھظˆط§ظ†ط¯ ظ…ط­طµظˆظ„ ظ†ظ‡ط§غŒغŒ غŒط§ ظ†غŒظ…ظ‡â€Œط³ط§ط®طھظ‡ ط¯ط± BOM ظˆ ط¯ط³طھظˆط± طھظˆظ„غŒط¯ ط¨ط§ط´ط¯."],
] as const;

const FLAG_NATURE = [
  ["isService", "ط®ط¯ظ…طھ", "ط¨ط¯ظˆظ† ظ…ظˆط¬ظˆط¯غŒ ظپغŒط²غŒع©غŒط› ظ…ط¹ظ…ظˆظ„ط§ظ‹ ط³ط§ط¹طھ غŒط§ ظ¾ط±ظˆعکظ‡."],
  ["isDigital", "ط¯غŒط¬غŒطھط§ظ„", "ظپط§غŒظ„طŒ ظ†ط±ظ…â€Œط§ظپط²ط§ط± غŒط§ ظ…ط­طھظˆط§غŒ ظ‚ط§ط¨ظ„ ط¯ط§ظ†ظ„ظˆط¯."],
  ["isLicense", "ظ„ط§غŒط³ظ†ط³", "طµط¯ظˆط± غŒط§ طھظ…ط¯غŒط¯ ظ…ط¬ظˆط² ظ†ط±ظ…â€Œط§ظپط²ط§ط±."],
  ["isSubscription", "ط§ط´طھط±ط§ع©", "طµظˆط±طھâ€Œط­ط³ط§ط¨ ط¯ظˆط±ظ‡â€Œط§غŒ (ظ…ط§ظ‡ط§ظ†ظ‡/ط³ط§ظ„ط§ظ†ظ‡)."],
  ["isBundle", "ط¨ط³طھظ‡ طھط±ع©غŒط¨غŒ", "ع†ظ†ط¯ ط¬ط²ط، ظپغŒط²غŒع©غŒ/ط®ط¯ظ…طھ/ط¯غŒط¬غŒطھط§ظ„ ط¯ط± غŒع© ظ…ط­طµظˆظ„."],
] as const;

const TIPS = {
  kind: "ط§ظ„ع¯ظˆغŒ ع©ط³ط¨â€Œظˆع©ط§ط± ظ…ط­طµظˆظ„. ط¨ط§ طھط؛غŒغŒط± ط¢ظ†طŒ ظˆط§ط­ط¯طŒ طھط­ظˆغŒظ„ ظˆ ظ¾ط±ع†ظ…â€Œظ‡ط§ ظ¾غŒط´â€Œظپط±ط¶ ظ…غŒâ€Œط´ظˆظ†ط¯ط› ط¨ط¹ط¯ط§ظ‹ ظ‚ط§ط¨ظ„ ط§طµظ„ط§ط­ ط¯ط³طھغŒ ظ‡ط³طھظ†ط¯.",
  code: "ط´ظ†ط§ط³ظ‡ غŒع©طھط§غŒ ظ‚ط§ظ„ط¨ ظ…ط­طµظˆظ„. ظ¾ط³ ط§ط² ط§غŒط¬ط§ط¯ ظ‚ط§ط¨ظ„ طھط؛غŒغŒط± ظ†غŒط³طھ ظˆ ط¯ط± API ظˆ ط§ط³ظ†ط§ط¯ ط§ط³طھظپط§ط¯ظ‡ ظ…غŒâ€Œط´ظˆط¯.",
  name: "ط¹ظ†ظˆط§ظ† ظ†ظ…ط§غŒط´غŒ ط¯ط± ظپظ‡ط±ط³طھطŒ ط³ظپط§ط±ط´طŒ ظپط§ع©طھظˆط± ظˆ ط¬ط³طھط¬ظˆ. ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ.",
  description: "ط´ط±ط­ ع©ظˆطھط§ظ‡ ط¨ط±ط§غŒ ع©ط§ط±طھ ظ…ط­طµظˆظ„ ظˆ ظپظ‡ط±ط³طھط› ط¬ط²ط¦غŒط§طھ ظپظ†غŒ ط±ط§ ط¯ط± ظˆغŒعکع¯غŒâ€Œظ‡ط§ ظˆ ظˆط§ط­ط¯ ظپط±ظˆط´ ط¨ع¯ط°ط§ط±غŒط¯.",
  category: "ع¯ط±ظˆظ‡â€Œط¨ظ†ط¯غŒ ط¨ط±ط§غŒ ظپغŒظ„طھط± ظˆ ع¯ط²ط§ط±ط´. ط§ع¯ط± ظ„غŒط³طھ ط®ط§ظ„غŒ ط§ط³طھ ط§ط² ظ‡ظ…غŒظ†â€Œط¬ط§ ط¯ط³طھظ‡ ط¨ط³ط§ط²غŒط¯.",
  lifecycle:
    "ظ¾غŒط´â€Œظ†ظˆغŒط³: ظ‡ظ†ظˆط² ط¨ط±ط§غŒ ظپط±ظˆط´ ط¢ظ…ط§ط¯ظ‡ ظ†غŒط³طھ. ظپط¹ط§ظ„: ط¯ط± ط³ظپط§ط±ط´ ظˆ ظ‚غŒظ…طھ ط¯غŒط¯ظ‡ ظ…غŒâ€Œط´ظˆط¯. ط¯ط± ط­ط§ظ„ ط®ط±ظˆط¬ / ظ…ظ†ط³ظˆط®: ظپط±ظˆط´ ظ…ط­ط¯ظˆط¯ غŒط§ ظ…طھظˆظ‚ظپ.",
  baseUom:
    "ظˆط§ط­ط¯ ط´ظ…ط§ط±ط´ ظ…ظˆط¬ظˆط¯غŒ ظˆ ظ‚غŒظ…طھ ظ¾ط§غŒظ‡. ط§ط² ظ„غŒط³طھ ط§ظ†طھط®ط§ط¨ ع©ظ†غŒط¯ غŒط§ آ«ط³ط§غŒط±آ» ظˆ ظ‡ط± ط¹ظ†ظˆط§ظ†/ع©ط¯ ط¯ظ„ط®ظˆط§ظ‡ (ظ…ط«ظ„ط§ظ‹ ط¬ظ„ط¯طŒ PCS). ط®ط§ظ„غŒ ظ†ع¯ط°ط§ط±غŒط¯.",
  fulfillment:
    "ظ…ط³غŒط± ط§ط¬ط±ط§غŒ ط¨ط¹ط¯ ط§ط² ظپط±ظˆط´: ظپغŒط²غŒع©غŒ/ط§ط±ط³ط§ظ„ ط¨ظ‡ ط§ظ†ط¨ط§ط± ظˆ ط§ط±ط³ط§ظ„ط› ط®ط¯ظ…طھ ط¨ظ‡ ظˆط¸غŒظپظ‡ غŒط§ ظ¾ط±ظˆعکظ‡ط› ط¯غŒط¬غŒطھط§ظ„/ظ„ط§غŒط³ظ†ط³ ط¨ظ‡ طµط¯ظˆط± ظپط§غŒظ„ غŒط§ ظ…ط¬ظˆط²ط› ط§ط´طھط±ط§ع© ط¨ظ‡ طµظˆط±طھâ€Œط­ط³ط§ط¨ ط¯ظˆط±ظ‡â€Œط§غŒط› ط¨ط³طھظ‡ ط¨ظ‡ ط´ع©ط³طھظ† ط¨ظ‡ ط§ط¬ط²ط§.",
  taxCategory:
    "ع©ط¯ ع¯ط±ظˆظ‡ ظ…ط§ظ„غŒط§طھغŒ ط¨ط±ط§غŒ ط§طھطµط§ظ„ ط¨ط¹ط¯غŒ ط¨ظ‡ ظ†ط±ط® ظ…ط§ظ„غŒط§طھ ط±ظˆغŒ ظپط§ع©طھظˆط± (ظ…ط«ظ„ط§ظ‹ VAT-STD غŒط§ ظ…ط¹ط§ظپ). ظپط¹ظ„ط§ظ‹ ع©ط¯ ط¢ط²ط§ط¯ ط§ط³طھ ظˆ ظ…ط­ط§ط³ط¨ظ‡ ط®ظˆط¯ع©ط§ط± ظ…ط§ظ„غŒط§طھ ظ‡ظ†ظˆط² ظˆطµظ„ ظ†غŒط³طھ.",
  flags:
    "ظ…ط´ط®طµ ظ…غŒâ€Œع©ظ†ط¯ ظ…ط­طµظˆظ„ ط¯ط± ع©ط¯ط§ظ… ظ…ط§عکظˆظ„â€Œظ‡ط§ ط¸ط§ظ‡ط± ط´ظˆط¯. ط¨ط§ آ«ظ†ظˆط¹ ظ…ط­طµظˆظ„آ» ظ¾ط± ظ…غŒâ€Œط´ظˆط¯ط› ط¯ط± طµظˆط±طھ ظ†غŒط§ط² طھغŒع© ط±ط§ ط¯ط³طھغŒ ط¹ظˆط¶ ع©ظ†غŒط¯.",
} as const;

export type FormState = {
  kind: ProductKind;
  name: string;
  description: string;
  categoryId: string;
  baseUom: string;
  taxCategory: string;
  lifecycleStatus: number;
  fulfillment: number;
  isStockable: boolean;
  isSellable: boolean;
  isPurchasable: boolean;
  isManufacturable: boolean;
  isService: boolean;
  isDigital: boolean;
  isLicense: boolean;
  isSubscription: boolean;
  isBundle: boolean;
  showAdvanced: boolean;
};

export function formFromRow(row: ProductTemplateDto): FormState {
  const kind = inferKind(row);
  const d = defaultsForKind(kind);
  return {
    kind,
    name: row.name ?? "",
    description: row.description ?? "",
    categoryId: row.product_category_id ?? "",
    baseUom: row.base_uom_code ?? d.baseUom,
    taxCategory: row.tax_category_code ?? "",
    lifecycleStatus: row.lifecycle_status ?? 1,
    fulfillment: row.default_fulfillment_profile ?? d.fulfillment,
    isStockable: row.is_stockable ?? d.isStockable,
    isSellable: row.is_sellable ?? row.is_sellable ?? d.isSellable,
    isPurchasable: row.is_purchasable ?? d.isPurchasable,
    isManufacturable: row.is_manufacturable ?? d.isManufacturable,
    isService: row.is_service ?? d.isService,
    isDigital: row.is_digital ?? d.isDigital,
    isLicense: row.is_license ?? d.isLicense,
    isSubscription: row.is_subscription ?? d.isSubscription,
    isBundle: row.is_bundle ?? d.isBundle,
    showAdvanced: true,
  };
}

type Props = {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState | null>>;
  setDirty: (v: boolean) => void;
  canUpdate: boolean;
  categories: ProductCategoryDto[];
  onCategoriesChange?: (rows: ProductCategoryDto[]) => void;
  code: string;
};

function FieldLabel({
  children,
  tip,
  required,
}: {
  children: React.ReactNode;
  tip: string;
  required?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Label className="inline-flex cursor-help items-center gap-1 border-b border-dotted border-muted-foreground/40">
          {children}
          {required ? <span className="text-destructive">*</span> : null}
        </Label>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-right leading-relaxed">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}

export function ProductOverviewForm({
  form,
  setForm,
  setDirty,
  canUpdate,
  categories,
  onCategoriesChange,
  code,
}: Props) {
  const kindMeta = PRODUCT_KIND_OPTIONS.find((o) => o.value === form.kind);
  const uomIsPreset = UOM_PRESETS.some((u) => u.value === form.baseUom);
  const [uomModeCustom, setUomModeCustom] = useState(!uomIsPreset);
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const applyKind = (kind: ProductKind) => {
    const d = defaultsForKind(kind);
    setForm((f) =>
      f
        ? {
            ...f,
            kind,
            isStockable: d.isStockable,
            isSellable: d.isSellable,
            isPurchasable: d.isPurchasable,
            isManufacturable: d.isManufacturable,
            isService: d.isService,
            isDigital: d.isDigital,
            isLicense: d.isLicense,
            isSubscription: d.isSubscription,
            isBundle: d.isBundle,
            fulfillment: d.fulfillment,
            baseUom: d.baseUom,
          }
        : f
    );
    setUomModeCustom(false);
    setDirty(true);
  };

  const patch = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setDirty(true);
  };

  const createCategory = async () => {
    const name = newCatName.trim();
    if (!name) {
      toast.error("ظ†ط§ظ… ط¯ط³طھظ‡ ط±ط§ ظˆط§ط±ط¯ ع©ظ†غŒط¯.");
      return;
    }
    setCreatingCat(true);
    try {
      const codeBase = name
        .replace(/\s+/g, "-")
        .replace(/[^\w\u0600-\u06FF-]/g, "")
        .slice(0, 24);
      const catCode = (codeBase || "CAT") + "-" + Date.now().toString(36).slice(-4);
      const created = await productCatalogService.createCategory({
        code: catCode.toUpperCase(),
        name,
      });
      const next = [created, ...categories];
      onCategoriesChange?.(next);
      patch("categoryId", created.product_category_id);
      setNewCatName("");
      toast.success("ط¯ط³طھظ‡ ط§غŒط¬ط§ط¯ ظˆ ط§ظ†طھط®ط§ط¨ ط´ط¯.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ط§غŒط¬ط§ط¯ ط¯ط³طھظ‡ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯.");
    } finally {
      setCreatingCat(false);
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="w-full space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4">
            <h3 className="text-sm font-semibold">ظ‡ظˆغŒطھ ظ…ط­طµظˆظ„</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel tip={TIPS.kind}>ظ†ظˆط¹ ظ…ط­طµظˆظ„</FieldLabel>
                <Select value={form.kind} onValueChange={(v) => applyKind(v as ProductKind)} disabled={!canUpdate}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRODUCT_KIND_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {kindMeta ? <p className="text-[11px] text-muted-foreground">{kindMeta.hint}</p> : null}
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.code}>ع©ط¯</FieldLabel>
                <Input className="h-9 font-mono text-sm" value={code} disabled dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.name} required>ظ†ط§ظ…</FieldLabel>
                <Input className="h-9" value={form.name} disabled={!canUpdate} onChange={(e) => patch("name", e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel tip={TIPS.description}>طھظˆط¶غŒط­</FieldLabel>
                <textarea
                  className={cn(
                    "flex min-h-[64px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm",
                    "shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    "disabled:cursor-not-allowed disabled:opacity-50"
                  )}
                  value={form.description}
                  disabled={!canUpdate}
                  rows={2}
                  placeholder="ط´ط±ط­ ع©ظˆطھط§ظ‡"
                  onChange={(e) => patch("description", e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4">
            <h3 className="text-sm font-semibold">ط·ط¨ظ‚ظ‡â€Œط¨ظ†ط¯غŒطŒ ظˆط§ط­ط¯ ظˆ طھط­ظˆغŒظ„</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel tip={TIPS.category}>ط¯ط³طھظ‡</FieldLabel>
                <Select
                  value={form.categoryId || "__none__"}
                  disabled={!canUpdate}
                  onValueChange={(v) => patch("categoryId", v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="ط¨ط¯ظˆظ† ط¯ط³طھظ‡" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">ط¨ط¯ظˆظ† ط¯ط³طھظ‡</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.product_category_id} value={c.product_category_id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {categories.length === 0 ? (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">ظ‡ظ†ظˆط² ط¯ط³طھظ‡â€Œط§غŒ ظ†غŒط³طھ â€” ط§ط² ع©ط§ط¯ط± ط²غŒط± ط¨ط³ط§ط²غŒط¯.</p>
                ) : null}
                {canUpdate ? (
                  <div className="flex gap-2 pt-1">
                    <Input
                      className="h-8 text-sm"
                      placeholder="ظ†ط§ظ… ط¯ط³طھظ‡ ط¬ط¯غŒط¯"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void createCategory();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0 gap-1"
                      disabled={creatingCat || !newCatName.trim()}
                      onClick={() => void createCategory()}
                    >
                      {creatingCat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                      ط¯ط³طھظ‡
                    </Button>
                  </div>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.lifecycle}>ع†ط±ط®ظ‡ ط¹ظ…ط±</FieldLabel>
                <Select
                  value={String(form.lifecycleStatus)}
                  disabled={!canUpdate}
                  onValueChange={(v) => patch("lifecycleStatus", Number(v))}
                >
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LIFECYCLE_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.baseUom}>ظˆط§ط­ط¯ ظ¾ط§غŒظ‡</FieldLabel>
                <Select
                  value={uomModeCustom || !uomIsPreset ? "__custom__" : form.baseUom}
                  disabled={!canUpdate}
                  onValueChange={(v) => {
                    if (v === "__custom__") {
                      setUomModeCustom(true);
                      if (uomIsPreset) patch("baseUom", "");
                      return;
                    }
                    setUomModeCustom(false);
                    patch("baseUom", v);
                  }}
                >
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {UOM_PRESETS.map((u) => (
                      <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                    ))}
                    <SelectItem value="__custom__">ط³ط§غŒط± (ط¯ظ„ط®ظˆط§ظ‡)</SelectItem>
                  </SelectContent>
                </Select>
                {uomModeCustom || !uomIsPreset ? (
                  <Input
                    className="h-8 w-full max-w-[12rem]"
                    placeholder="ظ…ط«ظ„ط§ظ‹ ط¬ظ„ط¯طŒ PCS"
                    value={form.baseUom}
                    disabled={!canUpdate}
                    maxLength={32}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\s+/g, " ").trimStart().slice(0, 32);
                      patch("baseUom", v);
                      setUomModeCustom(true);
                    }}
                  />
                ) : null}
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.fulfillment}>ظ¾ط±ظˆظپط§غŒظ„ طھط­ظˆغŒظ„</FieldLabel>
                <Select
                  value={String(form.fulfillment)}
                  disabled={!canUpdate}
                  onValueChange={(v) => patch("fulfillment", Number(v))}
                >
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FULFILLMENT_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.taxCategory}>ط¯ط³طھظ‡ ظ…ط§ظ„غŒط§طھغŒ</FieldLabel>
                <Input
                  className="h-9 font-mono text-sm"
                  dir="ltr"
                  value={form.taxCategory}
                  disabled={!canUpdate}
                  placeholder="VAT-STD غŒط§ ظ…ط¹ط§ظپ"
                  onChange={(e) => patch("taxCategory", e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4 lg:col-span-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <h3 className="inline-block cursor-help border-b border-dotted border-muted-foreground/40 text-sm font-semibold">
                  ظ‚ط§ط¨ظ„غŒطھâ€Œظ‡ط§غŒ ط¹ظ…ظ„غŒط§طھغŒ
                </h3>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-sm text-right leading-relaxed">{TIPS.flags}</TooltipContent>
            </Tooltip>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-border/40 bg-muted/15 p-3">
                {FLAG_COMMERCIAL.map(([key, label, tip]) => (
                  <Tooltip key={key}>
                    <TooltipTrigger asChild>
                      <label className="flex cursor-help items-center gap-2 text-sm">
                        <Checkbox checked={!!form[key]} disabled={!canUpdate} onCheckedChange={(c) => patch(key, !!c)} />
                        <span className="border-b border-dotted border-muted-foreground/40">{label}</span>
                      </label>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-right">{tip}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-border/40 bg-muted/15 p-3 sm:grid-cols-3">
                {FLAG_NATURE.map(([key, label, tip]) => (
                  <Tooltip key={key}>
                    <TooltipTrigger asChild>
                      <label className="flex cursor-help items-center gap-2 text-sm">
                        <Checkbox checked={!!form[key]} disabled={!canUpdate} onCheckedChange={(c) => patch(key, !!c)} />
                        <span className="border-b border-dotted border-muted-foreground/40">{label}</span>
                      </label>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-right">{tip}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </TooltipProvider>
  );
}
