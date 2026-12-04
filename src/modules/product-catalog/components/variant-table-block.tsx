"use client";

import { ArrowDownAZ, ArrowUpAZ, Trash2 } from "lucide-react";
import type { ProductVariantDto } from "../types";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { StatusChip } from "@/shared/components/data-display/status-chip";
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
import { toFaDigits } from "@/shared/lib/utils";

type SortKey = "sku_asc" | "sku_desc" | "name_asc" | "name_desc" | "status";

type Props = {
  rows: ProductVariantDto[];
  bucket: "active" | "trash";
  canUpdate: boolean;
  canDelete: boolean;
  busy: boolean;
  selectedIds: Set<string>;
  sortKey: SortKey;
  pageSize: number;
  page: number;
  onSortKey: (k: SortKey) => void;
  onPageSize: (n: number) => void;
  onPage: (p: number | ((x: number) => number)) => void;
  onToggleSelect: (id: string) => void;
  onToggleSelectPage: () => void;
  onBulkSetActive: (active: boolean) => void;
  onBulkDelete: () => void;
  onToggleActive: (v: ProductVariantDto) => void;
  onEdit: (v: ProductVariantDto) => void;
  onDelete: (v: ProductVariantDto) => void;
  onRestore: (v: ProductVariantDto) => void;
  onForce: (v: ProductVariantDto) => void;
};

function attrLabel(v: ProductVariantDto) {
  const vals = v.attribute_values ?? [];
  if (!vals.length) return "—";
  return vals.map((a) => a.value_name || a.value_code || "؟").join(" · ");
}

export function VariantTableBlock({
  rows,
  bucket,
  canUpdate,
  canDelete,
  busy,
  selectedIds,
  sortKey,
  pageSize,
  page,
  onSortKey,
  onPageSize,
  onPage,
  onToggleSelect,
  onToggleSelectPage,
  onBulkSetActive,
  onBulkDelete,
  onToggleActive,
  onEdit,
  onDelete,
  onRestore,
  onForce,
}: Props) {
  const sorted = [...rows].sort((a, b) => {
    if (sortKey === "sku_asc") return (a.sku || "").localeCompare(b.sku || "", "en");
    if (sortKey === "sku_desc") return (b.sku || "").localeCompare(a.sku || "", "en");
    if (sortKey === "name_asc") return (a.name_override || "").localeCompare(b.name_override || "", "fa");
    if (sortKey === "name_desc") return (b.name_override || "").localeCompare(a.name_override || "", "fa");
    if (sortKey === "status") return (b.is_active !== false ? 1 : 0) - (a.is_active !== false ? 1 : 0);
    return 0;
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);
  const allPageSelected = pageRows.length > 0 && pageRows.every((r) => selectedIds.has(r.product_variant_id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" size="sm" variant={sortKey.startsWith("sku") ? "secondary" : "ghost"} className="h-8 text-xs" onClick={() => onSortKey(sortKey === "sku_asc" ? "sku_desc" : "sku_asc")}>
            SKU {sortKey === "sku_desc" ? <ArrowUpAZ className="mr-1 h-3.5 w-3.5" /> : <ArrowDownAZ className="mr-1 h-3.5 w-3.5" />}
          </Button>
          <Button type="button" size="sm" variant={sortKey.startsWith("name") ? "secondary" : "ghost"} className="h-8 text-xs" onClick={() => onSortKey(sortKey === "name_asc" ? "name_desc" : "name_asc")}>نام</Button>
          <Button type="button" size="sm" variant={sortKey === "status" ? "secondary" : "ghost"} className="h-8 text-xs" onClick={() => onSortKey("status")}>وضعیت</Button>
          {selectedIds.size > 0 ? (
            <div className="mr-2 flex flex-wrap items-center gap-1 border-r border-border/60 pr-2">
              <span className="text-xs text-muted-foreground">{toFaDigits(String(selectedIds.size))} انتخاب</span>
              {bucket === "active" && canUpdate ? (
                <>
                  <Button size="sm" variant="secondary" className="h-8 text-xs" disabled={busy} onClick={() => onBulkSetActive(true)}>فعال‌سازی</Button>
                  <Button size="sm" variant="secondary" className="h-8 text-xs" disabled={busy} onClick={() => onBulkSetActive(false)}>غیرفعال</Button>
                </>
              ) : null}
              {canDelete ? (
                <Button size="sm" variant="destructive" className="h-8 text-xs" disabled={busy} onClick={() => onBulkDelete()}>
                  {bucket === "trash" ? "حذف دائم" : "حذف"}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        <Select value={String(pageSize)} onValueChange={(v) => onPageSize(Number(v))}>
          <SelectTrigger className="h-8 w-[90px] text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[10, 25, 50, 100].map((n) => (
              <SelectItem key={n} value={String(n)}>{toFaDigits(String(n))}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10"><Checkbox checked={allPageSelected} onCheckedChange={() => onToggleSelectPage()} /></TableHead>
              <TableHead className="text-right">SKU</TableHead>
              <TableHead className="text-right">نام</TableHead>
              <TableHead className="text-right">ویژگی‌ها</TableHead>
              <TableHead className="text-right">بارکد</TableHead>
              <TableHead className="text-center">وضعیت</TableHead>
              <TableHead className="w-[140px] text-center">عملیات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((v) => {
              const active = v.is_active !== false;
              return (
                <TableRow key={v.product_variant_id} className={selectedIds.has(v.product_variant_id) ? "bg-primary/5" : undefined}>
                  <TableCell><Checkbox checked={selectedIds.has(v.product_variant_id)} onCheckedChange={() => onToggleSelect(v.product_variant_id)} /></TableCell>
                  <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                  <TableCell className="text-sm">{v.name_override || "—"}</TableCell>
                  <TableCell className="max-w-[160px] truncate text-xs text-muted-foreground" title={attrLabel(v)}>{attrLabel(v)}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{v.barcode || "—"}</TableCell>
                  <TableCell className="text-center">
                    {bucket === "trash" ? (
                      <StatusChip label="حذف‌شده" tone="neutral" />
                    ) : canUpdate ? (
                      <button type="button" disabled={busy} onClick={() => onToggleActive(v)} className="inline-flex">
                        <StatusChip label={active ? "فعال" : "غیرفعال"} tone={active ? "success" : "neutral"} className="cursor-pointer hover:ring-2 hover:ring-primary/30" />
                      </button>
                    ) : (
                      <StatusChip label={active ? "فعال" : "غیرفعال"} tone={active ? "success" : "neutral"} />
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-0.5">
                      {bucket === "trash" ? (
                        <>
                          {canUpdate ? <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={busy} onClick={() => onRestore(v)}>بازیابی</Button> : null}
                          {canDelete ? <Button size="sm" variant="ghost" className="h-8 text-xs text-destructive" disabled={busy} onClick={() => onForce(v)}>حذف دائم</Button> : null}
                        </>
                      ) : (
                        <>
                          {canUpdate ? <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => onEdit(v)}>ویرایش</Button> : null}
                          {canDelete ? <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => onDelete(v)}><Trash2 className="h-3.5 w-3.5" /></Button> : null}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {rows.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>صفحه {toFaDigits(String(page))} از {toFaDigits(String(pageCount))}</span>
          <div className="flex gap-1">
            <Button type="button" size="sm" variant="outline" className="h-8" disabled={page <= 1} onClick={() => onPage((p) => Math.max(1, p - 1))}>قبلی</Button>
            <Button type="button" size="sm" variant="outline" className="h-8" disabled={page >= pageCount} onClick={() => onPage((p) => Math.min(pageCount, p + 1))}>بعدی</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
