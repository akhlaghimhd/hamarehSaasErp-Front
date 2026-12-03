export type ProductTemplateDto = {
  product_template_id: string;
  code: string;
  name: string;
  lifecycle_status?: number;
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_saleable?: boolean;
  base_uom_code?: string | null;
  created_at?: string;
};

export type CreateProductTemplatePayload = {
  code: string;
  name: string;
  is_stockable?: boolean;
  is_purchasable?: boolean;
  is_saleable?: boolean;
  base_uom_code?: string;
};
