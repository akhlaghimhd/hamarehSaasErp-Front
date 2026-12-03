import { apiGet, apiPost } from "@/api";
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
};

export const pricingService = {
  async list(companyId?: string): Promise<PriceListDto[]> {
    const envelope = await apiGet(pricingPaths.priceLists, {
      params: companyId ? { company_id: companyId } : undefined,
    });
    return asArray(unwrapData(envelope));
  },

  async createList(payload: {
    company_id: string;
    code: string;
    name: string;
    currency_code: string;
  }) {
    const envelope = await apiPost(pricingPaths.priceLists, payload);
    return unwrapData<PriceListDto>(envelope);
  },

  async addItem(
    priceListId: string,
    payload: { product_variant_id: string; unit_price: number; uom_code?: string }
  ) {
    const envelope = await apiPost(pricingPaths.priceListItems(priceListId), {
      product_variant_id: payload.product_variant_id,
      unit_price: payload.unit_price,
      uom_code: payload.uom_code || "EA",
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
    return unwrapData<{ unit_price?: number; price?: number; found?: boolean }>(envelope);
  },
};
