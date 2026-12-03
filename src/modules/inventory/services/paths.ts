/** Backend maps Inventory → /api/v1/inventory (relative to API base). */
export const INVENTORY_BASE = "/inventory";

export const inventoryPaths = {
  warehouses: `${INVENTORY_BASE}/warehouses`,
  warehouse: (id: string) => `${INVENTORY_BASE}/warehouses/${id}`,
  locations: `${INVENTORY_BASE}/locations`,
  warehouseLocations: (warehouseId: string) =>
    `${INVENTORY_BASE}/warehouses/${warehouseId}/locations`,
  stockBalances: `${INVENTORY_BASE}/stock-balances`,
  movements: `${INVENTORY_BASE}/movements`,
} as const;
