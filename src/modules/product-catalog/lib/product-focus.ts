/**
 * Product template detail navigation — no DB ids in the URL.
 * Path stays `/dashboard/product-catalog/detail`; selection in sessionStorage.
 */

const FOCUS_ID_KEY = "productCatalog.focus.templateId";

export const PRODUCT_DETAIL_HREF = "/dashboard/product-catalog/detail";
export const PRODUCT_LIST_HREF = "/dashboard/product-catalog";

function canUseSession(): boolean {
  return typeof window !== "undefined" && typeof sessionStorage !== "undefined";
}

export function setProductFocus(templateId: string): void {
  if (!canUseSession()) return;
  const id = templateId.trim();
  if (!id) return;
  sessionStorage.setItem(FOCUS_ID_KEY, id);
}

export function getProductFocusId(): string | null {
  if (!canUseSession()) return null;
  const id = sessionStorage.getItem(FOCUS_ID_KEY)?.trim() ?? "";
  return id || null;
}

export function clearProductFocus(): void {
  if (!canUseSession()) return;
  sessionStorage.removeItem(FOCUS_ID_KEY);
}
