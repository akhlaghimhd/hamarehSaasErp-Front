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
  // Additive links (backend settled APIs) — do not remove legacy paths above
  manufacturingSummary: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/manufacturing-summary`,
  bomVersions: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/bom-versions`,
  productionOrders: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/production-orders`,
  pricingSummary: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/pricing-summary`,
  priceLines: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/price-lines`,
  quantityBreaks: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/quantity-breaks`,
  approvalStatuses: `${PRODUCT_CATALOG_BASE}/approval-statuses`,
  requestApproval: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/request-approval`,
  approveTemplate: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/approve`,
  rejectTemplate: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/reject`,
  companyScopes: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/company-scopes`,
  companyOverlays: (variantId: string) =>
    `${PRODUCT_CATALOG_BASE}/variants/${variantId}/company-overlays`,
  companyOverlay: (variantId: string, companyId: string) =>
    `${PRODUCT_CATALOG_BASE}/variants/${variantId}/company-overlays/${companyId}`,
  effectiveCodes: (variantId: string) =>
    `${PRODUCT_CATALOG_BASE}/variants/${variantId}/effective-codes`,
  bundleComponents: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/bundle-components`,
  bundleExpand: (templateId: string) =>
    `${PRODUCT_CATALOG_BASE}/templates/${templateId}/bundle-expand`,
} as const;
