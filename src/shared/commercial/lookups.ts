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

const companiesCache: { at: number; rows: CompanyOption[] } = { at: 0, rows: [] };
const COMPANIES_TTL_MS = 60_000;

/** Best-effort unwrap of common list envelopes from Organization/Product/Inventory. */
export const commercialLookups = {
  async companies(force = false): Promise<CompanyOption[]> {
    if (!force && companiesCache.rows.length && Date.now() - companiesCache.at < COMPANIES_TTL_MS) {
      return companiesCache.rows;
    }
    try {
      const envelope = await apiGet("/organization/companies", { params: { light: true } });
      const data = unwrapData<unknown>(envelope);
      // some APIs return { data: [], meta } or nested
      let rows = asArray(
        data as CompanyOption[] | { data?: CompanyOption[] }
      );
      if (!rows.length && data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items)) {
        rows = (data as { items: CompanyOption[] }).items;
      }
      companiesCache.at = Date.now();
      companiesCache.rows = rows;
      return rows;
    } catch {
      return companiesCache.rows.length ? companiesCache.rows : [];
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
