import { apiDelete, apiGet, apiPost, apiPut } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { productCatalogPaths } from "./paths";
import type {
  CreateProductTemplatePayload,
  CreateProductVariantPayload,
  ProductCategoryDto,
  ProductTemplateDto,
  ProductVariantDto,
  UpdateProductTemplatePayload,
  UpdateProductVariantPayload,
} from "../types";

function unwrapData<T>(envelope: unknown): T {
  if (envelope && typeof envelope === "object" && "data" in envelope) {
    return (envelope as ApiSuccessResponse<T>).data;
  }
  return envelope as T;
}

function asArray<T>(data: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && Array.isArray((data as { data?: T[] }).data)) {
    return (data as { data: T[] }).data;
  }
  return [];
}

export type ProductAttributeDto = {
  product_attribute_id: string;
  created_at?: string;
  code: string;
  name: string;
  display_type?: string;
  values?: ProductAttributeValueDto[];
};

export type ProductAttributeValueDto = {
  product_attribute_value_id: string;
  product_attribute_id?: string;
  code: string;
  name: string;
  color_hex?: string | null;
  selected?: boolean;
};

export type TemplateMatrixLine = {
  product_attribute_id: string;
  code?: string;
  name?: string;
  selected_value_ids?: string[];
  values?: ProductAttributeValueDto[];
};

function templateBody(payload: CreateProductTemplatePayload | UpdateProductTemplatePayload) {
  const body: Record<string, unknown> = {};
  if ("code" in payload && payload.code != null) body.code = payload.code;
  if ("name" in payload && payload.name != null) body.name = payload.name;
  if ("description" in payload) body.description = payload.description;
  if ("product_category_id" in payload) body.product_category_id = payload.product_category_id;
  if ("is_stockable" in payload && payload.is_stockable != null) body.is_stockable = payload.is_stockable;
  if ("is_purchasable" in payload && payload.is_purchasable != null)
    body.is_purchasable = payload.is_purchasable;
  if ("is_sellable" in payload && payload.is_sellable != null) body.is_sellable = payload.is_sellable;
  if ("is_manufacturable" in payload && payload.is_manufacturable != null)
    body.is_manufacturable = payload.is_manufacturable;
  if ("is_service" in payload && payload.is_service != null) body.is_service = payload.is_service;
  if ("is_digital" in payload && payload.is_digital != null) body.is_digital = payload.is_digital;
  if ("is_license" in payload && payload.is_license != null) body.is_license = payload.is_license;
  if ("is_subscription" in payload && payload.is_subscription != null)
    body.is_subscription = payload.is_subscription;
  if ("is_bundle" in payload && payload.is_bundle != null) body.is_bundle = payload.is_bundle;
  if ("lifecycle_status" in payload && payload.lifecycle_status != null)
    body.lifecycle_status = payload.lifecycle_status;
  if ("base_uom_code" in payload && payload.base_uom_code != null)
    body.base_uom_code = payload.base_uom_code;
  if ("tax_category_code" in payload) body.tax_category_code = payload.tax_category_code;
  if ("default_fulfillment_profile" in payload)
    body.default_fulfillment_profile = payload.default_fulfillment_profile;
  if ("create_default_variant" in payload && payload.create_default_variant != null)
    body.create_default_variant = payload.create_default_variant;
  if ("default_sku" in payload && payload.default_sku != null) body.default_sku = payload.default_sku;
  return body;
}

