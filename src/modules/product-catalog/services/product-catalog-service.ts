import { apiDelete, apiGet, apiPost, apiPut } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { productCatalogPaths } from "./paths";
import type {
  CreateProductTemplatePayload,
  ProductTemplateDto,
  ProductVariantDto,
  UpdateProductTemplatePayload,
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

function buildTemplateBody(payload: CreateProductTemplatePayload | UpdateProductTemplatePayload) {
  const body: Record<string, unknown> = {};
  if ("code" in payload && payload.code != null) body.code = String(payload.code).trim();
  if (payload.name != null) body.name = String(payload.name).trim();
  if ("description" in payload) body.description = payload.description?.toString().trim() || null;
  if (payload.product_category_id) body.product_category_id = payload.product_category_id;
  if (payload.is_stockable != null) body.is_stockable = payload.is_stockable;
  if (payload.is_purchasable != null) body.is_purchasable = payload.is_purchasable;
  if (payload.is_sellable != null) body.is_sellable = payload.is_sellable;
  if (payload.is_manufacturable != null) body.is_manufacturable = payload.is_manufacturable;
  if (payload.is_service != null) body.is_service = payload.is_service;
  if (payload.is_digital != null) body.is_digital = payload.is_digital;
  if (payload.is_license != null) body.is_license = payload.is_license;
  if (payload.is_subscription != null) body.is_subscription = payload.is_subscription;
  if (payload.is_bundle != null) body.is_bundle = payload.is_bundle;
  if (payload.lifecycle_status != null) body.lifecycle_status = payload.lifecycle_status;
  if (payload.base_uom_code != null) body.base_uom_code = String(payload.base_uom_code).trim() || "EA";
  if (payload.tax_category_code != null)
    body.tax_category_code = String(payload.tax_category_code).trim() || null;
  if (payload.default_fulfillment_profile != null)
    body.default_fulfillment_profile = payload.default_fulfillment_profile;
  if ("create_default_variant" in payload && payload.create_default_variant != null)
    body.create_default_variant = payload.create_default_variant;
  if ("default_sku" in payload && payload.default_sku)
    body.default_sku = String(payload.default_sku).trim();
  return body;
}

export const productCatalogService = {
  async listTemplates(): Promise<ProductTemplateDto[]> {
    const envelope = await apiGet(productCatalogPaths.templates);
    return asArray(unwrapData(envelope));
  },

  async listVariants(productTemplateId?: string): Promise<ProductVariantDto[]> {
    const envelope = await apiGet(productCatalogPaths.variants, {
      params: productTemplateId ? { product_template_id: productTemplateId } : undefined,
    });
    return asArray(unwrapData(envelope));
  },

  async createTemplate(payload: CreateProductTemplatePayload): Promise<ProductTemplateDto> {
    const envelope = await apiPost(
      productCatalogPaths.templates,
      buildTemplateBody({
        ...payload,
        create_default_variant: payload.create_default_variant ?? true,
        base_uom_code: payload.base_uom_code || "EA",
        lifecycle_status: payload.lifecycle_status ?? 2,
      })
    );
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async updateTemplate(
    id: string,
    payload: UpdateProductTemplatePayload
  ): Promise<ProductTemplateDto> {
    const envelope = await apiPut(productCatalogPaths.template(id), buildTemplateBody(payload));
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async deleteTemplate(id: string): Promise<void> {
    await apiDelete(productCatalogPaths.template(id));
  },
};
