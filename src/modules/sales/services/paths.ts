/** Backend ModuleServiceProvider: ProcurementSales → /api/v1/procurement-sales */
export const PROCUREMENT_SALES_BASE = "/procurement-sales";

export const salesPaths = {
  salesOrders: `${PROCUREMENT_SALES_BASE}/sales-orders`,
  salesOrder: (id: string) => `${PROCUREMENT_SALES_BASE}/sales-orders/${id}`,
  salesOrderConfirm: (id: string) =>
    `${PROCUREMENT_SALES_BASE}/sales-orders/${id}/confirm`,
} as const;