export const productCatalogService = {
  async listCategories(): Promise<ProductCategoryDto[]> {
    const envelope = await apiGet(productCatalogPaths.categories);
    return asArray(unwrapData(envelope));
  },

  async createCategory(payload: { code: string; name: string }): Promise<ProductCategoryDto> {
    const envelope = await apiPost(productCatalogPaths.categories, {
      code: payload.code.trim(),
      name: payload.name.trim(),
    });
    return unwrapData<ProductCategoryDto>(envelope);
  },

  async listTemplates(): Promise<ProductTemplateDto[]> {
    const envelope = await apiGet(productCatalogPaths.templates);
    return asArray(unwrapData(envelope));
  },

  async getTemplate(id: string): Promise<ProductTemplateDto> {
    const envelope = await apiGet(productCatalogPaths.template(id));
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async listVariants(
    productTemplateId?: string,
    opts?: { onlyTrashed?: boolean }
  ): Promise<ProductVariantDto[]> {
    const params: Record<string, string | boolean> = {};
    if (productTemplateId) params.product_template_id = productTemplateId;
    if (opts?.onlyTrashed) params.only_trashed = true;
    const envelope = await apiGet(productCatalogPaths.variants, {
      params: Object.keys(params).length ? params : undefined,
    });
    return asArray(unwrapData(envelope));
  },

  async restoreVariant(variantId: string): Promise<ProductVariantDto> {
    const envelope = await apiPost(productCatalogPaths.variantRestore(variantId), {});
    return unwrapData<ProductVariantDto>(envelope);
  },

  async forceDeleteVariant(variantId: string): Promise<void> {
    await apiDelete(productCatalogPaths.variantForce(variantId));
  },

  async createTemplate(payload: CreateProductTemplatePayload): Promise<ProductTemplateDto> {
    const envelope = await apiPost(productCatalogPaths.templates, {
      ...templateBody(payload),
      create_default_variant: payload.create_default_variant ?? true,
    });
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async updateTemplate(
    id: string,
    payload: UpdateProductTemplatePayload
  ): Promise<ProductTemplateDto> {
    const envelope = await apiPut(productCatalogPaths.template(id), templateBody(payload));
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async deleteTemplate(id: string): Promise<void> {
    await apiDelete(productCatalogPaths.template(id));
  },

  async createVariant(
    templateId: string,
    payload: CreateProductVariantPayload
  ): Promise<ProductVariantDto> {
    const envelope = await apiPost(productCatalogPaths.templateVariants(templateId), {
      sku: payload.sku,
      barcode: payload.barcode,
      name_override: payload.name_override,
      is_active: payload.is_active,
      is_stockable: payload.is_stockable,
      valuation_method: payload.valuation_method,
      requires_batch: payload.requires_batch,
      requires_serial: payload.requires_serial,
      weight_net: payload.weight_net,
      weight_gross: payload.weight_gross,
      weight_uom_code: payload.weight_uom_code,
    });
    return unwrapData<ProductVariantDto>(envelope);
  },

  async updateVariant(
    variantId: string,
    payload: UpdateProductVariantPayload
  ): Promise<ProductVariantDto> {
    const body: Record<string, unknown> = {};
    if (payload.sku != null) body.sku = payload.sku;
    if (payload.barcode !== undefined) body.barcode = payload.barcode;
    if (payload.name_override !== undefined) body.name_override = payload.name_override;
    if (payload.is_active != null) body.is_active = payload.is_active;
    if (payload.is_stockable !== undefined) body.is_stockable = payload.is_stockable;
    if (payload.valuation_method !== undefined) body.valuation_method = payload.valuation_method;
    if (payload.requires_batch != null) body.requires_batch = payload.requires_batch;
    if (payload.requires_serial != null) body.requires_serial = payload.requires_serial;
    if (payload.weight_net !== undefined) body.weight_net = payload.weight_net;
    if (payload.weight_gross !== undefined) body.weight_gross = payload.weight_gross;
    if (payload.weight_uom_code !== undefined) body.weight_uom_code = payload.weight_uom_code;
    const envelope = await apiPut(productCatalogPaths.variant(variantId), body);
    return unwrapData<ProductVariantDto>(envelope);
  },

  async deleteVariant(variantId: string): Promise<void> {
    await apiDelete(productCatalogPaths.variant(variantId));
  },

  async listAttributes(): Promise<ProductAttributeDto[]> {
    const envelope = await apiGet(productCatalogPaths.attributes);
    return asArray(unwrapData(envelope));
  },

  async createAttribute(payload: {
    code: string;
    name: string;
    display_type?: string;
  }): Promise<ProductAttributeDto> {
    const envelope = await apiPost(productCatalogPaths.attributes, payload);
    return unwrapData<ProductAttributeDto>(envelope);
  },

  async createAttributeValue(
    attributeId: string,
    payload: { code: string; name: string; color_hex?: string }
  ): Promise<ProductAttributeValueDto> {
    const envelope = await apiPost(productCatalogPaths.attributeValues(attributeId), payload);
    return unwrapData<ProductAttributeValueDto>(envelope);
  },

  async deleteAttribute(attributeId: string): Promise<void> {
    await apiDelete(productCatalogPaths.attribute(attributeId));
  },

  async deleteAttributeValue(attributeId: string, valueId: string): Promise<void> {
    await apiDelete(productCatalogPaths.attributeValue(attributeId, valueId));
  },

  async getTemplateMatrix(templateId: string): Promise<TemplateMatrixLine[]> {
    const envelope = await apiGet(productCatalogPaths.templateMatrix(templateId));
    return asArray(unwrapData(envelope));
  },

  async setTemplateMatrix(
    templateId: string,
    attributes: { product_attribute_id: string; value_ids: string[] }[]
  ): Promise<TemplateMatrixLine[]> {
    const envelope = await apiPut(productCatalogPaths.templateMatrix(templateId), { attributes });
    return asArray(unwrapData(envelope));
  },

  async generateVariants(
    templateId: string
  ): Promise<{ created: number; skipped: number; variants?: ProductVariantDto[] }> {
    const envelope = await apiPost(productCatalogPaths.generateVariants(templateId), {});
    return unwrapData(envelope);
  },
};
