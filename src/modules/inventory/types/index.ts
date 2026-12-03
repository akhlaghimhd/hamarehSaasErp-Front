export type WarehouseDto = {
  warehouse_id: string;
  company_id?: string;
  code: string;
  name: string;
  is_active?: boolean;
  branch_id?: string | null;
};

export type StockBalanceDto = {
  stock_balance_id?: string;
  warehouse_id: string;
  location_id?: string | null;
  product_variant_id: string;
  quantity_on_hand?: number | string;
  quantity_reserved?: number | string;
  quantity_available?: number | string;
};

export type CreateWarehousePayload = {
  company_id: string;
  code: string;
  name: string;
  is_active?: boolean;
};
