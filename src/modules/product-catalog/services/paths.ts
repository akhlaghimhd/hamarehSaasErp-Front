/** Backend ModuleServiceProvider maps ProductCatalog → /api/v1/product-catalog
 *  Paths are relative to NEXT_PUBLIC_API_BASE_URL (already ends with /api/v1).
 */
export const PRODUCT_CATALOG_BASE = "/product-catalog";

export const productCatalogPaths = {
  templates: `${PRODUCT_CATALOG_BASE}/templates`,
  template: (id: string) => `${PRODUCT_CATALOG_BASE}/templates/${id}`,
  variants: `${PRODUCT_CATALOG_BASE}/variants`,
  templateVariants: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/variants`,
  categories: `${PRODUCT_CATALOG_BASE}/categories`,
} as const;
