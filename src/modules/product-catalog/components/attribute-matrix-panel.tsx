"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  Hash,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { cn, toFaDigits } from "@/shared/lib/utils";

type Props = {
  templateId: string;
  onGenerated?: () => void;
};

type SortMode = "newest" | "name_asc" | "name_desc" | "values";

type PendingDelete =
  | { kind: "attr"; id: string; name: string }
  | { kind: "value"; attrId: string; valueId: string; name: string }
  | null;

function codeFromName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  const ascii = t
    .replace(/[^\w\u0600-\u06FF\s-]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 32);
  return ascii || `A_${Date.now().toString(36)}`;
}

function createdTs(a: ProductAttributeDto): number {
  if (!a.created_at) return 0;
  const t = Date.parse(a.created_at);
  return Number.isFinite(t) ? t : 0;
}

export function AttributeMatrixPanel({ templateId }: Props) {
  const [catalog, setCatalog] = useState<ProductAttributeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savingMatrix, setSavingMatrix] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [draftByAttr, setDraftByAttr] = useState<Record<string, string>>({});
  const [newAttrName, setNewAttrName] = useState("");
  const [creatingAttr, setCreatingAttr] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [localOrder, setLocalOrder] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);
  const [attrBucket, setAttrBucket] = useState<"active" | "trash">("active");
  const [forceAttr, setForceAttr] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [attrs, mx] = await Promise.all([
        productCatalogService.listAttributes({ onlyTrashed: attrBucket === "trash" }),
        productCatalogService
          .getTemplateMatrix(templateId)
          .catch(() => [] as TemplateMatrixLine[]),
      ]);
      setCatalog(attrs);
      if (attrBucket === "active") {
        const sel: Record<string, string[]> = {};
        for (const line of mx) {
          sel[line.product_attribute_id] = line.selected_value_ids ?? [];
        }
        setSelected(sel);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری ویژگی‌ها ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [templateId, attrBucket]);

  useEffect(() => {
    void load();
  }, [load]);

  const persistMatrix = useCallback(
    async (next: Record<string, string[]>, silent = false) => {
      const attributes = Object.entries(next)
        .filter(([, ids]) => ids.length > 0)
        .map(([product_attribute_id, value_ids]) => ({
          product_attribute_id,
          value_ids,
        }));
      setSavingMatrix(true);
      try {
        await productCatalogService.setTemplateMatrix(templateId, attributes);
        if (!silent) toast.success("ماتریس ویژگی ذخیره شد.");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "ذخیره ماتریس ناموفق بود.");
        throw e;
      } finally {
        setSavingMatrix(false);
      }
    },
    [templateId]
  );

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
    const sizes = Object.values(selected)
      .map((ids) => ids.length)
      .filter((n) => n > 0);
    if (sizes.length === 0) return 0;
    return sizes.reduce((a, b) => a * b, 1);
  }, [selected]);

  const enableAttr = async (attr: ProductAttributeDto) => {
    const id = attr.product_attribute_id;
    if (id in selected) return;
    const all = (attr.values ?? []).map((v) => v.product_attribute_value_id);
    const next = { ...selected, [id]: all };
    setSelected(next);
    try {
      await persistMatrix(next, true);
      toast.success(`«${attr.name}» به این محصول اضافه شد.`);
    } catch {
      setSelected(selected);
    }
  };

  const disableAttrOnProduct = async (attrId: string, name: string) => {
    const next = { ...selected };
    delete next[attrId];
    setSelected(next);
    try {
      await persistMatrix(next, true);
      toast.success(`«${name}» از این محصول جدا شد (در سیستم مانده).`);
    } catch {
      await load();
    }
  };

  const toggleValue = async (attrId: string, valueId: string) => {
    if (!(attrId in selected)) return;
    const set = new Set(selected[attrId]);
    if (set.has(valueId)) set.delete(valueId);
    else set.add(valueId);
    const next = { ...selected, [attrId]: Array.from(set) };
    setSelected(next);
    try {
      await persistMatrix(next, true);
    } catch {
      await load();
    }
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
      const id =
        created.product_attribute_id ||
        attrs.find((a) => a.name === name)?.product_attribute_id;
      if (id) {
        const next = { ...selected, [id]: selected[id] ?? [] };
        setSelected(next);
        setLocalOrder((o) => [id, ...o.filter((x) => x !== id)]);
        setSortMode("newest");
        await persistMatrix(next, true);
      }
      toast.success(`«${name}» ساخته و به محصول وصل شد.`);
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
        const base = selected[attrId] ?? [];
        if (!base.includes(found.product_attribute_value_id)) {
          const next = {
            ...selected,
            [attrId]: [...base, found.product_attribute_value_id],
          };
          setSelected(next);
          await persistMatrix(next, true);
        }
      }
      toast.success(`«${name}» اضافه شد.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "افزودن مقدار ناموفق بود.");
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "attr") {
        await productCatalogService.deleteAttribute(pendingDelete.id);
        const next = { ...selected };
        delete next[pendingDelete.id];
        setSelected(next);
        setLocalOrder((o) => o.filter((x) => x !== pendingDelete.id));
        setCatalog((c) => c.filter((a) => a.product_attribute_id !== pendingDelete.id));
        await persistMatrix(next, true);
        toast.success("ویژگی به سطل حذف منتقل شد.");
      } else {
        await productCatalogService.deleteAttributeValue(
          pendingDelete.attrId,
          pendingDelete.valueId
        );
        const next = {
          ...selected,
          [pendingDelete.attrId]: (selected[pendingDelete.attrId] ?? []).filter(
            (id) => id !== pendingDelete.valueId
          ),
        };
        setSelected(next);
        setCatalog((c) =>
          c.map((a) =>
            a.product_attribute_id !== pendingDelete.attrId
              ? a
              : {
                  ...a,
                  values: (a.values ?? []).filter(
                    (v) => v.product_attribute_value_id !== pendingDelete.valueId
                  ),
                }
          )
        );
        await persistMatrix(next, true);
        toast.success("مقدار حذف شد.");
      }
      setPendingDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف مجاز نیست.");
    } finally {
      setDeleting(false);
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg border border-border/70 bg-muted/20 p-0.5">
          <Button
            type="button"
            size="sm"
            variant={attrBucket === "active" ? "secondary" : "ghost"}
            className="h-8 px-3 text-xs"
            onClick={() => setAttrBucket("active")}
          >
            فعال
          </Button>
          <Button
            type="button"
            size="sm"
            variant={attrBucket === "trash" ? "secondary" : "ghost"}
            className="h-8 gap-1 px-3 text-xs"
            onClick={() => setAttrBucket("trash")}
          >
            <Trash2 className="h-3 w-3" />
            سطل حذف
          </Button>
        </div>
      </div>

      {attrBucket === "trash" ? (
        <div className="space-y-2">
          {catalog.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-4 py-10 text-center text-sm text-muted-foreground">
              سطل حذف ویژگی خالی است.
            </div>
          ) : (
            catalog.map((attr) => (
              <div
                key={attr.product_attribute_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">{attr.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{attr.code}</p>
                </div>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    disabled={busyKey === `rest-${attr.product_attribute_id}`}
                    onClick={() =>
                      void (async () => {
                        setBusyKey(`rest-${attr.product_attribute_id}`);
                        try {
                          await productCatalogService.restoreAttribute(attr.product_attribute_id);
                          toast.success("ویژگی بازیابی شد.");
                          await load();
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "بازیابی ناموفق بود.");
                        } finally {
                          setBusyKey(null);
                        }
                      })()
                    }
                  >
                    بازیابی
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-8 text-xs"
                    onClick={() => setForceAttr({ id: attr.product_attribute_id, name: attr.name })}
                  >
                    حذف دائم
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-border/70 bg-card px-2 py-1.5 shadow-sm">
              <Input
                className="h-9 border-0 bg-transparent shadow-none focus-visible:ring-0"
                placeholder="نام ویژگی جدید…"
                value={newAttrName}
                onChange={(e) => setNewAttrName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void createAttr();
                  }
                }}
              />
              <Button type="button" size="sm" className="shrink-0" disabled={creatingAttr} onClick={() => void createAttr()}>
                {creatingAttr ? <Loader2 className="h-4 w-4 animate-spin" /> : (<><Plus className="ml-1 h-4 w-4" />افزودن</>)}
              </Button>
            </div>

            {unused.length > 0 ? (
              <Select
                onValueChange={(id) => {
                  const attr = catalog.find((a) => a.product_attribute_id === id);
                  if (attr) void enableAttr(attr);
                }}
              >
                <SelectTrigger className="h-10 w-[150px] rounded-xl text-xs">
                  <SelectValue placeholder="از موجود…" />
                </SelectTrigger>
                <SelectContent>
                  {unused.map((a) => (
                    <SelectItem key={a.product_attribute_id} value={a.product_attribute_id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            <div className="flex items-center gap-0.5 rounded-xl border border-border/60 bg-muted/30 p-0.5">
              <Button type="button" size="sm" variant={sortMode === "newest" ? "secondary" : "ghost"} className="h-8 px-2.5 text-xs" onClick={() => setSortMode("newest")}>جدید</Button>
              <Button type="button" size="icon" variant={sortMode === "name_asc" ? "secondary" : "ghost"} className="h-8 w-8" onClick={() => setSortMode("name_asc")}><ArrowDownAZ className="h-3.5 w-3.5" /></Button>
              <Button type="button" size="icon" variant={sortMode === "name_desc" ? "secondary" : "ghost"} className="h-8 w-8" onClick={() => setSortMode("name_desc")}><ArrowUpAZ className="h-3.5 w-3.5" /></Button>
              <Button type="button" size="icon" variant={sortMode === "values" ? "secondary" : "ghost"} className="h-8 w-8" onClick={() => setSortMode("values")}><Hash className="h-3.5 w-3.5" /></Button>
            </div>

            {savingMatrix && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>

          {onProductRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-4 py-10 text-center">
              <p className="text-sm text-muted-foreground">هنوز ویژگی‌ای به این محصول وصل نیست.</p>
              <p className="mt-1 text-xs text-muted-foreground">بالا یک ویژگی بسازید یا از «از موجود» انتخاب کنید.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {onProductRows.map((attr) => {
                const id = attr.product_attribute_id;
                const chosen = new Set(selected[id] ?? []);
                const vals = attr.values ?? [];
                const activeCount = chosen.size;

                return (
                  <section
                    key={id}
                    className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-foreground">{attr.name}</h4>
                        <p className="text-[11px] text-muted-foreground">
                          {activeCount > 0
                            ? `${toFaDigits(String(activeCount))} مقدار برای SKU`
                            : "هیچ مقداری انتخاب نشده"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs text-muted-foreground hover:text-foreground"
                          disabled={savingMatrix}
                          title="فقط از این محصول جدا می‌شود؛ خود ویژگی در سیستم می‌ماند"
                          onClick={() => void disableAttrOnProduct(id, attr.name)}
                        >
                          جدا کردن از محصول
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          title="انتقال به سطل حذف"
                          onClick={() => setPendingDelete({ kind: "attr", id, name: attr.name })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {vals.map((v) => {
                        const active = chosen.has(v.product_attribute_value_id);
                        return (
                          <div key={v.product_attribute_value_id} className="group relative">
                            <button
                              type="button"
                              onClick={() => void toggleValue(id, v.product_attribute_value_id)}
                              className={cn(
                                "rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                                active
                                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                  : "border-border/80 bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-muted"
                              )}
                            >
                              {v.name}
                            </button>
                            <button
                              type="button"
                              className="absolute -left-1 -top-1 hidden h-5 w-5 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm group-hover:flex hover:text-destructive"
                              title="حذف مقدار"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDelete({
                                  kind: "value",
                                  attrId: id,
                                  valueId: v.product_attribute_value_id,
                                  name: v.name,
                                });
                              }}
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        );
                      })}

                      <div className="flex items-center gap-1 rounded-full border border-dashed border-border/70 bg-muted/20 px-2 py-0.5">
                        <Input
                          className="h-7 w-24 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
                          placeholder="مقدار…"
                          value={draftByAttr[id] ?? ""}
                          onChange={(e) => setDraftByAttr((d) => ({ ...d, [id]: e.target.value }))}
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
                          className="h-7 w-7"
                          disabled={busyKey === `v-${id}`}
                          onClick={() => void addValue(id)}
                        >
                          {busyKey === `v-${id}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {attrBucket === "active" && comboCount > 0 ? (
            <p className="text-xs text-muted-foreground">
              {toFaDigits(String(comboCount))} ترکیب آماده است — تولید واحد فروش از تب «واحدهای فروش».
            </p>
          ) : attrBucket === "active" ? (
            <p className="text-xs text-muted-foreground">
              مقادیر را روشن کنید. ساخت SKU در تب «واحدهای فروش» انجام می‌شود.
            </p>
          ) : null}
        </>
      )}

      <Dialog open={!!forceAttr} onOpenChange={(o) => !o && setForceAttr(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف دائم ویژگی؟</DialogTitle>
            <DialogDescription>
              ویژگی «{forceAttr?.name}» برای همیشه پاک می‌شود و قابل بازیابی نیست.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setForceAttr(null)}>
              انصراف
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() =>
                void (async () => {
                  if (!forceAttr) return;
                  setDeleting(true);
                  try {
                    await productCatalogService.forceDeleteAttribute(forceAttr.id);
                    toast.success("ویژگی برای همیشه حذف شد.");
                    setForceAttr(null);
                    await load();
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "حذف دائم ناموفق بود.");
                  } finally {
                    setDeleting(false);
                  }
                })()
              }
            >
              {deleting ? "…" : "حذف دائم"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingDelete} onOpenChange={(o) => !o && !deleting && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingDelete?.kind === "attr" ? "حذف ویژگی؟" : "حذف مقدار؟"}
            </DialogTitle>
            <DialogDescription>
              {pendingDelete?.kind === "attr" ? (
                <>
                  ویژگی «{pendingDelete.name}» به سطل حذف می‌رود و قابل بازیابی است.
                  اگر روی واحد فروش فعال استفاده شده باشد حذف ممکن نیست.
                </>
              ) : (
                <>
                  مقدار «{pendingDelete?.name}» حذف می‌شود. در صورت استفاده در SKU حذف ممکن نیست.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setPendingDelete(null)}>
              انصراف
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
              {deleting ? "…" : pendingDelete?.kind === "attr" ? "انتقال به سطل" : "حذف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
