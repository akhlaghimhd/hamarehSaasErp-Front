"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productCatalogService, type TemplateMatrixLine } from "../services/product-catalog-service";
import type { ProductTemplateDto, ProductVariantDto } from "../types";
import {
  defaultsFromTemplate,
  formFromVariant,
  formToPayload,
  suggestBarcode,
  suggestSku,
  VALUATION_OPTIONS,
  type VariantForm,
} from "./variant-form-utils";
import { VariantImageGallery } from "./variant-image-gallery";
import { VariantAttrPicker } from "./variant-attr-picker";
import { VariantTableBlock } from "./variant-table-block";
import { usePermission } from "@/auth";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { EmptyState } from "@/shared/components/feedback/empty-state";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { toFaDigits } from "@/shared/lib/utils";

const PERM_V_CREATE = "product-catalog.variant.create";
const PERM_V_UPDATE = "product-catalog.variant.update";
const PERM_V_DELETE = "product-catalog.variant.delete";

type Props = { template: ProductTemplateDto; onChanged?: () => void };

export function VariantsPanel({ template, onChanged }: Props) {
  const canCreate = usePermission(PERM_V_CREATE);
  const canUpdate = usePermission(PERM_V_UPDATE);
  const canDelete = usePermission(PERM_V_DELETE);

  const [rows, setRows] = useState<ProductVariantDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [bucket, setBucket] = useState<"active" | "trash">("active");
  const [form, setForm] = useState<VariantForm>(defaultsFromTemplate(template, []));
  const [editing, setEditing] = useState<ProductVariantDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formMoreOpen, setFormMoreOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductVariantDto | null>(null);
  const [forceTarget, setForceTarget] = useState<ProductVariantDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [matrix, setMatrix] = useState<TemplateMatrixLine[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<"sku_asc" | "sku_desc" | "name_asc" | "name_desc" | "status">("sku_asc");
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Variants list only — matrix is heavy and only needed for create/edit form.
      const list = await productCatalogService.listVariants(template.product_template_id, {
        onlyTrashed: bucket === "trash",
      });
      setRows(list);
      setSelectedIds(new Set());
      setPage(1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری واحدهای فروش ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [template.product_template_id, bucket]);

  const loadMatrixIfNeeded = useCallback(async () => {
    if (matrix.length > 0) return;
    try {
      const mx = await productCatalogService
        .getTemplateMatrix(template.product_template_id)
        .catch(() => [] as TemplateMatrixLine[]);
      setMatrix(mx);
    } catch {
      /* form still usable without matrix */
    }
  }, [matrix.length, template.product_template_id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (showForm) void loadMatrixIfNeeded();
  }, [showForm, loadMatrixIfNeeded]);

  // TEMP_MARKER_REST_OF_FILE
}
