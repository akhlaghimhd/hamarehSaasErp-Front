import { apiGet, apiPost } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { inventoryPaths } from "./paths";
import type {
  CreateWarehousePayload,
  StockBalanceDto,
  WarehouseDto,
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

export const inventoryService = {
  async listWarehouses(companyId?: string): Promise<WarehouseDto[]> {
    const envelope = await apiGet(inventoryPaths.warehouses, {
      params: companyId ? { company_id: companyId } : undefined,
    });
    return asArray(unwrapData<WarehouseDto[] | { data?: WarehouseDto[] }>(envelope));
  },

  async createWarehouse(payload: CreateWarehousePayload): Promise<WarehouseDto> {
    const envelope = await apiPost(inventoryPaths.warehouses, {
      company_id: payload.company_id.trim(),
      code: payload.code.trim(),
      name: payload.name.trim(),
      is_active: payload.is_active ?? true,
    });
    return unwrapData<WarehouseDto>(envelope);
  },

  async listStockBalances(filters?: {
    company_id?: string;
    warehouse_id?: string;
  }): Promise<StockBalanceDto[]> {
    const envelope = await apiGet(inventoryPaths.stockBalances, {
      params: filters,
    });
    return asArray(unwrapData<StockBalanceDto[] | { data?: StockBalanceDto[] }>(envelope));
  },
};
