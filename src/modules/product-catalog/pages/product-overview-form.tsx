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
import { cn } from "@/shared/lib/utils";

const UOM_PRESETS = [
  { value: "EA", label: "عدد (EA)" },
  { value: "KG", label: "کیلوگرم (KG)" },
  { value: "G", label: "گرم (G)" },
  { value: "M", label: "متر (M)" },
  { value: "M2", label: "متر مربع (M2)" },
  { value: "L", label: "لیتر (L)" },
  { value: "HR", label: "ساعت (HR)" },
  { value: "DAY", label: "روز (DAY)" },
  { value: "MO", label: "ماه (MO)" },
  { value: "SET", label: "ست (SET)" },
  { value: "BOX", label: "جعبه (BOX)" },
] as const;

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

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4 sm:p-5">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description ? (
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function ProductOverviewForm({
  form,
  setForm,
  setDirty,
  canUpdate,
  categories,
  code,
}: Props) {
  const kindMeta = PRODUCT_KIND_OPTIONS.find((o) => o.value === form.kind);
  const uomKnown = UOM_PRESETS.some((u) => u.value === form.baseUom);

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
    setDirty(true);
  };

  const patch = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setDirty(true);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* هویت */}
      <Section
        title="هویت محصول"
        description="نام و کد در فهرست و اسناد دیده می‌شوند. نوع محصول پیش‌فرض پرچم‌ها و واحد را تنظیم می‌کند."
      >
        <div className="space-y-1.5">
          <Label>نوع محصول</Label>
          <Select
            value={form.kind}
            onValueChange={(v) => applyKind(v as ProductKind)}
            disabled={!canUpdate}
          >
            <SelectTrigger className="h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRODUCT_KIND_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  <span className="flex flex-col items-start gap-0.5">
                    <span>{o.label}</span>
                    <span className="text-[11px] text-muted-foreground">{o.hint}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {kindMeta ? (
            <p className="text-xs text-muted-foreground">{kindMeta.hint}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>کد محصول</Label>
            <Input className="font-mono text-sm" value={code} disabled dir="ltr" />
            <p className="text-[11px] text-muted-foreground">پس از ایجاد قابل تغییر نیست.</p>
          </div>
          <div className="space-y-1.5">
            <Label>
              نام <span className="text-destructive">*</span>
            </Label>
            <Input
              value={form.name}
              disabled={!canUpdate}
              placeholder="مثلاً نوتوپیا کیوان"
              onChange={(e) => patch("name", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>توضیح</Label>
          <textarea
            className={cn(
              "flex min-h-[72px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm",
              "shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              "disabled:cursor-not-allowed disabled:opacity-50"
            )}
            value={form.description}
            disabled={!canUpdate}
            placeholder="شرح کوتاه برای فهرست و کارت محصول"
            rows={3}
            onChange={(e) => patch("description", e.target.value)}
          />
        </div>
      </Section>

      {/* طبقه‌بندی */}
      <Section
        title="طبقه‌بندی و وضعیت"
        description="دسته برای گزارش و فیلتر؛ چرخه عمر مشخص می‌کند محصول در فروش فعال است یا نه."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>دسته</Label>
            <Select
              value={form.categoryId || "__none__"}
              disabled={!canUpdate}
              onValueChange={(v) => patch("categoryId", v === "__none__" ? "" : v)}
            >
              <SelectTrigger className="h-10">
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
              onValueChange={(v) => patch("lifecycleStatus", Number(v))}
            >
              <SelectTrigger className="h-10">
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
            <p className="text-[11px] text-muted-foreground">
              پیش‌نویس قابل فروش نیست؛ فعال در سفارش و قیمت‌گذاری دیده می‌شود.
            </p>
          </div>
        </div>
      </Section>

      {/* واحد و تحویل */}
      <Section
        title="واحد پایه و تحویل"
        description="واحد پایه مبنای موجودی و قیمت است. پروفایل تحویل مسیر اجرا بعد از فروش را مشخص می‌کند."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>واحد پایه</Label>
            <Select
              value={uomKnown ? form.baseUom : "__custom__"}
              disabled={!canUpdate}
              onValueChange={(v) => {
                if (v === "__custom__") return;
                patch("baseUom", v);
              }}
            >
              <SelectTrigger className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UOM_PRESETS.map((u) => (
                  <SelectItem key={u.value} value={u.value}>
                    {u.label}
                  </SelectItem>
                ))}
                <SelectItem value="__custom__">سایر (دستی)</SelectItem>
              </SelectContent>
            </Select>
            {!uomKnown || form.baseUom === "" ? (
              <Input
                className="font-mono"
                dir="ltr"
                placeholder="کد واحد مثلاً PCS"
                value={form.baseUom}
                disabled={!canUpdate}
                onChange={(e) => patch("baseUom", e.target.value.toUpperCase())}
              />
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label>پروفایل تحویل</Label>
            <Select
              value={String(form.fulfillment)}
              disabled={!canUpdate}
              onValueChange={(v) => patch("fulfillment", Number(v))}
            >
              <SelectTrigger className="h-10">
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
          <div className="space-y-1.5 sm:col-span-2">
            <Label>دسته مالیاتی</Label>
            <Input
              value={form.taxCategory}
              disabled={!canUpdate}
              placeholder="مثلاً VAT-STD یا معاف — اختیاری"
              dir="ltr"
              className="max-w-md font-mono text-sm"
              onChange={(e) => patch("taxCategory", e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              برای اتصال بعدی به نرخ مالیات در فاکتور؛ فعلاً کد آزاد است.
            </p>
          </div>
        </div>
      </Section>

      {/* قابلیت‌ها */}
      <Section
        title="قابلیت‌های عملیاتی"
        description="این پرچم‌ها مشخص می‌کنند محصول در کدام ماژول‌ها ظاهر شود. با تغییر نوع محصول به‌صورت خودکار تنظیم می‌شوند؛ در صورت نیاز دستی اصلاح کنید."
      >
        <button
          type="button"
          className="text-xs font-medium text-primary hover:underline"
          onClick={() => patch("showAdvanced", !form.showAdvanced)}
        >
          {form.showAdvanced ? "جمع کردن پرچم‌ها" : "ویرایش پرچم‌ها"}
        </button>

        {form.showAdvanced ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/20 p-3">
              <p className="text-xs font-medium text-muted-foreground">تجاری و موجودی</p>
              {(
                [
                  ["isSellable", "قابل فروش"],
                  ["isPurchasable", "قابل خرید"],
                  ["isStockable", "انبارداری (موجودی)"],
                  ["isManufacturable", "قابل تولید"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={!!form[key]}
                    disabled={!canUpdate}
                    onCheckedChange={(c) => patch(key, !!c)}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/20 p-3">
              <p className="text-xs font-medium text-muted-foreground">ماهیت محصول</p>
              {(
                [
                  ["isService", "خدمت"],
                  ["isDigital", "دیجیتال"],
                  ["isLicense", "لایسنس"],
                  ["isSubscription", "اشتراک"],
                  ["isBundle", "بسته ترکیبی"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={!!form[key]}
                    disabled={!canUpdate}
                    onCheckedChange={(c) => patch(key, !!c)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                form.isSellable && "فروش",
                form.isPurchasable && "خرید",
                form.isStockable && "انبار",
                form.isManufacturable && "تولید",
                form.isService && "خدمت",
                form.isDigital && "دیجیتال",
                form.isLicense && "لایسنس",
                form.isSubscription && "اشتراک",
                form.isBundle && "بسته",
              ] as const
            )
              .filter(Boolean)
              .map((t) => (
                <span
                  key={String(t)}
                  className="rounded-full border border-border/60 bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground"
                >
                  {t}
                </span>
              ))}
            {!
              form.isSellable &&
              !form.isPurchasable &&
              !form.isStockable &&
              !form.isManufacturable &&
              !form.isService &&
              !form.isDigital &&
              !form.isLicense &&
              !form.isSubscription &&
              !form.isBundle ? (
              <span className="text-xs text-muted-foreground">پرچمی تنظیم نشده</span>
            ) : null}
          </div>
        )}
      </Section>
    </div>
  );
}
