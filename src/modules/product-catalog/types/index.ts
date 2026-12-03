export type ProductTemplateDto = {
  product_template_id: string;
  code: string;
  name: string;
  description?: string | null;
  lifecycle_status?: number;
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_sellable?: boolean;
  is_saleable?: boolean;
  base_uom_code?: string | null;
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
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_sellable?: boolean;
  base_uom_code?: string;
  create_default_variant?: boolean;
};

export type UpdateProductTemplatePayload = {
  name?: string;
  description?: string | null;
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_sellable?: boolean;
  lifecycle_status?: number;
  base_uom_code?: string | null;
};

/** lifecycle_status: 1 Draft, 2 Active, 3 Phase-out, 4 Obsolete */
export function lifecycleLabel(status?: number): { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" } {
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
