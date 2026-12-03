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
    const envelope = await apiPost(productCatalogPaths.templates, {
      code: payload.code.trim(),
      name: payload.name.trim(),
      description: payload.description?.trim() || undefined,
      is_stockable: payload.is_stockable ?? true,
      is_purchasable: payload.is_purchasable ?? true,
      is_sellable: payload.is_sellable ?? true,
      base_uom_code: payload.base_uom_code?.trim() || "EA",
      create_default_variant: payload.create_default_variant ?? true,
    });
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async updateTemplate(
    id: string,
    payload: UpdateProductTemplatePayload
  ): Promise<ProductTemplateDto> {
    const envelope = await apiPut(productCatalogPaths.template(id), payload);
    return unwrapData<ProductTemplateDto>(envelope);
  },

  async deleteTemplate(id: string): Promise<void> {
    await apiDelete(productCatalogPaths.template(id));
  },
};
