/**
 * Product kind drives progressive form defaults (flags + fulfillment).
 * Maps to W0 boolean columns on product_templates — no extra DB column yet.
 */
export type ProductKind =
  | "physical"
  | "service"
  | "digital"
  | "subscription"
  | "bundle";

export const PRODUCT_KIND_OPTIONS: {
  value: ProductKind;
  label: string;
  hint: string;
}[] = [
  {
    value: "physical",
    label: "کالای فیزیکی",
    hint: "انبار، خرید، فروش، ارسال",
  },
  {
    value: "service",
    label: "خدمت",
    hint: "بدون موجودی فیزیکی؛ واحد ساعت/پروژه",
  },
  {
    value: "digital",
    label: "دیجیتال / لایسنس",
    hint: "نرم‌افزار، فایل، لایسنس",
  },
  {
    value: "subscription",
    label: "اشتراک",
    hint: "دوره‌ای؛ صورت‌حساب تکرارشونده",
  },
  {
    value: "bundle",
    label: "بسته ترکیبی",
    hint: "چند جزء فیزیکی/خدمت/دیجیتال",
  },
];

export type KindDefaults = {
  isStockable: boolean;
  isSellable: boolean;
  isPurchasable: boolean;
  isManufacturable: boolean;
  isService: boolean;
  isDigital: boolean;
  isLicense: boolean;
  isSubscription: boolean;
  isBundle: boolean;
  fulfillment: number;
  baseUom: string;
};

export function defaultsForKind(kind: ProductKind): KindDefaults {
  switch (kind) {
    case "service":
      return {
        isStockable: false,
        isSellable: true,
        isPurchasable: false,
        isManufacturable: false,
        isService: true,
        isDigital: false,
        isLicense: false,
        isSubscription: false,
        isBundle: false,
        fulfillment: 2,
        baseUom: "HR",
      };
    case "digital":
      return {
        isStockable: false,
        isSellable: true,
        isPurchasable: false,
        isManufacturable: false,
        isService: false,
        isDigital: true,
        isLicense: true,
        isSubscription: false,
        isBundle: false,
        fulfillment: 3,
        baseUom: "EA",
      };
    case "subscription":
      return {
        isStockable: false,
        isSellable: true,
        isPurchasable: false,
        isManufacturable: false,
        isService: true,
        isDigital: true,
        isLicense: false,
        isSubscription: true,
        isBundle: false,
        fulfillment: 4,
        baseUom: "MO",
      };
    case "bundle":
      return {
        isStockable: false,
        isSellable: true,
        isPurchasable: false,
        isManufacturable: false,
        isService: false,
        isDigital: false,
        isLicense: false,
        isSubscription: false,
        isBundle: true,
        fulfillment: 5,
        baseUom: "EA",
      };
    case "physical":
    default:
      return {
        isStockable: true,
        isSellable: true,
        isPurchasable: true,
        isManufacturable: false,
        isService: false,
        isDigital: false,
        isLicense: false,
        isSubscription: false,
        isBundle: false,
        fulfillment: 1,
        baseUom: "EA",
      };
  }
}

/** Infer kind from existing template flags (best-effort). */
export function inferKind(row: {
  is_bundle?: boolean;
  is_subscription?: boolean;
  is_license?: boolean;
  is_digital?: boolean;
  is_service?: boolean;
  is_stockable?: boolean;
}): ProductKind {
  if (row.is_bundle) return "bundle";
  if (row.is_subscription) return "subscription";
  if (row.is_license || row.is_digital) return "digital";
  if (row.is_service && row.is_stockable === false) return "service";
  return "physical";
}
