"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownAZ, ArrowUpAZ, Hash, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  productCatalogService,
  type ProductAttributeDto,
  type TemplateMatrixLine,
} from "../services/product-catalog-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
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

type SortMode = "newest" | "name_asc" | "name_desc" | "values";

function codeFromName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  const ascii = t.replace(/[^\w\u0600-\u06FF\s-]/g, "").replace(/\s+/g, "_").slice(0, 32);
  return ascii || `A_${Date.now().toString(36)}`;
}

function createdTs(a: ProductAttributeDto): number {
  if (!a.created_at) return 0;
  const t = Date.parse(a.created_at);
  return Number.isFinite(t) ? t : 0;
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
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [localOrder, setLocalOrder] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [attrs, mx] = await Promise.all([
        productCatalogService.listAttributes(),
        productCatalogService.getTemplateMatrix(templateId).catch(() => [] as TemplateMatrixLine[]),
      ]);
      setCatalog(attrs);
      const sel: Record<string, string[]> = {};
      for (const line of mx) sel[line.product_attribute_id] = line.selected_value_ids ?? [];
      setSelected(sel);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری ویژگی‌ها ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onProductRows = useMemo(() => {
    let rows = catalog.filter((a) => a.product_attribute_id in selected);
    const orderIndex = (id: string) => {
      const i = localOrder.indexOf(id);
      return i === -1 ? 9999 : i;
    };
    rows = [...rows].sort((a, b) => {
      if (sortMode === "name_asc") return a.name.localeCompare(b.name, "fa");
      if (sortMode === "name_desc") return b.name.localeCompare(a.name, "fa");
      if (sortMode === "values") {
        const ca = (a.values ?? []).length;
        const cb = (b.values ?? []).length;
        if (cb !== ca) return cb - ca;
        return a.name.localeCompare(b.name, "fa");
      }
      const la = orderIndex(a.product_attribute_id);
      const lb = orderIndex(b.product_attribute_id);
      if (la !== lb && (la < 9999 || lb < 9999)) return la - lb;
      return createdTs(b) - createdTs(a);
    });
    return rows;
  }, [catalog, selected, sortMode, localOrder]);

  const unused = useMemo(
    () => catalog.filter((a) => !(a.product_attribute_id in selected)),
    [catalog, selected]
  );

  const comboCount = useMemo(() => {
    const sizes = Object.values(selected).map((ids) => ids.length).filter((n) => n > 0);
    if (sizes.length === 0) return 0;
    return sizes.reduce((a, b) => a * b, 1);
  }, [selected]);

  const enableAttr = (attr: ProductAttributeDto) => {
    const id = attr.product_attribute_id;
    setSelected((prev) => {
      if (id in prev) return prev;
      const all = (attr.values ?? []).map((v) => v.product_attribute_value_id);
      return { ...prev, [id]: all };
    });
  };

  const removeFromProduct = (attrId: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      delete next[attrId];
      return next;
    });
  };

  const toggleValue = (attrId: string, valueId: string) => {
    setSelected((prev) => {
      if (!(attrId in prev)) return { ...prev, [attrId]: [valueId] };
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
      const created = await productCatalogService.createAttribute({
        code: codeFromName(name).toUpperCase(),
        name,
      });
      setNewAttrName("");
      const attrs = await productCatalogService.listAttributes();
      setCatalog(attrs);
      const id = created.product_attribute_id || attrs.find((a) => a.name === name)?.product_attribute_id;
      if (id) {
        setSelected((prev) => ({ ...prev, [id]: prev[id] ?? [] }));
        setLocalOrder((o) => [id, ...o.filter((x) => x !== id)]);
        setSortMode("newest");
      }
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
    setBusyKey(`v-${attrId}`);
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

  const deleteAttr = async (attrId: string, name: string) => {
    if (!window.confirm(`ویژگی «${name}» حذف شود؟`)) return;
    setBusyKey(`del-a-${attrId}`);
    try {
      await productCatalogService.deleteAttribute(attrId);
      setSelected((prev) => {
        const next = { ...prev };
        delete next[attrId];
        return next;
      });
      setLocalOrder((o) => o.filter((x) => x !== attrId));
      setCatalog((c) => c.filter((a) => a.product_attribute_id !== attrId));
      toast.success("ویژگی حذف شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف مجاز نیست.");
    } finally {
      setBusyKey(null);
    }
  };

  const deleteValue = async (attrId: string, valueId: string, name: string) => {
    if (!window.confirm(`مقدار «${name}» حذف شود؟`)) return;
    setBusyKey(`del-v-${valueId}`);
    try {
      await productCatalogService.deleteAttributeValue(attrId, valueId);
      setSelected((prev) => ({
        ...prev,
        [attrId]: (prev[attrId] ?? []).filter((id) => id !== valueId),
      }));
      setCatalog((c) =>
        c.map((a) =>
          a.product_attribute_id !== attrId
            ? a
            : { ...a, values: (a.values ?? []).filter((v) => v.product_attribute_value_id !== valueId) }
        )
      );
      toast.success("مقدار حذف شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف مجاز نیست.");
    } finally {
      setBusyKey(null);
    }
  };

  const generate = async () => {
    const attributes = Object.entries(selected)
      .filter(([, ids]) => ids.length > 0)
      .map(([product_attribute_id, value_ids]) => ({ product_attribute_id, value_ids }));
    if (attributes.length === 0) {
      toast.error("حداقل یک مقدار را روشن کنید.");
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-3">
        <Input
          className="h-9 min-w-[160px] max-w-xs flex-1"
          placeholder="نام ویژگی جدید"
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
          {creatingAttr ? <Loader2 className="h-4 w-4 animate-spin" /> : (<><Plus className="ml-1 h-4 w-4" />ویژگی جدید</>)}
        </Button>
        {unused.length > 0 ? (
          <Select onValueChange={(id) => {
            const attr = catalog.find((a) => a.product_attribute_id === id);
            if (attr) enableAttr(attr);
          }}>
            <SelectTrigger className="h-9 w-[160px] text-xs">
              <SelectValue placeholder="افزودن موجود…" />
            </SelectTrigger>
            <SelectContent>
              {unused.map((a) => (
                <SelectItem key={a.product_attribute_id} value={a.product_attribute_id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className="mr-auto flex items-center gap-1">
          <Button type="button" size="sm" variant={sortMode === "newest" ? "secondary" : "ghost"} className="h-8 px-2 text-xs" onClick={() => setSortMode("newest")}>جدیدترین</Button>
          <Button type="button" size="icon" variant={sortMode === "name_asc" ? "secondary" : "ghost"} className="h-8 w-8" title="نام صعودی" onClick={() => setSortMode("name_asc")}><ArrowDownAZ className="h-3.5 w-3.5" /></Button>
          <Button type="button" size="icon" variant={sortMode === "name_desc" ? "secondary" : "ghost"} className="h-8 w-8" title="نام نزولی" onClick={() => setSortMode("name_desc")}><ArrowUpAZ className="h-3.5 w-3.5" /></Button>
          <Button type="button" size="icon" variant={sortMode === "values" ? "secondary" : "ghost"} className="h-8 w-8" title="تعداد مقدار" onClick={() => setSortMode("values")}><Hash className="h-3.5 w-3.5" /></Button>
        </div>
      </div>

      {onProductRows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">ویژگی‌ای روی این محصول نیست — از بالا بسازید یا «افزودن موجود».</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/70">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[130px] text-right">ویژگی</TableHead>
                <TableHead className="text-right">مقادیر</TableHead>
                <TableHead className="w-[180px] text-right">مقدار جدید</TableHead>
                <TableHead className="w-[72px] text-center">حذف</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {onProductRows.map((attr) => {
                const id = attr.product_attribute_id;
                const chosen = new Set(selected[id] ?? []);
                const vals = attr.values ?? [];
                return (
                  <TableRow key={id}>
                    <TableCell className="align-middle font-medium">
                      <div className="flex flex-col gap-0.5">
                        <span>{attr.name}</span>
                        <button type="button" className="w-fit text-[10px] text-muted-foreground hover:text-foreground" onClick={() => removeFromProduct(id)}>برداشتن از محصول</button>
                      </div>
                    </TableCell>
                    <TableCell className="align-middle">
                      {vals.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {vals.map((v) => {
                            const active = chosen.has(v.product_attribute_value_id);
                            return (
                              <span key={v.product_attribute_value_id} className="inline-flex items-center gap-0.5">
                                <button type="button" onClick={() => toggleValue(id, v.product_attribute_value_id)} className={cn("rounded-md border px-2 py-0.5 text-xs transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/50")}>{v.name}</button>
                                <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-destructive" title="حذف مقدار" disabled={busyKey === `del-v-${v.product_attribute_value_id}`} onClick={() => void deleteValue(id, v.product_attribute_value_id, v.name)}><Trash2 className="h-3 w-3" /></button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="align-middle">
                      <div className="flex items-center gap-1">
                        <Input className="h-8 text-xs" placeholder="مقدار" value={draftByAttr[id] ?? ""} onChange={(e) => setDraftByAttr((d) => ({ ...d, [id]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addValue(id); } }} />
                        <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" disabled={busyKey === `v-${id}`} onClick={() => void addValue(id)}>{busyKey === `v-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}</Button>
                      </div>
                    </TableCell>
                    <TableCell className="align-middle text-center">
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" disabled={busyKey === `del-a-${id}`} onClick={() => void deleteAttr(id, attr.name)}>{busyKey === `del-a-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}</Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-background/95 py-3 backdrop-blur">
        <p className="text-xs text-muted-foreground">{comboCount > 0 ? `${toFaDigits(String(comboCount))} ترکیب از مقادیر روشن` : "مقادیر را روشن کنید."}</p>
        <Button type="button" size="sm" className="gap-1" disabled={generating || comboCount === 0} onClick={() => void generate()}>{generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}تولید واحدهای فروش{comboCount > 0 ? ` (${toFaDigits(String(comboCount))})` : ""}</Button>
      </div>
    </div>
  );
}
