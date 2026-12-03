import { apiPost } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { mfgPaths } from "./paths";

function unwrapData<T>(envelope: unknown): T {
  if (envelope && typeof envelope === "object" && "data" in envelope) {
    return (envelope as ApiSuccessResponse<T>).data;
  }
  return envelope as T;
}

export const mfgService = {
  async createBom(payload: {
    company_id: string;
    finished_variant_id: string;
    version_code: string;
    components: { component_variant_id: string; quantity: number; uom_code?: string }[];
  }) {
    const envelope = await apiPost(mfgPaths.boms, {
      ...payload,
      components: payload.components.map((c) => ({
        component_variant_id: c.component_variant_id,
        quantity: c.quantity,
        uom_code: c.uom_code || "EA",
      })),
    });
    return unwrapData<{ bom_id?: string; mfg_bom_id?: string }>(envelope);
  },

  async createProductionOrder(payload: {
    company_id: string;
    finished_variant_id: string;
    bom_id?: string;
    warehouse_id?: string;
    qty_planned: number;
  }) {
    const envelope = await apiPost(mfgPaths.productionOrders, payload);
    return unwrapData<{ production_order_id?: string; mfg_production_order_id?: string }>(envelope);
  },

  async release(id: string, warehouseId?: string) {
    const envelope = await apiPost(mfgPaths.release(id), {
      warehouse_id: warehouseId || undefined,
    });
    return unwrapData(envelope);
  },

  async complete(id: string, qty?: number) {
    const envelope = await apiPost(mfgPaths.complete(id), {
      qty_completed: qty,
    });
    return unwrapData(envelope);
  },
};
