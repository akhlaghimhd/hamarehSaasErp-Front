"use client";

import {
  defaultsForKind,
  PRODUCT_KIND_OPTIONS,
  type ProductKind,
} from "../lib/product-kind";
import { inferKind } from "../lib/product-kind";
import {
  FULFILLMENT_OPTIONS,
  LIFECYCLE_OPTIONS,
  type ProductCategoryDto,
  type ProductTemplateDto,
} from "../types";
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
    isSellable: row.is_sellable ?? row.is_saleable ?? d.isSellable,
    isPurchasable: row.is_purchasable ?? d.isPurchasable,
    isManufacturable: row.is_manufacturable ?? d.isManufacturable,
    isService: row.is_service ?? d.isService,
    isDigital: row.is_digital ?? d.isDigital,
    isLicense: row.is_license ?? d.isLicense,
    isSubscription: row.is_subscription ?? d.isSubscription,
    isBundle: row.is_bundle ?? d.isBundle,
    showAdvanced: false,
  };
}

type Props = {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState | null>>;
  setDirty: (v: boolean) => void;
  canUpdate: boolean;
  categories: ProductCategoryDto[];
  code: string;
};

export function ProductOverviewForm({
  form,
  setForm,
  setDirty,
  canUpdate,
  categories,
  code,
}: Props) {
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
            baseUom: f.baseUom || d.baseUom,
          }
        : f
    );
    setDirty(true);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 rounded-xl border border-border/70 bg-card p-5">
      <div className="space-y-1.5">
        <Label>نوع محصول</Label>
        <Select
          value={form.kind}
          onValueChange={(v) => applyKind(v as ProductKind)}
          disabled={!canUpdate}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRODUCT_KIND_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>کد</Label>
          <Input className="font-mono" value={code} disabled />
        </div>
        <div className="space-y-1.5">
          <Label>نام *</Label>
          <Input
            value={form.name}
            disabled={!canUpdate}
            onChange={(e) => {
              setForm((f) => (f ? { ...f, name: e.target.value } : f));
              setDirty(true);
            }}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>توضیح</Label>
        <Input
          value={form.description}
          disabled={!canUpdate}
          onChange={(e) => {
            setForm((f) => (f ? { ...f, description: e.target.value } : f));
            setDirty(true);
          }}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>دسته</Label>
          <Select
            value={form.categoryId || "__none__"}
            disabled={!canUpdate}
            onValueChange={(v) => {
              setForm((f) => (f ? { ...f, categoryId: v === "__none__" ? "" : v } : f));
              setDirty(true);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="بدون دسته" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">بدون دسته</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.product_category_id} value={c.product_category_id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>چرخه عمر</Label>
          <Select
            value={String(form.lifecycleStatus)}
            disabled={!canUpdate}
            onValueChange={(v) => {
              setForm((f) => (f ? { ...f, lifecycleStatus: Number(v) } : f));
              setDirty(true);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIFECYCLE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={String(o.value)}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>واحد پایه</Label>
          <Input
            value={form.baseUom}
            disabled={!canUpdate}
            onChange={(e) => {
              setForm((f) => (f ? { ...f, baseUom: e.target.value } : f));
              setDirty(true);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label>پروفایل تحویل</Label>
          <Select
            value={String(form.fulfillment)}
            disabled={!canUpdate}
            onValueChange={(v) => {
              setForm((f) => (f ? { ...f, fulfillment: Number(v) } : f));
              setDirty(true);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FULFILLMENT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={String(o.value)}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <button
        type="button"
        className="text-xs text-muted-foreground underline"
        onClick={() =>
          setForm((f) => (f ? { ...f, showAdvanced: !f.showAdvanced } : f))
        }
      >
        {form.showAdvanced ? "مخفی کردن جزئیات پیشرفته" : "نمایش جزئیات پیشرفته (پرچم‌ها)"}
      </button>
      {form.showAdvanced ? (
        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ["isStockable", "انبارداری"],
              ["isSellable", "فروش"],
              ["isPurchasable", "خرید"],
              ["isManufacturable", "تولید"],
              ["isService", "خدمت"],
              ["isDigital", "دیجیتال"],
              ["isLicense", "لایسنس"],
              ["isSubscription", "اشتراک"],
              ["isBundle", "بسته"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!!form[key]}
                disabled={!canUpdate}
                onCheckedChange={(c) => {
                  setForm((f) => (f ? { ...f, [key]: !!c } : f));
                  setDirty(true);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
