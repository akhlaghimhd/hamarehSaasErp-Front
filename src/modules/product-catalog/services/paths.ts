/** Backend ModuleServiceProvider maps ProductCatalog → /api/v1/product-catalog */
export const PRODUCT_CATALOG_BASE = "/product-catalog";

export const productCatalogPaths = {
  templates: `${PRODUCT_CATALOG_BASE}/templates`,
  template: (id: string) => `${PRODUCT_CATALOG_BASE}/templates/${id}`,
  variants: `${PRODUCT_CATALOG_BASE}/variants`,
  variant: (id: string) => `${PRODUCT_CATALOG_BASE}/variants/${id}`,
  variantRestore: (id: string) => `${PRODUCT_CATALOG_BASE}/variants/${id}/restore`,
  variantForce: (id: string) => `${PRODUCT_CATALOG_BASE}/variants/${id}/force`,
  templateVariants: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/variants`,
  categories: `${PRODUCT_CATALOG_BASE}/categories`,
  attributes: `${PRODUCT_CATALOG_BASE}/attributes`,
  attributeValues: (attributeId: string) =>
    `${PRODUCT_CATALOG_BASE}/attributes/${attributeId}/values`,
  attribute: (attributeId: string) =>
    `${PRODUCT_CATALOG_BASE}/attributes/${attributeId}`,
  attributeValue: (attributeId: string, valueId: string) =>
    `${PRODUCT_CATALOG_BASE}/attributes/${attributeId}/values/${valueId}`,
  templateMatrix: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/attribute-matrix`,
  generateVariants: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/generate-variants`,
  variantImages: (variantId: string) =>
    `${PRODUCT_CATALOG_BASE}/variants/${variantId}/images`,
  variantImagePrimary: (imageId: string) =>
    `${PRODUCT_CATALOG_BASE}/variant-images/${imageId}/primary`,
  variantImage: (imageId: string) =>
    `${PRODUCT_CATALOG_BASE}/variant-images/${imageId}`,
  attributeRestore: (attributeId: string) =>
    `${PRODUCT_CATALOG_BASE}/attributes/${attributeId}/restore`,
  attributeForce: (attributeId: string) =>
    `${PRODUCT_CATALOG_BASE}/attributes/${attributeId}/force`,
} as const;
