"use client";

import type { ProductVariantDto } from "../types";
import type { TemplateMatrixLine } from "../services/product-catalog-service";
import type { VariantForm } from "./variant-form-utils";
import { suggestBarcode } from "./variant-form-utils";
import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

type Props = {
  matrix: TemplateMatrixLine[];
  form: VariantForm;
  setForm: React.Dispatch<React.SetStateAction<VariantForm>>;
  templateCode: string;
  templateName: string;
  editing: boolean;
  existing: ProductVariantDto[];
};

export function VariantAttrPicker({
  matrix,
  form,
  setForm,
  templateCode,
  templateName,
  editing,
  existing,
}: Props) {
  if (matrix.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-3 py-2 text-xs text-muted-foreground">
        هنوز ویژگی‌ای به این محصول وصل نیست. در تب «ویژگی‌ها» ماتریس را بسازید یا از «تولید از
        ویژگی‌ها» استفاده کنید.
      </div>
    );
  }

  const apply = (attrId: string, valueId: string) => {
    setForm((f) => {
      const nextSel = { ...f.attrSelections, [attrId]: valueId };
      if (!valueId) delete nextSel[attrId];
      const names: string[] = [];
      const codes: string[] = [];
      for (const line of matrix) {
        const vid = nextSel[line.product_attribute_id];
        if (!vid) continue;
        const val = (line.values || []).find((x) => x.product_attribute_value_id === vid);
        if (val) {
          names.push(val.name);
          codes.push(val.code);
        }
      }
      const nameOverride = names.length ? names.join(" / ") : f.nameOverride;
      let sku = f.sku;
      if (!editing && codes.length) {
        const prefix = (templateCode || templateName || "SKU").replace(/\s+/g, "-");
        sku = `${prefix}-${codes.join("-")}`.slice(0, 64);
      }
      return {
        ...f,
        attrSelections: nextSel,
        nameOverride,
        sku: !editing && codes.length ? sku : f.sku,
        barcode: !editing && codes.length ? suggestBarcode(sku, existing) : f.barcode,
      };
    });
  };

  return (
    <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
      <h5 className="text-xs font-semibold">ترکیب ویژگی‌ها</h5>
      <p className="text-[11px] text-muted-foreground">
        از مقادیر تب ویژگی‌ها انتخاب کنید؛ نام و SKU پیشنهاد می‌شوند و قابل ویرایش‌اند.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {matrix.map((line) => {
          const options = line.values || [];
          const selectedVals = options.filter((v) => v.selected);
          const list = selectedVals.length > 0 ? selectedVals : options;
          return (
            <div key={line.product_attribute_id} className="space-y-1.5">
              <Label>{line.name || line.code || "ویژگی"}</Label>
              <Select
                value={form.attrSelections[line.product_attribute_id] || "__none__"}
                onValueChange={(vid) => apply(line.product_attribute_id, vid === "__none__" ? "" : vid)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={`انتخاب ${line.name || ""}`} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— انتخاب نشده —</SelectItem>
                  {list.map((v) => (
                    <SelectItem key={v.product_attribute_value_id} value={v.product_attribute_value_id}>
                      {v.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </div>
    </section>
  );
}
