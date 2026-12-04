/** SKU / barcode suggestion + form shape for product variants */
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
  lengthVal: string;
  widthVal: string;
  heightVal: string;
  dimensionUom: string;
  minOrderQty: string;
  orderMultiple: string;
  notes: string;
  imageUrl: string;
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
    lengthVal: "",
    widthVal: "",
    heightVal: "",
    dimensionUom: "CM",
    minOrderQty: "",
    orderMultiple: "",
    notes: "",
    imageUrl: "",
  };
}

export function formFromVariant(v: ProductVariantDto, template: ProductTemplateDto): VariantForm {
  return {
    sku: v.sku,
    barcode: v.barcode ?? "",
    nameOverride: v.name_override ?? "",
    isActive: v.is_active !== false,
    isStockable: v.is_stockable ?? template.is_stockable !== false,
    valuationMethod: v.valuation_method != null ? String(v.valuation_method) : "",
    requiresBatch: !!v.requires_batch,
    requiresSerial: !!v.requires_serial,
    weightNet: v.weight_net != null ? String(v.weight_net) : "",
    weightGross: v.weight_gross != null ? String(v.weight_gross) : "",
    weightUom: v.weight_uom_code ?? "KG",
    lengthVal: v.length_val != null ? String(v.length_val) : "",
    widthVal: v.width_val != null ? String(v.width_val) : "",
    heightVal: v.height_val != null ? String(v.height_val) : "",
    dimensionUom: v.dimension_uom_code ?? "CM",
    minOrderQty: v.min_order_qty != null ? String(v.min_order_qty) : "",
    orderMultiple: v.order_multiple != null ? String(v.order_multiple) : "",
    notes: v.notes ?? "",
    imageUrl: v.image_url ?? "",
  };
}

export function emptyVariant(): VariantForm {
  return defaultsFromTemplate({ product_template_id: "", code: "SKU", name: "" }, []);
}

export function numOrNull(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formToPayload(form: VariantForm) {
  return {
    sku: form.sku.trim(),
    barcode: form.barcode.trim() || undefined,
    name_override: form.nameOverride.trim() || undefined,
    is_active: form.isActive,
    is_stockable: form.isStockable,
    valuation_method: form.valuationMethod ? Number(form.valuationMethod) : null,
    requires_batch: form.requiresBatch,
    requires_serial: form.requiresSerial,
    weight_net: numOrNull(form.weightNet),
    weight_gross: numOrNull(form.weightGross),
    weight_uom_code: form.weightUom.trim() || null,
    length_val: numOrNull(form.lengthVal),
    width_val: numOrNull(form.widthVal),
    height_val: numOrNull(form.heightVal),
    dimension_uom_code: form.dimensionUom.trim() || null,
    min_order_qty: numOrNull(form.minOrderQty),
    order_multiple: numOrNull(form.orderMultiple),
    notes: form.notes.trim() || null,
    image_url: form.imageUrl.trim() || null,
  };
}
