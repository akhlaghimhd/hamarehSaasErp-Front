export const PRICING_BASE = "/pricing";

export const pricingPaths = {
  priceLists: `${PRICING_BASE}/price-lists`,
  priceListItems: (id: string) => `${PRICING_BASE}/price-lists/${id}/items`,
  resolve: `${PRICING_BASE}/resolve`,
} as const;
