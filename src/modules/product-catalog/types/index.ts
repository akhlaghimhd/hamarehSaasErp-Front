export type ProductTemplateDto = {
  product_template_id: string;
  code: string;
  name: string;
  description?: string | null;
  product_category_id?: string | null;
  lifecycle_status?: number;
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_sellable?: boolean;
  is_saleable?: boolean;
  is_manufacturable?: boolean;
  is_service?: boolean;
  is_digital?: boolean;
  is_license?: boolean;
  is_subscription?: boolean;
  is_bundle?: boolean;
  base_uom_code?: string | null;
  tax_category_code?: string | null;
  default_fulfillment_profile?: number | null;
  created_at?: string;
  updated_at?: string;
};

export type ProductVariantDto = {
  product_variant_id: string;
  product_template_id?: string;
  sku?: string;
  is_active?: boolean;
  created_at?: string;
};

export type CreateProductTemplatePayload = {
  code: string;
  name: string;
  description?: string;
  product_category_id?: string;
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_sellable?: boolean;
  is_manufacturable?: boolean;
  is_service?: boolean;
  is_digital?: boolean;
  is_license?: boolean;
  is_subscription?: boolean;
  is_bundle?: boolean;
  lifecycle_status?: number;
  base_uom_code?: string;
  tax_category_code?: string;
  default_fulfillment_profile?: number;
  create_default_variant?: boolean;
  default_sku?: string;
};

export type UpdateProductTemplatePayload = Partial<
  Omit<CreateProductTemplatePayload, "code" | "create_default_variant" | "default_sku">
> & { code?: string; description?: string | null };

/** lifecycle_status: 1 Draft, 2 Active, 3 Phase-out, 4 Obsolete */
export function lifecycleLabel(status?: number): {
  label: string;
  tone: "neutral" | "success" | "warning" | "danger" | "info";
} {
  switch (status) {
    case 2:
      return { label: "فعال", tone: "success" };
    case 3:
      return { label: "در حال خروج", tone: "warning" };
    case 4:
      return { label: "منسوخ", tone: "danger" };
    case 1:
    default:
      return { label: "پیش‌نویس", tone: "neutral" };
  }
}

export const LIFECYCLE_OPTIONS = [
  { value: 1, label: "پیش‌نویس" },
  { value: 2, label: "فعال" },
  { value: 3, label: "در حال خروج" },
  { value: 4, label: "منسوخ" },
] as const;

export const FULFILLMENT_OPTIONS = [
  { value: 1, label: "فیزیکی / ارسال" },
  { value: 2, label: "خدمت" },
  { value: 3, label: "دیجیتال / لایسنس" },
  { value: 4, label: "اشتراک" },
  { value: 5, label: "بسته ترکیبی" },
] as const;
