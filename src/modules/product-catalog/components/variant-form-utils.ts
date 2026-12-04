/** SKU / barcode suggestion helpers for product variants */
import type { ProductTemplateDto, ProductVariantDto } from "../types";

export type VariantForm = {
  sku: string;
  barcode: string;
  nameOverride: string;
  isActive: boolean;
  isStockable: boolean;
  valuationMethod: string;
  requiresBatch: boolean;
  requiresSerial: boolean;
  weightNet: string;
  weightGross: string;
  weightUom: string;
};

export const VALUATION_OPTIONS = [
  { value: "1", label: "FIFO (اولین ورود)" },
  { value: "2", label: "میانگین موزون" },
  { value: "3", label: "بهای استاندارد" },
] as const;

export function sanitizeCode(raw: string): string {
  return (
    (raw || "SKU")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "SKU"
  );
}

export function suggestSku(templateCode: string, existing: ProductVariantDto[]): string {
  const base = sanitizeCode(templateCode);
  const used = new Set(existing.map((r) => r.sku.toUpperCase()));
  for (let i = 1; i <= 9999; i++) {
    const candidate = `${base}-${String(i).padStart(3, "0")}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36).toUpperCase()}`;
}

function ean13Checksum(digits12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(digits12[i] || 0);
    sum += i % 2 === 0 ? n : n * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

export function suggestBarcode(sku: string, existing: ProductVariantDto[]): string {
  const used = new Set((existing.map((r) => r.barcode).filter(Boolean) as string[]));
  let seed = 0;
  for (let i = 0; i < sku.length; i++) seed = (seed * 31 + sku.charCodeAt(i)) >>> 0;
  for (let n = 0; n < 500; n++) {
    const body = String(200000000000 + ((seed + n) % 10000000000)).slice(0, 12);
    const code = body + ean13Checksum(body);
    if (!used.has(code)) return code;
  }
  return `2${Date.now().toString().slice(-11)}`;
}

export function defaultsFromTemplate(
  template: ProductTemplateDto,
  existing: ProductVariantDto[]
): VariantForm {
  const sku = suggestSku(template.code || template.name || "SKU", existing);
  return {
    sku,
    barcode: suggestBarcode(sku, existing),
    nameOverride: template.name || "",
    isActive: true,
    isStockable: template.is_stockable !== false,
    valuationMethod: template.is_stockable === false ? "" : "2",
    requiresBatch: false,
    requiresSerial: false,
    weightNet: "",
    weightGross: "",
    weightUom: "KG",
  };
}

export const emptyVariant = (): VariantForm => ({
  sku: "",
  barcode: "",
  nameOverride: "",
  isActive: true,
  isStockable: true,
  valuationMethod: "2",
  requiresBatch: false,
  requiresSerial: false,
  weightNet: "",
  weightGross: "",
  weightUom: "KG",
});
