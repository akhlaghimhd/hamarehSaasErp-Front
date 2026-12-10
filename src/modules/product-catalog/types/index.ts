export type ProductCategoryDto = {
  product_category_id: string;
  code: string;
  name: string;
  is_active?: boolean;
};

export type ProductTemplateDto = {
  product_template_id: string;
  code: string;
  name: string;
  description?: string | null;
  product_category_id?: string | null;
  product_kind?: string;
  base_uom_code?: string;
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
  tax_category_code?: string | null;
  default_fulfillment_profile?: number | null;
  is_active?: boolean;
  /** Optimistic concurrency token from API. */
  row_version?: number;
  variants_count?: number;
  created_at?: string;
  category?: ProductCategoryDto | null;
  variants?: ProductVariantDto[];
};

export type ProductVariantDto = {
  product_variant_id: string;
  product_template_id?: string;
  sku: string;
  barcode?: string | null;
  name_override?: string | null;
  is_active?: boolean;
  is_stockable?: boolean | null;
  valuation_method?: number | null;
  requires_batch?: boolean;
  requires_serial?: boolean;
  weight_net?: number | string | null;
  weight_gross?: number | string | null;
  weight_uom_code?: string | null;
  length_val?: number | string | null;
  width_val?: number | string | null;
  height_val?: number | string | null;
  dimension_uom_code?: string | null;
  min_order_qty?: number | string | null;
  order_multiple?: number | string | null;
  notes?: string | null;
  image_url?: string | null;
  row_version?: number;
  created_at?: string;
  attribute_values?: Array<{
    product_attribute_id: string;
    product_attribute_value_id: string;
    attribute_name?: string | null;
    attribute_code?: string | null;
    value_name?: string | null;
    value_code?: string | null;
  }>;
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
  Omit<CreateProductTemplatePayload, "create_default_variant" | "default_sku">
> & {
  description?: string | null;
  /** When set, backend returns 409 if it no longer matches. */
  row_version?: number;
};

export type CreateProductVariantPayload = {
  sku: string;
  barcode?: string;
  name_override?: string;
  is_active?: boolean;
  is_stockable?: boolean | null;
  valuation_method?: number | null;
  requires_batch?: boolean;
  requires_serial?: boolean;
  weight_net?: number | null;
  weight_gross?: number | null;
  weight_uom_code?: string | null;
  length_val?: number | null;
  width_val?: number | null;
  height_val?: number | null;
  dimension_uom_code?: string | null;
  min_order_qty?: number | null;
  order_multiple?: number | null;
  notes?: string | null;
  image_url?: string | null;
  attribute_values?: Array<{
    product_attribute_id: string;
    product_attribute_value_id: string;
  }>;
};

export type UpdateProductVariantPayload = Partial<CreateProductVariantPayload> & {
  row_version?: number;
};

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

/** Bundle composition row (PC-DEBT-A03 / S1). */
export type BundleComponentDto = {
  product_bundle_component_id?: string;
  component_variant_id: string;
  qty: number;
  sort_order?: number;
  is_optional?: boolean;
  sku?: string | null;
  name?: string | null;
  component_template_id?: string | null;
  default_fulfillment_profile?: number | null;
  is_license?: boolean;
  is_digital?: boolean;
  is_stockable?: boolean;
};

export type BundleExpandLineDto = {
  component_variant_id: string;
  parent_template_id: string;
  qty: number;
  is_optional?: boolean;
  sku?: string | null;
  name?: string | null;
  fulfillment_profile?: number | null;
  is_license?: boolean;
  is_digital?: boolean;
  is_stockable?: boolean;
};
