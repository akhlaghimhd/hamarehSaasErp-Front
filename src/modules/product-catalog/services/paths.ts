/** Backend ModuleServiceProvider maps ProductCatalog → /api/v1/product-catalog */
export const PRODUCT_CATALOG_BASE = "/product-catalog";

export const productCatalogPaths = {
  templates: `${PRODUCT_CATALOG_BASE}/templates`,
  template: (id: string) => `${PRODUCT_CATALOG_BASE}/templates/${id}`,
  variants: `${PRODUCT_CATALOG_BASE}/variants`,
  variant: (id: string) => `${PRODUCT_CATALOG_BASE}/variants/${id}`,
  templateVariants: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/variants`,
  categories: `${PRODUCT_CATALOG_BASE}/categories`,
} as const;
