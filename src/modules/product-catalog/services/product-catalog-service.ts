import { apiDelete, apiGet, apiPost, apiPut } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { productCatalogPaths } from "./paths";
import type {
  BundleComponentDto,
  BundleExpandLineDto,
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

export type ProductVariantImageDto = {
  product_variant_image_id: string;
  product_variant_id?: string;
  storage_path?: string;
  original_name?: string | null;
  mime_type?: string | null;
  size_bytes?: number;
  sort_order?: number;
  is_primary?: boolean;
  url?: string | null;
};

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

export type CompanyOverlayDto = {
  company_id: string;
  local_sku?: string | null;
  local_barcode?: string | null;
  local_name?: string | null;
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
  if ("row_version" in payload && payload.row_version != null) body.row_version = payload.row_version;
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
      ...payload,
    });
    return unwrapData<ProductVariantDto>(envelope);
  },

  async updateVariant(
    variantId: string,
    payload: UpdateProductVariantPayload
  ): Promise<ProductVariantDto> {
    const envelope = await apiPut(productCatalogPaths.variant(variantId), { ...payload });
    return unwrapData<ProductVariantDto>(envelope);
  },

  async deleteVariant(variantId: string): Promise<void> {
    await apiDelete(productCatalogPaths.variant(variantId));
  },

  async listAttributes(opts?: { onlyTrashed?: boolean }): Promise<ProductAttributeDto[]> {
    const envelope = await apiGet(productCatalogPaths.attributes, {
      params: opts?.onlyTrashed ? { only_trashed: true } : undefined,
    });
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

  async restoreAttribute(attributeId: string): Promise<ProductAttributeDto> {
    const envelope = await apiPost(productCatalogPaths.attributeRestore(attributeId), {});
    return unwrapData<ProductAttributeDto>(envelope);
  },

  async forceDeleteAttribute(attributeId: string): Promise<void> {
    await apiDelete(productCatalogPaths.attributeForce(attributeId));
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

  /** Backward compatible: callers with one arg still work (empty body). */
  async generateVariants(
    templateId: string,
    options?: {
      barcode_from_sku?: boolean;
      min_order_qty?: number | null;
      order_multiple?: number | null;
      max_combos?: number;
      offset?: number;
      limit?: number;
      async?: boolean;
    }
  ): Promise<{
    created?: number;
    skipped?: number;
    variants?: ProductVariantDto[];
    queued?: boolean;
  }> {
    const envelope = await apiPost(
      productCatalogPaths.generateVariants(templateId),
      options ?? {}
    );
    return unwrapData(envelope);
  },

  async listVariantImages(variantId: string): Promise<ProductVariantImageDto[]> {
    const envelope = await apiGet(productCatalogPaths.variantImages(variantId));
    return asArray(unwrapData(envelope));
  },

  async uploadVariantImage(variantId: string, file: File): Promise<ProductVariantImageDto> {
    const form = new FormData();
    form.append("image", file);
    const envelope = await apiPost(productCatalogPaths.variantImages(variantId), form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return unwrapData<ProductVariantImageDto>(envelope);
  },

  async setVariantImagePrimary(imageId: string): Promise<ProductVariantImageDto> {
    const envelope = await apiPost(productCatalogPaths.variantImagePrimary(imageId), {});
    return unwrapData<ProductVariantImageDto>(envelope);
  },

  async deleteVariantImage(imageId: string): Promise<void> {
    await apiDelete(productCatalogPaths.variantImage(imageId));
  },

  async getManufacturingSummary(templateId: string): Promise<{
    bom_count: number;
    active_bom_count: number;
    production_order_count: number;
    manufacturing_module_present: boolean;
  }> {
    const envelope = await apiGet(productCatalogPaths.manufacturingSummary(templateId));
    return unwrapData(envelope);
  },

  async listBomVersions(templateId: string): Promise<Array<Record<string, unknown>>> {
    const envelope = await apiGet(productCatalogPaths.bomVersions(templateId));
    return asArray(unwrapData(envelope));
  },

  async getPricingSummary(
    templateId: string,
    companyId?: string | null
  ): Promise<{
    line_count: number;
    variant_count: number;
    price_list_count: number;
    pricing_module_present: boolean;
  }> {
    const q =
      companyId != null && companyId !== ""
        ? `?company_id=${encodeURIComponent(companyId)}`
        : "";
    const envelope = await apiGet(`${productCatalogPaths.pricingSummary(templateId)}${q}`);
    return unwrapData(envelope);
  },

  async listQuantityBreaks(
    templateId: string,
    companyId?: string | null
  ): Promise<Array<Record<string, unknown>>> {
    const q =
      companyId != null && companyId !== ""
        ? `?company_id=${encodeURIComponent(companyId)}`
        : "";
    const envelope = await apiGet(`${productCatalogPaths.quantityBreaks(templateId)}${q}`);
    return asArray(unwrapData(envelope));
  },

  async requestApproval(templateId: string, note?: string): Promise<ProductTemplateDto> {
    const envelope = await apiPost(productCatalogPaths.requestApproval(templateId), {
      note: note ?? null,
    });
    return unwrapData(envelope);
  },

  async approveTemplate(templateId: string, note?: string): Promise<ProductTemplateDto> {
    const envelope = await apiPost(productCatalogPaths.approveTemplate(templateId), {
      note: note ?? null,
    });
    return unwrapData(envelope);
  },

  async rejectTemplate(templateId: string, note?: string): Promise<ProductTemplateDto> {
    const envelope = await apiPost(productCatalogPaths.rejectTemplate(templateId), {
      note: note ?? null,
    });
    return unwrapData(envelope);
  },

  async listCompanyOverlays(variantId: string): Promise<CompanyOverlayDto[]> {
    const envelope = await apiGet(productCatalogPaths.companyOverlays(variantId));
    return asArray(unwrapData(envelope));
  },

  async putCompanyOverlays(
    variantId: string,
    overlays: CompanyOverlayDto[]
  ): Promise<CompanyOverlayDto[]> {
    const envelope = await apiPut(productCatalogPaths.companyOverlays(variantId), { overlays });
    return asArray(unwrapData(envelope));
  },

  async deleteCompanyOverlay(variantId: string, companyId: string): Promise<void> {
    await apiDelete(productCatalogPaths.companyOverlay(variantId, companyId));
  },

  async getEffectiveCodes(
    variantId: string,
    companyId: string
  ): Promise<{ sku?: string; barcode?: string; name?: string }> {
    const envelope = await apiGet(
      `${productCatalogPaths.effectiveCodes(variantId)}?company_id=${encodeURIComponent(companyId)}`
    );
    return unwrapData(envelope);
  },

  async listBundleComponents(templateId: string): Promise<BundleComponentDto[]> {
    const envelope = await apiGet(productCatalogPaths.bundleComponents(templateId));
    return asArray(unwrapData(envelope));
  },

  async syncBundleComponents(
    templateId: string,
    components: Array<{
      component_variant_id: string;
      qty?: number;
      sort_order?: number;
      is_optional?: boolean;
    }>
  ): Promise<BundleComponentDto[]> {
    const envelope = await apiPut(productCatalogPaths.bundleComponents(templateId), { components });
    return asArray(unwrapData(envelope));
  },

  async expandBundle(
    templateId: string,
    opts?: { qty?: number; include_optional?: boolean }
  ): Promise<BundleExpandLineDto[]> {
    const params: Record<string, string | number | boolean> = {};
    if (opts?.qty != null) params.qty = opts.qty;
    if (opts?.include_optional != null) params.include_optional = opts.include_optional ? 1 : 0;
    const envelope = await apiGet(productCatalogPaths.bundleExpand(templateId), {
      params: Object.keys(params).length ? params : undefined,
    });
    return asArray(unwrapData(envelope));
  },
};
