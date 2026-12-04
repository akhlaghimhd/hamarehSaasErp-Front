import { apiDelete, apiGet, apiPost, apiPut } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { pricingPaths } from "./paths";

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

export type PriceListDto = {
  price_list_id: string;
  code: string;
  name: string;
  currency_code?: string;
  company_id?: string;
  is_default?: boolean;
  status?: number;
  valid_from?: string | null;
  valid_to?: string | null;
  deleted_at?: string | null;
};

export type PriceListItemDto = {
  price_list_item_id: string;
  price_list_id: string;
  product_variant_id: string;
  uom_code: string;
  min_qty: number | string;
  unit_price: number | string;
};

export const pricingService = {
  async list(companyId?: string, opts?: { onlyTrashed?: boolean }): Promise<PriceListDto[]> {
    const envelope = await apiGet(pricingPaths.priceLists, {
      params: {
        ...(companyId ? { company_id: companyId } : {}),
        ...(opts?.onlyTrashed ? { only_trashed: true } : {}),
      },
    });
    return asArray(unwrapData(envelope));
  },

  async createList(payload: {
    company_id: string;
    code: string;
    name: string;
    currency_code: string;
    is_default?: boolean;
    valid_from?: string | null;
    valid_to?: string | null;
  }) {
    const envelope = await apiPost(pricingPaths.priceLists, {
      company_id: payload.company_id,
      code: payload.code,
      name: payload.name,
      currency_code: payload.currency_code,
      is_default: payload.is_default ?? false,
      valid_from: payload.valid_from ?? undefined,
      valid_to: payload.valid_to ?? undefined,
    });
    return unwrapData<PriceListDto>(envelope);
  },

  async updateList(
    priceListId: string,
    payload: Partial<{
      code: string;
      name: string;
      currency_code: string;
      is_default: boolean;
      status: number;
      valid_from: string | null;
      valid_to: string | null;
    }>
  ) {
    const envelope = await apiPut(pricingPaths.priceList(priceListId), payload);
    return unwrapData<PriceListDto>(envelope);
  },

  async deleteList(priceListId: string): Promise<void> {
    await apiDelete(pricingPaths.priceList(priceListId));
  },

  async restoreList(priceListId: string) {
    const envelope = await apiPost(pricingPaths.priceListRestore(priceListId), {});
    return unwrapData<PriceListDto>(envelope);
  },

  async listItems(
    priceListId: string,
    productVariantIds?: string[],
    opts?: { productTemplateId?: string }
  ): Promise<PriceListItemDto[]> {
    const params: Record<string, string> = {};
    // Prefer template_id (one UUID) over a multi-KB comma list of variant ids
    if (opts?.productTemplateId) {
      params.product_template_id = opts.productTemplateId;
    } else if (productVariantIds && productVariantIds.length) {
      params.product_variant_ids = productVariantIds.join(",");
    }
    const envelope = await apiGet(pricingPaths.priceListItems(priceListId), {
      params: Object.keys(params).length ? params : undefined,
    });
    return asArray(unwrapData(envelope));
  },

  async addItem(
    priceListId: string,
    payload: {
      product_variant_id: string;
      unit_price: number;
      uom_code?: string;
      min_qty?: number;
    }
  ) {
    const envelope = await apiPost(pricingPaths.priceListItems(priceListId), {
      product_variant_id: payload.product_variant_id,
      unit_price: payload.unit_price,
      uom_code: payload.uom_code || "EA",
      min_qty: payload.min_qty ?? 1,
    });
    return unwrapData(envelope);
  },

  async resolve(payload: {
    company_id: string;
    product_variant_id: string;
    qty?: number;
    price_list_id?: string;
  }) {
    const envelope = await apiPost(pricingPaths.resolve, {
      company_id: payload.company_id,
      product_variant_id: payload.product_variant_id,
      qty: payload.qty ?? 1,
      price_list_id: payload.price_list_id,
    });
    return unwrapData<{
      unit_price?: number;
      price?: number;
      found?: boolean;
      currency_code?: string;
      min_qty?: number;
      price_list_code?: string;
    }>(envelope);
  },
};
