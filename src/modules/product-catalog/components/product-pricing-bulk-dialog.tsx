"use client";

import { Loader2, Plus } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { toFaDigits } from "@/shared/lib/utils";

export type BulkTierDraft = { min_qty: string; unit_price: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyLabel: string;
  listCode: string;
  currencyLabel: string;
  selectedCount: number;
  filteredCount: number;
  bulkTiers: BulkTierDraft[];
  setBulkTiers: React.Dispatch<React.SetStateAction<BulkTierDraft[]>>;
  bulkApplying: boolean;
  onApplySelected: () => void;
  onApplyFiltered: () => void;
  formatMoneyDisplay: (v: number | string | null | undefined) => string;
  parseMoneyInput: (raw: string) => number;
};

export function ProductPricingBulkDialog({
  open,
  onOpenChange,
  companyLabel,
  listCode,
  currencyLabel,
  selectedCount,
  filteredCount,
  bulkTiers,
  setBulkTiers,
  bulkApplying,
  onApplySelected,
  onApplyFiltered,
  formatMoneyDisplay,
  parseMoneyInput,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>قیمت‌گذاری گروهی (پلکان)</DialogTitle>
          <DialogDescription>
            شرکت: {companyLabel || "—"} · لیست: {listCode || "—"} · واحد: {currencyLabel}
            <br />
            انتخاب‌شده: {toFaDigits(String(selectedCount))} · فیلتر فعلی:{" "}
            {toFaDigits(String(filteredCount))}
          </DialogDescription>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          پله‌ها را تعریف کنید، سپس روی ردیف‌های تیک‌خورده یا همهٔ فیلتر فعلی اعمال کنید.
        </p>
        <div className="space-y-2">
          {bulkTiers.map((t, idx) => (
            <div key={idx} className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label className="text-xs">از تعداد</Label>
                <Input
                  className="h-8 w-24"
                  inputMode="numeric"
                  value={t.min_qty}
                  onChange={(e) =>
                    setBulkTiers((rows) =>
                      rows.map((r, i) => (i === idx ? { ...r, min_qty: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">قیمت واحد ({currencyLabel})</Label>
                <Input
                  className="h-8 w-44 text-left tabular-nums"
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="1,250,000"
                  value={t.unit_price}
                  onChange={(e) => {
                    const parsed = parseMoneyInput(e.target.value);
                    setBulkTiers((rows) =>
                      rows.map((r, i) =>
                        i === idx
                          ? {
                              ...r,
                              unit_price: Number.isFinite(parsed)
                                ? formatMoneyDisplay(parsed)
                                : e.target.value,
                            }
                          : r
                      )
                    );
                  }}
                  onBlur={() => {
                    const parsed = parseMoneyInput(t.unit_price);
                    if (Number.isFinite(parsed)) {
                      setBulkTiers((rows) =>
                        rows.map((r, i) =>
                          i === idx ? { ...r, unit_price: formatMoneyDisplay(parsed) } : r
                        )
                      );
                    }
                  }}
                />
              </div>
              {bulkTiers.length > 1 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-destructive"
                  onClick={() => setBulkTiers((rows) => rows.filter((_, i) => i !== idx))}
                >
                  حذف پله
                </Button>
              ) : null}
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            onClick={() => setBulkTiers((rows) => [...rows, { min_qty: "", unit_price: "" }])}
          >
            <Plus className="h-3.5 w-3.5" />
            پله بیشتر
          </Button>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" disabled={bulkApplying} onClick={() => onOpenChange(false)}>
            انصراف
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={bulkApplying || filteredCount === 0}
            onClick={onApplyFiltered}
          >
            {bulkApplying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            همهٔ فیلتر ({toFaDigits(String(filteredCount))})
          </Button>
          <Button type="button" disabled={bulkApplying || selectedCount === 0} onClick={onApplySelected}>
            {bulkApplying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            انتخاب‌شده‌ها ({toFaDigits(String(selectedCount))})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
