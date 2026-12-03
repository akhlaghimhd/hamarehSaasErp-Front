export const MFG_BASE = "/manufacturing";

export const mfgPaths = {
  boms: `${MFG_BASE}/boms`,
  workCenters: `${MFG_BASE}/work-centers`,
  productionOrders: `${MFG_BASE}/production-orders`,
  release: (id: string) => `${MFG_BASE}/production-orders/${id}/release`,
  complete: (id: string) => `${MFG_BASE}/production-orders/${id}/complete`,
} as const;
