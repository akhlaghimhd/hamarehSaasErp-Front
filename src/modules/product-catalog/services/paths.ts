export const productCatalogPaths = {
  templates: "/api/v1/product-catalog/templates",
  template: (id: string) => `/api/v1/product-catalog/templates/${id}`,
  variants: "/api/v1/product-catalog/variants",
  templateVariants: (templateId: string) =>
    `/api/v1/product-catalog/templates/${templateId}/variants`,
  categories: "/api/v1/product-catalog/categories",
} as const;
