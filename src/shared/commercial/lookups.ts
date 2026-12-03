import { apiGet } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";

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

export type CompanyOption = {
  company_id: string;
  name?: string;
  code?: string;
  legal_name?: string;
};

export type VariantOption = {
  product_variant_id: string;
  sku?: string;
  product_template_id?: string;
  is_active?: boolean;
};

export type WarehouseOption = {
  warehouse_id: string;
  code?: string;
  name?: string;
  company_id?: string;
};

/** Best-effort unwrap of common list envelopes from Organization/Product/Inventory. */
export const commercialLookups = {
  async companies(): Promise<CompanyOption[]> {
    try {
      const envelope = await apiGet("/organization/companies");
      const data = unwrapData<unknown>(envelope);
      // some APIs return { data: [], meta } or nested
      const rows = asArray(
        data as CompanyOption[] | { data?: CompanyOption[] }
      );
      if (rows.length) return rows;
      if (data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items)) {
        return (data as { items: CompanyOption[] }).items;
      }
      return [];
    } catch {
      return [];
    }
  },

  async variants(): Promise<VariantOption[]> {
    try {
      const envelope = await apiGet("/product-catalog/variants");
      return asArray(unwrapData(envelope));
    } catch {
      return [];
    }
  },

  async warehouses(): Promise<WarehouseOption[]> {
    try {
      const envelope = await apiGet("/inventory/warehouses");
      return asArray(unwrapData(envelope));
    } catch {
      return [];
    }
  },
};

export function labelCompany(c: CompanyOption): string {
  return c.name || c.legal_name || c.code || c.company_id;
}

export function labelVariant(v: VariantOption): string {
  return v.sku ? `${v.sku} (${v.product_variant_id.slice(0, 8)}…)` : v.product_variant_id;
}

export function labelWarehouse(w: WarehouseOption): string {
  return w.name || w.code || w.warehouse_id;
}
