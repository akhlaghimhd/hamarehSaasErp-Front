"use client";

import { useState } from "react";
import { HelpCircle, Loader2, Plus, Save } from "lucide-react";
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

const FLAG_COMMERCIAL = [
  [
    "isSellable",
    "قابل فروش",
    "در سفارش فروش، قیمت‌گذاری و فاکتور فروش قابل انتخاب است.",
  ],
  [
    "isPurchasable",
    "قابل خرید",
    "در سفارش خرید و رسید خرید قابل انتخاب است.",
  ],
  [
    "isStockable",
    "انبارداری",
    "موجودی انبار برای این محصول نگه داشته می‌شود (ورود/خروج/رزرو).",
  ],
  [
    "isManufacturable",
    "قابل تولید",
    "می‌تواند محصول نهایی یا نیمه‌ساخته در BOM و دستور تولید باشد.",
  ],
] as const;

const FLAG_NATURE = [
  ["isService", "خدمت", "بدون موجودی فیزیکی؛ معمولاً ساعت یا پروژه."],
  ["isDigital", "دیجیتال", "فایل، نرم‌افزار یا محتوای قابل دانلود."],
  ["isLicense", "لایسنس", "صدور یا تمدید مجوز نرم‌افزار."],
  ["isSubscription", "اشتراک", "صورت‌حساب دوره‌ای (ماهانه/سالانه)."],
  ["isBundle", "بسته ترکیبی", "چند جزء فیزیکی/خدمت/دیجیتال در یک محصول."],
] as const;

