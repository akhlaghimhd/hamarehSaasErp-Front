"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  productCatalogService,
  type ProductAttributeDto,
  type TemplateMatrixLine,
} from "../services/product-catalog-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { cn } from "@/shared/lib/utils";

type Props = {
  templateId: string;
  onGenerated?: () => void;
};

export function AttributeMatrixPanel({ templateId, onGenerated }: Props) {
  const [catalog, setCatalog] = useState<ProductAttributeDto[]>([]);
  const [matrix, setMatrix] = useState<TemplateMatrixLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  // quick create attribute
  const [newAttrCode, setNewAttrCode] = useState("");
  const [newAttrName, setNewAttrName] = useState("");
  const [newValAttrId, setNewValAttrId] = useState("");
  const [newValCode, setNewValCode] = useState("");
  const [newValName, setNewValName] = useState("");

  // selection: attributeId → valueId[]
  const [selected, setSelected] = useState<Record<string, string[]>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [attrs, mx] = await Promise.all([
        productCatalogService.listAttributes(),
        productCatalogService.getTemplateMatrix(templateId).catch(() => [] as TemplateMatrixLine[]),
      ]);
      setCatalog(attrs);
      setMatrix(mx);
      const sel: Record<string, string[]> = {};
      for (const line of mx) {
        sel[line.product_attribute_id] = line.selected_value_ids ?? [];
      }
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

  const toggleValue = (attrId: string, valueId: string) => {
    setSelected((prev) => {
      const cur = new Set(prev[attrId] ?? []);
      if (cur.has(valueId)) cur.delete(valueId);
      else cur.add(valueId);
      return { ...prev, [attrId]: Array.from(cur) };
    });
  };

  const ensureAttrSelected = (attrId: string) => {
    setSelected((prev) => (prev[attrId] ? prev : { ...prev, [attrId]: [] }));
  };

  const saveMatrix = async () => {
    const attributes = Object.entries(selected)
      .filter(([, ids]) => ids.length > 0)
      .map(([product_attribute_id, value_ids]) => ({ product_attribute_id, value_ids }));
    if (attributes.length === 0) {
      toast.error("حداقل یک ویژگی با مقدار انتخاب کنید.");
      return;
    }
    setSaving(true);
    try {
      const mx = await productCatalogService.setTemplateMatrix(templateId, attributes);
      setMatrix(mx);
      toast.success("ماتریس ویژگی ذخیره شد.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ذخیره ماتریس ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  const generate = async () => {
    setGenerating(true);
    try {
      // save first so matrix is current
      const attributes = Object.entries(selected)
        .filter(([, ids]) => ids.length > 0)
        .map(([product_attribute_id, value_ids]) => ({ product_attribute_id, value_ids }));
      if (attributes.length) {
        await productCatalogService.setTemplateMatrix(templateId, attributes);
      }
      const res = await productCatalogService.generateVariants(templateId);
      toast.success(
        `${res.created} واحد ساخته شد` +
          (res.skipped ? ` (${res.skipped} از قبل موجود)` : "")
      );
      onGenerated?.();
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تولید Variant ناموفق بود.");
    } finally {
      setGenerating(false);
    }
  };

  const createAttr = async () => {
    if (!newAttrCode.trim() || !newAttrName.trim()) {
      toast.error("کد و نام ویژگی الزامی است.");
      return;
    }
    try {
      await productCatalogService.createAttribute({
        code: newAttrCode.trim().toUpperCase(),
        name: newAttrName.trim(),
      });
      setNewAttrCode("");
      setNewAttrName("");
      toast.success("ویژگی ایجاد شد.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد ویژگی ناموفق بود.");
    }
  };

  const createValue = async () => {
    if (!newValAttrId || !newValCode.trim() || !newValName.trim()) {
      toast.error("ویژگی، کد و نام مقدار الزامی است.");
      return;
    }
    try {
      await productCatalogService.createAttributeValue(newValAttrId, {
        code: newValCode.trim().toUpperCase(),
        name: newValName.trim(),
      });
      setNewValCode("");
      setNewValName("");
      toast.success("مقدار اضافه شد.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ایجاد مقدار ناموفق بود.");
    }
  };

  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> بارگذاری ماتریس…
      </p>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-border/70 bg-muted/15 p-3">
      <div>
        <h4 className="text-sm font-semibold">ماتریس ویژگی (رنگ / سایز / …)</h4>
        <p className="text-[11px] text-muted-foreground">
          مقادیر را تیک بزنید، ذخیره کنید، سپس «تولید واحدها» همه ترکیب‌ها را به‌صورت SKU می‌سازد.
        </p>
      </div>

      {catalog.length === 0 ? (
        <p className="text-sm text-muted-foreground">هنوز ویژگی‌ای تعریف نشده. پایین بسازید.</p>
      ) : (
        <div className="space-y-3">
          {catalog.map((attr) => {
            const isUsed = attr.product_attribute_id in selected;
            const vals = attr.values ?? [];
            return (
              <div key={attr.product_attribute_id} className="rounded-lg border border-border/50 p-2">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-medium">{attr.name}</span>{" "}
                    <span className="font-mono text-[10px] text-muted-foreground">{attr.code}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={isUsed ? "secondary" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => {
                      if (isUsed) {
                        setSelected((prev) => {
                          const next = { ...prev };
                          delete next[attr.product_attribute_id];
                          return next;
                        });
                      } else {
                        ensureAttrSelected(attr.product_attribute_id);
                      }
                    }}
                  >
                    {isUsed ? "حذف از ماتریس" : "افزودن به ماتریس"}
                  </Button>
                </div>
                {isUsed ? (
                  <div className="flex flex-wrap gap-2">
                    {vals.map((v) => {
                      const on = (selected[attr.product_attribute_id] ?? []).includes(
                        v.product_attribute_value_id
                      );
                      return (
                        <label
                          key={v.product_attribute_value_id}
                          className={cn(
                            "flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
                            on ? "border-primary bg-primary/5" : "border-border/50"
                          )}
                        >
                          <Checkbox
                            checked={on}
                            onCheckedChange={() =>
                              toggleValue(attr.product_attribute_id, v.product_attribute_value_id)
                            }
                          />
                          {v.name}
                          <span className="font-mono text-[10px] text-muted-foreground">{v.code}</span>
                        </label>
                      );
                    })}
                    {vals.length === 0 ? (
                      <span className="text-xs text-muted-foreground">مقداری ندارد — پایین اضافه کنید.</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void saveMatrix()} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "ذخیره ماتریس"}
        </Button>
        <Button size="sm" variant="default" className="gap-1" onClick={() => void generate()} disabled={generating}>
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          تولید واحدهای فروش
        </Button>
      </div>

      {matrix.length > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          ماتریس ذخیره‌شده: {matrix.map((m) => m.name).join(" × ") || "—"}
        </p>
      ) : null}

      <div className="space-y-2 border-t border-border/50 pt-3">
        <p className="text-xs font-medium">تعریف سریع ویژگی</p>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[11px]">کد</Label>
            <Input className="h-8 font-mono text-xs" value={newAttrCode} onChange={(e) => setNewAttrCode(e.target.value)} placeholder="COLOR" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">نام</Label>
            <Input className="h-8 text-xs" value={newAttrName} onChange={(e) => setNewAttrName(e.target.value)} placeholder="رنگ" />
          </div>
        </div>
        <Button size="sm" variant="outline" className="gap-1" onClick={() => void createAttr()}>
          <Plus className="h-3.5 w-3.5" /> ویژگی
        </Button>

        <p className="pt-2 text-xs font-medium">مقدار جدید</p>
        <Select value={newValAttrId || undefined} onValueChange={setNewValAttrId}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="ویژگی…" />
          </SelectTrigger>
          <SelectContent>
            {catalog.map((a) => (
              <SelectItem key={a.product_attribute_id} value={a.product_attribute_id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Input className="h-8 font-mono text-xs" value={newValCode} onChange={(e) => setNewValCode(e.target.value)} placeholder="RED" />
          <Input className="h-8 text-xs" value={newValName} onChange={(e) => setNewValName(e.target.value)} placeholder="قرمز" />
        </div>
        <Button size="sm" variant="outline" className="gap-1" onClick={() => void createValue()}>
          <Plus className="h-3.5 w-3.5" /> مقدار
        </Button>
      </div>
    </div>
  );
}
