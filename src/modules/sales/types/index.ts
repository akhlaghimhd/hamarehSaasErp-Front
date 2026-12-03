export type SalesOrderLineInput = {
  product_variant_id: string;
  quantity: number;
  unit_price: number;
  uom_code?: string;
};

export type CreateSalesOrderPayload = {
  company_id: string;
  customer_id: string;
  currency_id: string;
  order_date?: string;
  items: SalesOrderLineInput[];
};

export type SalesOrderDto = {
  sales_order_id: string;
  company_id?: string;
  customer_id?: string;
  status?: number | string;
  order_date?: string;
};