const TIPS = {
  kind: "الگوی کسب‌وکار محصول. با تغییر آن، واحد، تحویل و پرچم‌ها پیش‌فرض می‌شوند؛ بعداً قابل اصلاح دستی هستند.",
  code: "شناسه یکتای قالب محصول. پس از ایجاد قابل تغییر نیست و در API و اسناد استفاده می‌شود.",
  name: "عنوان نمایشی در فهرست، سفارش، فاکتور و جستجو. الزامی است.",
  description: "شرح کوتاه برای کارت محصول و فهرست؛ جزئیات فنی را در ویژگی‌ها و واحد فروش بگذارید.",
  category: "گروه‌بندی برای فیلتر و گزارش. اگر لیست خالی است از همین‌جا دسته بسازید.",
  lifecycle:
    "پیش‌نویس: هنوز برای فروش آماده نیست. فعال: در سفارش و قیمت دیده می‌شود. در حال خروج / منسوخ: فروش محدود یا متوقف.",
  baseUom:
    "واحد شمارش موجودی و قیمت پایه (مثلاً عدد، کیلو، ساعت). اگر در لیست نیست «سایر» را بزنید و کد دلخواه بنویسید.",
  fulfillment:
    "مسیر اجرای بعد از فروش: فیزیکی/ارسال به انبار و ارسال؛ خدمت به وظیفه یا پروژه؛ دیجیتال/لایسنس به صدور فایل یا مجوز؛ اشتراک به صورت‌حساب دوره‌ای؛ بسته به شکستن به اجزا.",
  taxCategory:
    "کد گروه مالیاتی برای اتصال بعدی به نرخ مالیات روی فاکتور (مثلاً VAT-STD یا معاف). فعلاً کد آزاد است و محاسبه خودکار مالیات هنوز وصل نیست.",
  flags:
    "مشخص می‌کند محصول در کدام ماژول‌ها ظاهر شود. با «نوع محصول» پر می‌شود؛ در صورت نیاز تیک را دستی عوض کنید.",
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
    isSellable: row.is_sellable ?? row.is_saleable ?? d.isSellable,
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
  dirty?: boolean;
  saving?: boolean;
  onSave?: () => void;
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
    <div className="flex items-center gap-1.5">
      <Label className="inline-flex items-center gap-1">
        {children}
        {required ? <span className="text-destructive">*</span> : null}
      </Label>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label="راهنما"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-right leading-relaxed">
          {tip}
        </TooltipContent>
      </Tooltip>
    </div>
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
  dirty = false,
  saving = false,
  onSave,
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
      toast.error("نام دسته را وارد کنید.");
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
      toast.success("دسته ایجاد و انتخاب شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد دسته ناموفق بود.");
    } finally {
      setCreatingCat(false);
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="w-full space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4">
            <h3 className="text-sm font-semibold">هویت محصول</h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel tip={TIPS.kind}>نوع محصول</FieldLabel>
                <Select
                  value={form.kind}
                  onValueChange={(v) => applyKind(v as ProductKind)}
                  disabled={!canUpdate}
                >
                  <SelectTrigger className="h-9">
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
                {kindMeta ? (
                  <p className="text-[11px] text-muted-foreground">{kindMeta.hint}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.code}>کد</FieldLabel>
                <Input className="h-9 font-mono text-sm" value={code} disabled dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.name} required>
                  نام
                </FieldLabel>
                <Input
                  className="h-9"
                  value={form.name}
                  disabled={!canUpdate}
                  onChange={(e) => patch("name", e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel tip={TIPS.description}>توضیح</FieldLabel>
                <textarea
                  className={cn(
                    "flex min-h-[64px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm",
                    "shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    "disabled:cursor-not-allowed disabled:opacity-50"
                  )}
                  value={form.description}
                  disabled={!canUpdate}
                  rows={2}
                  placeholder="شرح کوتاه"
                  onChange={(e) => patch("description", e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4">
            <h3 className="text-sm font-semibold">طبقه‌بندی، واحد و تحویل</h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel tip={TIPS.category}>دسته</FieldLabel>
                <Select
                  value={form.categoryId || "__none__"}
                  disabled={!canUpdate}
                  onValueChange={(v) => patch("categoryId", v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-9">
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
                {categories.length === 0 ? (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    هنوز دسته‌ای نیست — از کادر زیر بسازید.
                  </p>
                ) : null}
                {canUpdate ? (
                  <div className="flex gap-2 pt-1">
                    <Input
                      className="h-8 text-sm"
                      placeholder="نام دسته جدید"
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
                      {creatingCat ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      دسته
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.lifecycle}>چرخه عمر</FieldLabel>
                <Select
                  value={String(form.lifecycleStatus)}
                  disabled={!canUpdate}
                  onValueChange={(v) => patch("lifecycleStatus", Number(v))}
                >
                  <SelectTrigger className="h-9">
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
                <FieldLabel tip={TIPS.baseUom}>واحد پایه</FieldLabel>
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
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UOM_PRESETS.map((u) => (
                      <SelectItem key={u.value} value={u.value}>
                        {u.label}
                      </SelectItem>
                    ))}
                    <SelectItem value="__custom__">سایر (دلخواه)</SelectItem>
                  </SelectContent>
                </Select>
                {uomModeCustom || !uomIsPreset ? (
                  <Input
                    className="h-8 font-mono"
                    dir="ltr"
                    placeholder="کد واحد دلخواه مثلاً PCS یا PAIR"
                    value={form.baseUom}
                    disabled={!canUpdate}
                    onChange={(e) => {
                      const v = e.target.value.trim().toUpperCase().slice(0, 16);
                      patch("baseUom", v);
                      setUomModeCustom(true);
                    }}
                  />
                ) : null}
              </div>

              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.fulfillment}>پروفایل تحویل</FieldLabel>
                <Select
                  value={String(form.fulfillment)}
                  disabled={!canUpdate}
                  onValueChange={(v) => patch("fulfillment", Number(v))}
                >
                  <SelectTrigger className="h-9">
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

              <div className="space-y-1.5">
                <FieldLabel tip={TIPS.taxCategory}>دسته مالیاتی</FieldLabel>
                <Input
                  className="h-9 font-mono text-sm"
                  dir="ltr"
                  value={form.taxCategory}
                  disabled={!canUpdate}
                  placeholder="VAT-STD یا معاف"
                  onChange={(e) => patch("taxCategory", e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">قابلیت‌های عملیاتی</h3>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex text-muted-foreground hover:text-foreground"
                    aria-label="راهنمای قابلیت‌ها"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-sm text-right leading-relaxed">
                  {TIPS.flags}
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-border/40 bg-muted/15 p-3">
                {FLAG_COMMERCIAL.map(([key, label, tip]) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={!!form[key]}
                      disabled={!canUpdate}
                      onCheckedChange={(c) => patch(key, !!c)}
                    />
                    <span className="inline-flex items-center gap-1">
                      {label}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-foreground"
                            onClick={(e) => e.preventDefault()}
                          >
                            <HelpCircle className="h-3 w-3" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-xs text-right">
                          {tip}
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-border/40 bg-muted/15 p-3 sm:grid-cols-3">
                {FLAG_NATURE.map(([key, label, tip]) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={!!form[key]}
                      disabled={!canUpdate}
                      onCheckedChange={(c) => patch(key, !!c)}
                    />
                    <span className="inline-flex items-center gap-1">
                      {label}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-foreground"
                            onClick={(e) => e.preventDefault()}
                          >
                            <HelpCircle className="h-3 w-3" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-xs text-right">
                          {tip}
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>

        {canUpdate && onSave ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3">
            <p className="text-xs text-muted-foreground">
              {dirty
                ? "تغییرات ذخیره‌نشده — فقط با دکمه ذخیره اعمال می‌شود."
                : "همه تغییرات ذخیره شده‌اند."}
            </p>
            <Button
              type="button"
              disabled={saving || !dirty}
              className="gap-1"
              onClick={() => onSave()}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              ذخیره کلیات
            </Button>
          </div>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
