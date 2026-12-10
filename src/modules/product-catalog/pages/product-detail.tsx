"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService } from "../services/product-catalog-service";
import { PRODUCT_KIND_OPTIONS } from "../lib/product-kind";
import { getProductFocusId, PRODUCT_LIST_HREF } from "../lib/product-focus";
import { lifecycleLabel, type ProductCategoryDto, type ProductTemplateDto } from "../types";
import { usePermission } from "@/auth";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { cn } from "@/shared/lib/utils";
import {
  ProductOverviewForm,
  formFromRow,
  type FormState,
} from "./product-overview-form";

const PERM_VIEW = "product-catalog.template.view";
const PERM_UPDATE = "product-catalog.template.update";

type TabId = "overview" | "attributes" | "variants" | "bundle" | "pricing" | "links";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "کلیات" },
  { id: "attributes", label: "ویژگی‌ها" },
  { id: "variants", label: "واحدهای فروش" },
  { id: "bundle", label: "بسته" },
  { id: "pricing", label: "قیمت" },
  { id: "links", label: "لینک‌ها" },
];

function TabPanelSkeleton() {
  return (
    <div className="space-y-3 rounded-xl border border-border/70 bg-card p-5">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

const AttributeMatrixPanel = dynamic(
  () =>
    import("../components/attribute-matrix-panel").then((m) => m.AttributeMatrixPanel),
  { ssr: false, loading: () => <TabPanelSkeleton /> }
);

const VariantsPanel = dynamic(
  () => import("../components/variants-panel").then((m) => m.VariantsPanel),
  { ssr: false, loading: () => <TabPanelSkeleton /> }
);

const ProductPricingPanel = dynamic(
  () =>
    import("../components/product-pricing-panel").then((m) => m.ProductPricingPanel),
  { ssr: false, loading: () => <TabPanelSkeleton /> }
);

const ProductQuantityBreaksPanel = dynamic(
  () =>
    import("../components/product-quantity-breaks-panel").then(
      (m) => m.ProductQuantityBreaksPanel
    ),
  { ssr: false, loading: () => <TabPanelSkeleton /> }
);

const ProductLinksPanel = dynamic(
  () => import("../components/product-links-panel").then((m) => m.ProductLinksPanel),
  { ssr: false, loading: () => <TabPanelSkeleton /> }
);

const ProductBundlePanel = dynamic(
  () => import("../components/product-bundle-panel").then((m) => m.ProductBundlePanel),
  { ssr: false, loading: () => <TabPanelSkeleton /> }
);

export function ProductDetailPage() {
  const router = useRouter();
  const canView = usePermission(PERM_VIEW);
  const canUpdate = usePermission(PERM_UPDATE);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [template, setTemplate] = useState<ProductTemplateDto | null>(null);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>("overview");
  const [form, setForm] = useState<FormState | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveAction, setLeaveAction] = useState<null | (() => void)>(null);

  useEffect(() => {
    setTemplateId(getProductFocusId());
  }, []);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [t, cats] = await Promise.all([
        productCatalogService.getTemplate(id),
        productCatalogService.listCategories().catch(() => [] as ProductCategoryDto[]),
      ]);
      setTemplate(t);
      setCategories(cats);
      setForm(formFromRow(t));
      setDirty(false);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "بارگذاری محصول ناموفق بود.");
      setTemplate(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (templateId) void load(templateId);
    else setLoading(false);
  }, [templateId, load]);

  const onSaveOverview = async () => {
    if (!template || !form) return;
    if (!form.name.trim()) {
      toast.error("نام الزامی است.");
      return;
    }
    setSaving(true);
    try {
      const updated = await productCatalogService.updateTemplate(template.product_template_id, {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        product_category_id: form.categoryId || undefined,
        is_stockable: form.isStockable,
        is_sellable: form.isSellable,
        is_purchasable: form.isPurchasable,
        is_manufacturable: form.isManufacturable,
        is_service: form.isService,
        is_digital: form.isDigital,
        is_license: form.isLicense,
        is_subscription: form.isSubscription,
        is_bundle: form.isBundle,
        lifecycle_status: form.lifecycleStatus,
        base_uom_code: form.baseUom || undefined,
        tax_category_code: form.taxCategory || undefined,
        default_fulfillment_profile: form.fulfillment,
        ...(typeof template.row_version === "number" ? { row_version: template.row_version } : {}),
      });
      setTemplate(updated);
      setForm(formFromRow(updated));
      setDirty(false);
      toast.success("اطلاعات محصول ذخیره شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ذخیره ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  if (!canView) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        برای مشاهده جزئیات محصول مجوز لازم را ندارید.
      </div>
    );
  }

  if (!templateId) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-muted-foreground">
          محصولی انتخاب نشده است. از فهرست کاتالوگ یک محصول را باز کنید.
        </p>
        <Button asChild variant="outline">
          <Link href={PRODUCT_LIST_HREF}>بازگشت به فهرست</Link>
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (loadError || !template || !form) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-destructive">{loadError ?? "محصول یافت نشد."}</p>
        <Button asChild variant="outline">
          <Link href={PRODUCT_LIST_HREF}>بازگشت به فهرست</Link>
        </Button>
      </div>
    );
  }

  const life = lifecycleLabel(template.lifecycle_status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            onClick={() => {
              if (dirty) {
                setLeaveAction(() => () => router.push(PRODUCT_LIST_HREF));
                setLeaveOpen(true);
                return;
              }
              router.push(PRODUCT_LIST_HREF);
            }}
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت به کاتالوگ
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{template.name}</h1>
            <StatusChip tone={life.tone}>{life.label}</StatusChip>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono text-xs">{template.code}</span>
            {" · "}
            {PRODUCT_KIND_OPTIONS.find((o) => o.value === form.kind)?.label}
          </p>
        </div>
        {tab === "overview" && canUpdate ? (
          <Button
            disabled={saving || !dirty}
            className="gap-1"
            onClick={() => void onSaveOverview()}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            ذخیره کلیات
            {dirty ? <span className="ms-1 rounded-full bg-background/20 px-1.5 text-[10px]">*</span> : null}
          </Button>
        ) : null}
      </div>

      <div className="rounded-lg border border-border/60 bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
        در حال مدیریت محصول:{" "}
        <span className="font-medium text-foreground">{template.name}</span>
        {" · "}کد <span className="font-mono">{template.code}</span>
        {" · "}تب:{" "}
        <span className="text-foreground">{TABS.find((t) => t.id === tab)?.label}</span>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-border/60 pb-px">
        {TABS.filter((t) => t.id !== "bundle" || !!template.is_bundle).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              if (tab === "overview" && dirty && t.id !== "overview") {
                setLeaveAction(() => () => setTab(t.id));
                setLeaveOpen(true);
                return;
              }
              setTab(t.id);
            }}
            className={cn(
              "rounded-t-md px-4 py-2 text-sm transition-colors",
              tab === t.id
                ? "border border-b-0 border-border/70 bg-background font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-[320px]">
        {tab === "overview" ? (
          <ProductOverviewForm
            form={form}
            setForm={setForm}
            setDirty={setDirty}
            canUpdate={!!canUpdate}
            categories={categories}
            onCategoriesChange={setCategories}
            code={template.code}
          />
        ) : null}
        {tab === "attributes" ? (
          <div className="rounded-xl border border-border/70 bg-card p-5">
            <p className="mb-4 text-sm text-muted-foreground">
              ویژگی‌های پویا برای همین محصول. بعد از انتخاب مقادیر، از تب «واحدهای فروش» ترکیب‌ها را
              بسازید.
            </p>
            <AttributeMatrixPanel templateId={template.product_template_id} />
          </div>
        ) : null}
        {tab === "variants" ? (
          <div className="rounded-xl border border-border/70 bg-card p-5">
            <VariantsPanel template={template} />
          </div>
        ) : null}
        {tab === "bundle" ? (
          <ProductBundlePanel template={template} />
        ) : null}
        {tab === "pricing" ? (
          <div className="space-y-4">
            <ProductQuantityBreaksPanel template={template} />
            <ProductPricingPanel template={template} />
          </div>
        ) : null}
        {tab === "links" ? (
          <div className="rounded-xl border border-border/70 bg-card p-5">
            <ProductLinksPanel
              template={template}
              onTemplatePatched={(row) => {
                setTemplate(row);
                setForm(formFromRow(row));
              }}
            />
          </div>
        ) : null}
      </div>

      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تغییرات ذخیره‌نشده</DialogTitle>
            <DialogDescription>
              تغییرات کلیات هنوز ذخیره نشده‌اند. می‌خواهید بدون ذخیره ادامه دهید؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setLeaveOpen(false)}>
              ماندن در صفحه
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setLeaveOpen(false);
                setDirty(false);
                const act = leaveAction;
                setLeaveAction(null);
                act?.();
              }}
            >
              خروج بدون ذخیره
            </Button>
            <Button
              type="button"
              onClick={() => {
                setLeaveOpen(false);
                void onSaveOverview().then(() => {
                  const act = leaveAction;
                  setLeaveAction(null);
                  act?.();
                });
              }}
            >
              ذخیره و ادامه
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
