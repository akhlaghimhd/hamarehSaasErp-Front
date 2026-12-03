import { apiGet, apiPost } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { salesPaths } from "./paths";
import type { CreateSalesOrderPayload, SalesOrderDto } from "../types";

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

export const salesService = {
  async listOrders(companyId?: string): Promise<SalesOrderDto[]> {
    const envelope = await apiGet(salesPaths.salesOrders, {
      params: companyId ? { company_id: companyId } : undefined,
    });
    return asArray(unwrapData<SalesOrderDto[] | { data?: SalesOrderDto[] }>(envelope));
  },

  async createOrder(payload: CreateSalesOrderPayload): Promise<SalesOrderDto> {
    const envelope = await apiPost(salesPaths.salesOrders, {
      company_id: payload.company_id.trim(),
      customer_id: payload.customer_id.trim(),
      currency_id: payload.currency_id.trim(),
      order_date: payload.order_date || new Date().toISOString().slice(0, 10),
      warehouse_id: payload.warehouse_id?.trim() || undefined,
      items: payload.items.map((i) => ({
        product_variant_id: i.product_variant_id.trim(),
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
        uom_code: i.uom_code?.trim() || "EA",
      })),
    });
    return unwrapData<SalesOrderDto>(envelope);
  },

  async getOrder(id: string): Promise<SalesOrderDto> {
    const envelope = await apiGet(salesPaths.salesOrder(id));
    return unwrapData<SalesOrderDto>(envelope);
  },

  async confirmOrder(id: string): Promise<SalesOrderDto> {
    const envelope = await apiPost(salesPaths.salesOrderConfirm(id), {});
    return unwrapData<SalesOrderDto>(envelope);
  },
};
