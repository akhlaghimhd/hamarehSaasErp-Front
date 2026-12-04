"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import {
  productCatalogService,
  type ProductAttributeDto,
  type TemplateMatrixLine,
} from "../services/product-catalog-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { cn, toFaDigits } from "@/shared/lib/utils";

type Props = {
  templateId: string;
  onGenerated?: () => void;
};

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
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [draftByAttr, setDraftByAttr] = useState<Record<string, string>>({});
  const [newAttrName, setNewAttrName] = useState("");
  const [creatingAttr, setCreatingAttr] = useState(false);

  const refreshCatalog = useCallback(async () => {
    const [attrs, mx] = await Promise.all([
      productCatalogService.listAttributes(),
      productCatalogService
        .getTemplateMatrix(templateId)
        .catch(() => [] as TemplateMatrixLine[]),
    ]);
    setCatalog(attrs);
    setSelected((prev) => {
      const fromServer: Record<string, string[]> = {};
      for (const line of mx) {
        fromServer[line.product_attribute_id] = line.selected_value_ids ?? [];
      }
      const next = { ...fromServer };
      for (const [k, v] of Object.entries(prev)) {
        if (!(k in next)) next[k] = v;
      }
      return next;
    });
  }, [templateId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await refreshCatalog();
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : "بارگذاری ویژگی‌ها ناموفق بود.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshCatalog]);

  const rows = useMemo(() => {
    const onProduct = catalog.filter((a) => a.product_attribute_id in selected);
    const rest = catalog.filter((a) => !(a.product_attribute_id in selected));
    return [...onProduct, ...rest];
  }, [catalog, selected]);

  const comboCount = useMemo(() => {
    const sizes = Object.values(selected)
      .map((ids) => ids.length)
      .filter((n) => n > 0);
    if (sizes.length === 0) return 0;
    return sizes.reduce((a, b) => a * b, 1);
  }, [selected]);

  const isOnProduct = (attrId: string) => attrId in selected;

  const toggleOnProduct = (attr: ProductAttributeDto) => {
    const id = attr.product_attribute_id;
    setSelected((prev) => {
      if (id in prev) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      const all = (attr.values ?? []).map((v) => v.product_attribute_value_id);
      return { ...prev, [id]: all };
    });
  };

  const toggleValue = (attrId: string, valueId: string) => {
    setSelected((prev) => {
      if (!(attrId in prev)) {
        return { ...prev, [attrId]: [valueId] };
      }
      const set = new Set(prev[attrId]);
      if (set.has(valueId)) set.delete(valueId);
      else set.add(valueId);
      return { ...prev, [attrId]: Array.from(set) };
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
      if (id) setSelected((prev) => ({ ...prev, [id]: prev[id] ?? [] }));
      toast.success(`«${name}» ساخته شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد ویژگی ناموفق بود.");
    } finally {
      setCreatingAttr(false);
    }
  };

  const addValue = async (attrId: string) => {
    const name = (draftByAttr[attrId] ?? "").trim();
    if (!name) {
      toast.error("مقدار را بنویسید.");
      return;
    }
    setBusyKey(attrId);
    try {
      await productCatalogService.createAttributeValue(attrId, {
        code: codeFromName(name).toUpperCase(),
        name,
      });
      setDraftByAttr((d) => ({ ...d, [attrId]: "" }));
      const attrs = await productCatalogService.listAttributes();
      setCatalog(attrs);
      const attr = attrs.find((a) => a.product_attribute_id === attrId);
      const found = attr?.values?.find((v) => v.name === name);
      if (found) {
        setSelected((prev) => {
          const base = prev[attrId] ?? [];
          if (base.includes(found.product_attribute_value_id)) return prev;
          return { ...prev, [attrId]: [...base, found.product_attribute_value_id] };
        });
      }
      toast.success(`«${name}» اضافه شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "افزودن مقدار ناموفق بود.");
    } finally {
      setBusyKey(null);
    }
  };

  const generate = async () => {
    const attributes = Object.entries(selected)
      .filter(([, ids]) => ids.length > 0)
      .map(([product_attribute_id, value_ids]) => ({
        product_attribute_id,
        value_ids,
      }));
    if (attributes.length === 0) {
      toast.error("حداقل یک مقدار را برای ویژگی‌ها روشن کنید.");
      return;
    }
    setGenerating(true);
    try {
      await productCatalogService.setTemplateMatrix(templateId, attributes);
      const res = await productCatalogService.generateVariants(templateId);
      toast.success(
        `${toFaDigits(String(res.created))} واحد ساخته شد` +
          (res.skipped ? ` (${toFaDigits(String(res.skipped))} تکراری)` : "")
      );
      onGenerated?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تولید ناموفق بود.");
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        در حال آماده‌سازی…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-3">
        <Input
          className="h-9 min-w-[160px] max-w-xs flex-1"
          placeholder="نام ویژگی جدید (رنگ، سایز، …)"
          value={newAttrName}
          onChange={(e) => setNewAttrName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void createAttr();
            }
          }}
        />
        <Button type="button" size="sm" disabled={creatingAttr} onClick={() => void createAttr()}>
          {creatingAttr ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Plus className="ml-1 h-4 w-4" />
              ویژگی جدید
            </>
          )}
        </Button>
        {comboCount > 0 ? (
          <span className="mr-auto text-xs text-muted-foreground">
            {toFaDigits(String(comboCount))} ترکیب آماده تولید
          </span>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          هنوز ویژگی‌ای نیست — از بالا بسازید.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[140px] text-right">ویژگی</TableHead>
                <TableHead className="text-right">مقادیر</TableHead>
                <TableHead className="w-[200px] text-right">مقدار جدید</TableHead>
                <TableHead className="w-[100px] text-center">روی محصول</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((attr) => {
                const id = attr.product_attribute_id;
                const on = isOnProduct(id);
                const chosen = new Set(selected[id] ?? []);
                const vals = attr.values ?? [];
                return (
                  <TableRow key={id} className={cn(!on && "opacity-60")}>
                    <TableCell className="align-middle font-medium">{attr.name}</TableCell>
                    <TableCell className="align-middle">
                      {vals.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {vals.map((v) => {
                            const active = on && chosen.has(v.product_attribute_value_id);
                            return (
                              <button
                                key={v.product_attribute_value_id}
                                type="button"
                                disabled={!on}
                                onClick={() => toggleValue(id, v.product_attribute_value_id)}
                                className={cn(
                                  "rounded-md border px-2 py-0.5 text-xs transition-colors",
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background text-muted-foreground hover:border-primary/50",
                                  !on && "cursor-not-allowed"
                                )}
                              >
                                {v.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="align-middle">
                      <div className="flex items-center gap-1">
                        <Input
                          className="h-8 text-xs"
                          placeholder="مثلاً قرمز"
                          value={draftByAttr[id] ?? ""}
                          onChange={(e) =>
                            setDraftByAttr((d) => ({ ...d, [id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void addValue(id);
                            }
                          }}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 shrink-0"
                          disabled={busyKey === id}
                          onClick={() => void addValue(id)}
                        >
                          {busyKey === id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="align-middle text-center">
                      <button
                        type="button"
                        onClick={() => toggleOnProduct(attr)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                          on
                            ? "bg-primary/15 text-primary"
                            : "bg-muted text-muted-foreground hover:bg-muted/80"
                        )}
                      >
                        {on ? (
                          <>
                            فعال
                            <X className="h-3 w-3 opacity-60" />
                          </>
                        ) : (
                          "افزودن"
                        )}
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-background/95 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <p className="text-xs text-muted-foreground">
          {comboCount > 0
            ? `${toFaDigits(String(comboCount))} واحد فروش از ترکیب مقادیر فعال ساخته می‌شود.`
            : "ویژگی را فعال کنید و مقادیر را روشن کنید."}
        </p>
        <Button
          type="button"
          size="sm"
          className="gap-1"
          disabled={generating || comboCount === 0}
          onClick={() => void generate()}
        >
          {generating ? (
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
