"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  productCatalogService,
  type ProductAttributeDto,
  type TemplateMatrixLine,
} from "../services/product-catalog-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { cn, toFaDigits } from "@/shared/lib/utils";

type Props = {
  templateId: string;
  onGenerated?: () => void;
};

/** کد فنی از نام — کاربر فقط نام می‌بیند. */
function codeFromName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  const ascii = t
    .replace(/[^\w\u0600-\u06FF\s-]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 32);
  return ascii || `A_${Date.now().toString(36)}`;
}

export function AttributeMatrixPanel({ templateId, onGenerated }: Props) {
  const [catalog, setCatalog] = useState<ProductAttributeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAttrId, setBusyAttrId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [draftValue, setDraftValue] = useState<Record<string, string>>({});
  const [newAttrName, setNewAttrName] = useState("");
  const [creatingAttr, setCreatingAttr] = useState(false);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const [attrs, mx] = await Promise.all([
          productCatalogService.listAttributes(),
          productCatalogService
            .getTemplateMatrix(templateId)
            .catch(() => [] as TemplateMatrixLine[]),
        ]);
        setCatalog(attrs);
        const sel: Record<string, string[]> = {};
        for (const line of mx) {
          sel[line.product_attribute_id] = line.selected_value_ids ?? [];
        }
        setSelected((prev) => {
          const next = { ...sel };
          for (const [k, v] of Object.entries(prev)) {
            if (!(k in next) && v.length > 0) next[k] = v;
          }
          return next;
        });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "بارگذاری ویژگی‌ها ناموفق بود.");
      } finally {
        setLoading(false);
      }
    },
    [templateId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const activeAttrs = useMemo(() => {
    return catalog.filter((a) => a.product_attribute_id in selected);
  }, [catalog, selected]);

  const comboCount = useMemo(() => {
    const sizes = activeAttrs
      .map((a) => (selected[a.product_attribute_id] ?? []).length)
      .filter((n) => n > 0);
    if (sizes.length === 0) return 0;
    return sizes.reduce((a, b) => a * b, 1);
  }, [activeAttrs, selected]);

  const toggleValue = (attrId: string, valueId: string) => {
    setSelected((prev) => {
      if (!(attrId in prev)) return prev;
      const cur = new Set(prev[attrId] ?? []);
      if (cur.has(valueId)) cur.delete(valueId);
      else cur.add(valueId);
      return { ...prev, [attrId]: Array.from(cur) };
    });
  };

  const enableAttr = (attrId: string) => {
    setSelected((prev) => {
      if (attrId in prev) return prev;
      const attr = catalog.find((a) => a.product_attribute_id === attrId);
      const allIds = (attr?.values ?? []).map((v) => v.product_attribute_value_id);
      return { ...prev, [attrId]: allIds };
    });
  };

  const disableAttr = (attrId: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      delete next[attrId];
      return next;
    });
  };

  const createAttr = async () => {
    const name = newAttrName.trim();
    if (!name) {
      toast.error("نام ویژگی را بنویسید.");
      return;
    }
    setCreatingAttr(true);
    try {
      await productCatalogService.createAttribute({
        code: codeFromName(name).toUpperCase(),
        name,
      });
      setNewAttrName("");
      const attrs = await productCatalogService.listAttributes();
      setCatalog(attrs);
      const id = attrs.find((a) => a.name === name)?.product_attribute_id;
      if (id) setSelected((prev) => ({ ...prev, [id]: [] }));
      toast.success(`ویژگی «${name}» اضافه شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد ویژگی ناموفق بود.");
    } finally {
      setCreatingAttr(false);
    }
  };

  const addValueUnderAttr = async (attrId: string) => {
    const name = (draftValue[attrId] ?? "").trim();
    if (!name) {
      toast.error("نام مقدار را بنویسید.");
      return;
    }
    setBusyAttrId(attrId);
    try {
      const created = await productCatalogService.createAttributeValue(attrId, {
        code: codeFromName(name).toUpperCase(),
        name,
      });
      setDraftValue((d) => ({ ...d, [attrId]: "" }));
      const attrs = await productCatalogService.listAttributes();
      setCatalog(attrs);
      const vid =
        (created as { product_attribute_value_id?: string })?.product_attribute_value_id;
      setSelected((prev) => {
        if (!(attrId in prev)) return prev;
        const ids = [...(prev[attrId] ?? [])];
        if (vid && !ids.includes(vid)) ids.push(vid);
        // fallback: match by name on refreshed catalog
        if (!vid) {
          const attr = attrs.find((a) => a.product_attribute_id === attrId);
          const found = attr?.values?.find((v) => v.name === name);
          if (found && !ids.includes(found.product_attribute_value_id)) {
            ids.push(found.product_attribute_value_id);
          }
        }
        return { ...prev, [attrId]: ids };
      });
      toast.success(`«${name}» اضافه شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "افزودن مقدار ناموفق بود.");
    } finally {
      setBusyAttrId(null);
    }
  };

  const saveAndGenerate = async () => {
    const attributes = Object.entries(selected)
      .filter(([, ids]) => ids.length > 0)
      .map(([product_attribute_id, value_ids]) => ({
        product_attribute_id,
        value_ids,
      }));
    if (attributes.length === 0) {
      toast.error("حداقل یک ویژگی با حداقل یک مقدار انتخاب‌شده لازم است.");
      return;
    }
    setGenerating(true);
    setSaving(true);
    try {
      await productCatalogService.setTemplateMatrix(templateId, attributes);
      const res = await productCatalogService.generateVariants(templateId);
      toast.success(
        `${toFaDigits(String(res.created))} واحد فروش ساخته شد` +
          (res.skipped ? ` (${toFaDigits(String(res.skipped))} از قبل بود)` : "")
      );
      onGenerated?.();
      await load({ silent: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تولید واحد فروش ناموفق بود.");
    } finally {
      setGenerating(false);
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        در حال آماده‌سازی…
      </div>
    );
  }

  const unused = catalog.filter((a) => !(a.product_attribute_id in selected));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">ویژگی‌های این محصول</h3>
          <p className="text-xs text-muted-foreground">
            هر کارت یک بُعد است (مثلاً رنگ). مقادیر روشن در SKU می‌آیند.
          </p>
        </div>
        {comboCount > 0 ? (
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            {toFaDigits(String(comboCount))} ترکیب → واحد فروش
          </span>
        ) : null}
      </div>

      <div className="space-y-3">
        {activeAttrs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
            هنوز ویژگی‌ای به این محصول وصل نیست.
            <br />
            <span className="text-xs">از پایین یک ویژگی بسازید یا از لیست موجود اضافه کنید.</span>
          </div>
        ) : (
          activeAttrs.map((attr) => {
            const vals = attr.values ?? [];
            const chosen = new Set(selected[attr.product_attribute_id] ?? []);
            return (
              <section
                key={attr.product_attribute_id}
                className="rounded-xl border border-border bg-card shadow-sm"
              >
                <header className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
                  <h4 className="text-sm font-semibold">{attr.name}</h4>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => disableAttr(attr.product_attribute_id)}
                  >
                    حذف از این محصول
                  </button>
                </header>

                <div className="space-y-3 px-4 py-3">
                  {vals.length === 0 ? (
                    <p className="text-xs text-muted-foreground">هنوز مقداری ندارد — پایین اضافه کنید.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {vals.map((v) => {
                        const on = chosen.has(v.product_attribute_value_id);
                        return (
                          <button
                            key={v.product_attribute_value_id}
                            type="button"
                            onClick={() =>
                              toggleValue(attr.product_attribute_id, v.product_attribute_value_id)
                            }
                            className={cn(
                              "rounded-full border px-3 py-1.5 text-sm transition-colors",
                              on
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background text-muted-foreground hover:border-primary/40"
                            )}
                          >
                            {v.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t border-border/40 pt-3">
                    <Input
                      className="h-9 max-w-[220px]"
                      placeholder="مقدار جدید"
                      value={draftValue[attr.product_attribute_id] ?? ""}
                      onChange={(e) =>
                        setDraftValue((d) => ({
                          ...d,
                          [attr.product_attribute_id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void addValueUnderAttr(attr.product_attribute_id);
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busyAttrId === attr.product_attribute_id}
                      onClick={() => void addValueUnderAttr(attr.product_attribute_id)}
                    >
                      {busyAttrId === attr.product_attribute_id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Plus className="ml-1 h-4 w-4" />
                          افزودن مقدار
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </section>
            );
          })
        )}
      </div>

      <div className="rounded-xl border border-border/70 bg-muted/15 p-4">
        <p className="mb-3 text-xs font-medium text-foreground">افزودن ویژگی</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[180px] flex-1">
            <Input
              className="h-9"
              placeholder="نام ویژگی — مثلاً رنگ یا سایز"
              value={newAttrName}
              onChange={(e) => setNewAttrName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void createAttr();
                }
              }}
            />
          </div>
          <Button type="button" size="sm" disabled={creatingAttr} onClick={() => void createAttr()}>
            {creatingAttr ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Plus className="ml-1 h-4 w-4" />
                ساخت ویژگی
              </>
            )}
          </Button>
        </div>

        {unused.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">از قبل تعریف‌شده:</span>
            {unused.map((a) => (
              <Button
                key={a.product_attribute_id}
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => enableAttr(a.product_attribute_id)}
              >
                + {a.name}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
        <p className="text-xs text-muted-foreground">
          {comboCount > 0
            ? `با تولید، ${toFaDigits(String(comboCount))} واحد فروش از ترکیب مقادیر روشن ساخته می‌شود.`
            : "مقادیر را روی کارت‌ها روشن کنید تا بتوان SKU ساخت."}
        </p>
        <Button
          type="button"
          className="gap-1"
          disabled={generating || saving || comboCount === 0}
          onClick={() => void saveAndGenerate()}
        >
          {generating || saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          تولید واحدهای فروش
          {comboCount > 0 ? ` (${toFaDigits(String(comboCount))})` : ""}
        </Button>
      </div>
    </div>
  );
}
