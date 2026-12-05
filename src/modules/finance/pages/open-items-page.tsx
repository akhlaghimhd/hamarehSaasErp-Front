"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X } from "lucide-react";
import { PageHeader } from "@/shared/components/layout/page-header";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ShamsiDatePicker } from "@/shared/components/ui/shamsi-date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { usePermission } from "@/auth";
import { useFinanceCompanyScope } from "../hooks/use-finance-company-scope";
import {
  openItemService,
  type CreateOpenItemPayload,
} from "../services/open-item-service";
import {
  AGING_BUCKET_LABELS,
  FinancePermissions,
  type OpenItemDto,
} from "../types";
import { ApiClientError } from "@/api";
import {
  cn,
  toFaDigits,
  toAsciiDigits,
  formatJalaliDate,
  jalaliToIso,
  toJalaliParts,
} from "@/shared/lib/utils";

const statusFa: Record<string, string> = {
  OPEN: "ط¨ط§ط²",
  PARTIAL: "ظ†غŒظ…ظ‡â€Œطھط³ظˆغŒظ‡",
  CLOSED: "طھط³ظˆغŒظ‡",
  CANCELLED: "ط§ط¨ط·ط§ظ„",
};

const statusChip: Record<string, string> = {
  OPEN: "bg-amber-50 text-amber-800 border-amber-200",
  PARTIAL: "bg-sky-50 text-sky-800 border-sky-200",
  CLOSED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
};

function todayIso(): string {
  const n = new Date();
  const { jy, jm, jd } = toJalaliParts(
    n.getFullYear(),
    n.getMonth() + 1,
    n.getDate()
  );
  return jalaliToIso(jy, jm, jd);
}

function formatMoney(n: number): string {
  return toFaDigits(
    n.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
  );
}

function parseAmount(raw: string): number {
  const n = Number(toAsciiDigits(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

type OpenRow = OpenItemDto & {
  side?: string;
  status?: string;
  counterparty_name?: string | null;
  party_name?: string | null;
  document_number?: string | null;
  due_date?: string | null;
  description?: string | null;
};

function partyName(r: OpenRow): string {
  return r.counterparty_name || r.party_name || "â€”";
}

export function OpenItemsPage() {
  const canViewAr = usePermission(FinancePermissions.arView);
  const canViewAp = usePermission(FinancePermissions.apView);
  const canManageAr = usePermission(FinancePermissions.arManage);
  const canManageAp = usePermission(FinancePermissions.apManage);
  const canView = canViewAr || canViewAp;

  const qc = useQueryClient();
  const {
    companies, multiCompany, companyId, setCompanyId,
    canOperateSelected, isTechnicalOwnerReadOnly, isGroupObserver,
  } = useFinanceCompanyScope();
  const canManageArOp = canManageAr && canOperateSelected;
  const canManageApOp = canManageAp && canOperateSelected;

  const [side, setSide] = useState<"AR" | "AP">("AR");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const effectiveCompany = companyId || null;

  const canManage = side === "AR" ? canManageAr : canManageAp;
  const canManageOp = canManage && canOperateSelected;

  const listQ = useQuery({
    queryKey: ["finance", "open-items", effectiveCompany, side],
    queryFn: () => openItemService.list(effectiveCompany!, side),
    enabled: canView && Boolean(effectiveCompany),
  });

  const agingQ = useQuery({
    queryKey: ["finance", "aging", effectiveCompany, side],
    queryFn: () => openItemService.aging(effectiveCompany!, side),
    enabled: canView && Boolean(effectiveCompany),
  });

  const rows = useMemo(() => {
    let list = (listQ.data ?? []) as OpenRow[];
    const q = search.trim();
    if (q) {
      list = list.filter(
        (r) =>
          partyName(r).includes(q) ||
          (r.document_number ?? "").includes(q) ||
          (r.description ?? "").includes(q)
      );
    }
    return list;
  }, [listQ.data, search]);

  const totalOpen = useMemo(
    () => rows.reduce((s, r) => s + Number(r.open_amount || 0), 0),
    [rows]
  );

  const [formOpen, setFormOpen] = useState(false);
  const [documentDate, setDocumentDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState(todayIso());
  const [counterparty, setCounterparty] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [allocTarget, setAllocTarget] = useState<OpenRow | null>(null);
  const [allocAmount, setAllocAmount] = useState("");
  const [allocDate, setAllocDate] = useState(todayIso());
  const [allocError, setAllocError] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: (payload: CreateOpenItemPayload) =>
      openItemService.create(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance", "open-items"] });
      void qc.invalidateQueries({ queryKey: ["finance", "aging"] });
    },
  });

  const allocateMut = useMutation({
    mutationFn: ({
      id,
      amount: amt,
      allocation_date,
    }: {
      id: string;
      amount: number;
      allocation_date?: string;
    }) =>
      openItemService.allocate(id, {
        amount: amt,
        allocation_date,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance", "open-items"] });
      void qc.invalidateQueries({ queryKey: ["finance", "aging"] });
    },
  });

  function openNew() {
    setFormOpen(true);
    setDocumentDate(todayIso());
    setDueDate(todayIso());
    setCounterparty("");
    setDocNumber("");
    setAmount("");
    setDescription("");
    setFormError(null);
    setMsg(null);
  }

  async function saveForm() {
    setFormError(null);
    if (!effectiveCompany) {
      setFormError("ط´ط±ع©طھ ط±ط§ ط§ظ†طھط®ط§ط¨ ع©ظ†غŒط¯.");
      return;
    }
    if (!counterparty.trim()) {
      setFormError("ظ†ط§ظ… ط·ط±ظپ ط­ط³ط§ط¨ ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ.");
      return;
    }
    if (!documentDate) {
      setFormError("طھط§ط±غŒط® ط³ظ†ط¯ ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ.");
      return;
    }
    const amt = parseAmount(amount);
    if (amt <= 0) {
      setFormError("ظ…ط¨ظ„ط؛ ط¨ط§غŒط¯ ط¨ط²ط±ع¯â€Œطھط± ط§ط² طµظپط± ط¨ط§ط´ط¯.");
      return;
    }
    try {
      await createMut.mutateAsync({
        company_id: effectiveCompany,
        side,
        document_date: documentDate,
        due_date: dueDate || undefined,
        counterparty_name: counterparty.trim(),
        original_amount: amt,
        document_number: docNumber.trim() || undefined,
        document_type: "MANUAL_INVOICE",
        description: description.trim() || undefined,
      });
      setMsg(
        side === "AR"
          ? "ظپط§ع©طھظˆط± ظپط±ظˆط´ (ط¨ط¯ظ‡ع©ط§ط±) ط«ط¨طھ ط´ط¯."
          : "ظپط§ع©طھظˆط± ط®ط±غŒط¯ (ط¨ط³طھط§ظ†ع©ط§ط±) ط«ط¨طھ ط´ط¯."
      );
      setFormOpen(false);
    } catch (e) {
      setFormError(
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "ط°ط®غŒط±ظ‡ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯"
      );
    }
  }

  async function saveAllocate() {
    setAllocError(null);
    if (!allocTarget) return;
    const amt = parseAmount(allocAmount);
    const open = Number(allocTarget.open_amount || 0);
    if (amt <= 0) {
      setAllocError("ظ…ط¨ظ„ط؛ طھط®طµغŒطµ ط¨ط§غŒط¯ ط¨ط²ط±ع¯â€Œطھط± ط§ط² طµظپط± ط¨ط§ط´ط¯.");
      return;
    }
    if (amt > open + 0.0001) {
      setAllocError("ظ…ط¨ظ„ط؛ ظ†ظ…غŒâ€Œطھظˆط§ظ†ط¯ ط§ط² ظ…ط§ظ†ط¯ظ‡ ط¨ط§ط² ط¨غŒط´طھط± ط¨ط§ط´ط¯.");
      return;
    }
    try {
      await allocateMut.mutateAsync({
        id: allocTarget.open_item_id,
        amount: amt,
        allocation_date: allocDate || undefined,
      });
      setMsg("طھط®طµغŒطµ ط§ظ†ط¬ط§ظ… ط´ط¯.");
      setAllocTarget(null);
    } catch (e) {
      setAllocError(
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "طھط®طµغŒطµ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯"
      );
    }
  }

  if (!canView) {
    return (
      <div className="p-6 text-sm text-amber-700">
        ظ…ط¬ظˆط² ظ…ط´ط§ظ‡ط¯ظ‡ ط­ط³ط§ط¨â€Œظ‡ط§غŒ ط¨ط§ط² (AR/AP) ط±ط§ ظ†ط¯ط§ط±غŒط¯.
      </div>
    );
  }

  if (formOpen) {
    return (
      <div className="space-y-4 pb-20">
        <PageHeader
          title={side === "AR" ? "ظپط§ع©طھظˆط± ظپط±ظˆط´ (ط¨ط¯ظ‡ع©ط§ط±)" : "ظپط§ع©طھظˆط± ط®ط±غŒط¯ (ط¨ط³طھط§ظ†ع©ط§ط±)"}
          description="ط«ط¨طھ ط¯ط³طھغŒ ط¨ط¯ظ‡غŒ ط¨ط§ط² ط¨ط±ط§غŒ ظ¾غŒع¯غŒط±غŒ ظˆطµظˆظ„/ظ¾ط±ط¯ط§ط®طھ"
          breadcrumbs={[
            { label: "ط¯ط§ط´ط¨ظˆط±ط¯", href: "/dashboard" },
            { label: "ط­ط³ط§ط¨ط¯ط§ط±غŒ", href: "/dashboard/finance" },
            { label: "ط­ط³ط§ط¨â€Œظ‡ط§غŒ ط¨ط§ط²", href: "/dashboard/finance/open-items" },
            { label: "ط¬ط¯غŒط¯" },
          ]}
        />
      {(isTechnicalOwnerReadOnly || isGroupObserver) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
          ط¯ط³طھط±ط³غŒ ط´ظ…ط§ ط¯ط± ط§غŒظ† ط³ط·ط­ ظپظ‚ط· ظ…ط´ط§ظ‡ط¯ظ‡ ظˆ ع¯ط²ط§ط±ط´ ط§ط³طھط› ط«ط¨طھ غŒط§ ظˆغŒط±ط§غŒط´ ط±ظˆغŒ ط´ط±ع©طھâ€Œظ‡ط§غŒ ط²غŒط±ظ…ط¬ظ…ظˆط¹ظ‡ ظ…ط¬ط§ط² ظ†غŒط³طھ.
        </div>
      )}

        <div className="grid gap-3 sm:grid-cols-2 rounded-xl border bg-card p-4">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs text-muted-foreground">ط·ط±ظپ ط­ط³ط§ط¨</label>
            <Input
              className="h-9"
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder={side === "AR" ? "ظ†ط§ظ… ظ…ط´طھط±غŒ" : "ظ†ط§ظ… طھط£ظ…غŒظ†â€Œع©ظ†ظ†ط¯ظ‡"}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ط´ظ…ط§ط±ظ‡ ط³ظ†ط¯</label>
            <Input
              className="h-9 font-mono"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              placeholder="ط§ط®طھغŒط§ط±غŒ"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ظ…ط¨ظ„ط؛</label>
            <Input
              className="h-9 font-mono text-left"
              dir="ltr"
              inputMode="decimal"
              value={amount ? toFaDigits(amount) : ""}
              onChange={(e) =>
                setAmount(toAsciiDigits(e.target.value).replace(/[^\d.]/g, ""))
              }
              placeholder="غ°"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">طھط§ط±غŒط® ط³ظ†ط¯</label>
            <ShamsiDatePicker
              value={documentDate}
              onChange={setDocumentDate}
              className="h-9 w-full"
              placeholder="طھط§ط±غŒط® ط³ظ†ط¯"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ط³ط±ط±ط³غŒط¯</label>
            <ShamsiDatePicker
              value={dueDate}
              onChange={setDueDate}
              className="h-9 w-full"
              placeholder="ط³ط±ط±ط³غŒط¯"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs text-muted-foreground">ط´ط±ط­</label>
            <Input
              className="h-9"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ط´ط±ط­ ط§ط®طھغŒط§ط±غŒ"
            />
          </div>
        </div>

        {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
            <X className="h-4 w-4 ml-1" />
            ط§ظ†طµط±ط§ظپ
          </Button>
          <Button type="button" disabled={createMut.isPending} onClick={() => void saveForm()}>
            {createMut.isPending ? <Loader2 className="h-4 w-4 animate-spin ml-1" /> : null}
            ط«ط¨طھ
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="ط­ط³ط§ط¨â€Œظ‡ط§غŒ ط¨ط§ط²"
        description="ط¨ط¯ظ‡ع©ط§ط±ط§ظ† ظˆ ط¨ط³طھط§ظ†ع©ط§ط±ط§ظ† â€” ظپط§ع©طھظˆط± ط¯ط³طھغŒ ظˆ ع¯ط²ط§ط±ط´ ط¹ظ…ط± ط¨ط¯ظ‡غŒ"
        breadcrumbs={[
          { label: "ط¯ط§ط´ط¨ظˆط±ط¯", href: "/dashboard" },
          { label: "ط­ط³ط§ط¨ط¯ط§ط±غŒ", href: "/dashboard/finance" },
          { label: "ط­ط³ط§ط¨â€Œظ‡ط§غŒ ط¨ط§ط²" },
        ]}
        actions={
          canManage ? (
            <Button size="sm" onClick={openNew}>
              <Plus className="h-4 w-4 ml-1" />
              ظپط§ع©طھظˆط± ط¯ط³طھغŒ
            </Button>
          ) : undefined
        }
      />

      {msg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        {multiCompany ? (
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ط´ط±ع©طھ</label>
            <select
              className="h-9 min-w-[160px] rounded-md border bg-background px-2 text-sm"
              value={effectiveCompany ?? ""}
              onChange={(e) => setCompanyId(e.target.value)}
            >
              {companies.map((c) => (
                <option key={c.company_id} value={c.company_id}>
                  {c.legal_name || c.name || c.company_id}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="text-xs text-muted-foreground self-center">
            ط´ط±ع©طھ: {companies[0]?.name ?? "â€”"}
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ظ†ظˆط¹</label>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant={side === "AR" ? "default" : "outline"}
              disabled={!canViewAr}
              onClick={() => setSide("AR")}
            >
              ط¨ط¯ظ‡ع©ط§ط±ط§ظ† (AR)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={side === "AP" ? "default" : "outline"}
              disabled={!canViewAp}
              onClick={() => setSide("AP")}
            >
              ط¨ط³طھط§ظ†ع©ط§ط±ط§ظ† (AP)
            </Button>
          </div>
        </div>
        <div className="space-y-1 flex-1 min-w-[140px]">
          <label className="text-xs text-muted-foreground">ط¬ط³طھط¬ظˆ</label>
          <Input
            className="h-9"
            placeholder="ط·ط±ظپ ط­ط³ط§ط¨ غŒط§ ط´ظ…ط§ط±ظ‡â€¦"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="text-xs text-muted-foreground pb-1">
          ظ…ط§ظ†ط¯ظ‡ ط¨ط§ط² ع©ظ„:{" "}
          <span className="font-mono font-medium text-foreground">
            {formatMoney(totalOpen)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {(agingQ.data ?? []).map((b) => (
          <div key={b.bucket} className="rounded-xl border bg-card px-3 py-2 space-y-0.5">
            <div className="text-[11px] text-muted-foreground">
              {AGING_BUCKET_LABELS[b.bucket] ?? b.bucket}
            </div>
            <div className="font-mono text-sm font-medium">
              {formatMoney(Number(b.amount || 0))}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {toFaDigits(b.count)} ظ…ظˆط±ط¯
            </div>
          </div>
        ))}
        {agingQ.isLoading ? (
          <div className="col-span-full flex items-center gap-2 text-xs text-muted-foreground p-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> ط¨ط§ط±ع¯ط°ط§ط±غŒ ط¹ظ…ط± ط¨ط¯ظ‡غŒâ€¦
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border bg-card overflow-x-auto">
        {listQ.isLoading ? (
          <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> ط¨ط§ط±ع¯ط°ط§ط±غŒâ€¦
          </div>
        ) : listQ.error ? (
          <div className="p-4 text-sm text-destructive">
            ط®ط·ط§.{" "}
            <button type="button" className="underline" onClick={() => void listQ.refetch()}>
              طھظ„ط§ط´ ظ…ط¬ط¯ط¯
            </button>
          </div>
        ) : !rows.length ? (
          <div className="p-6 text-center space-y-3">
            <p className="text-sm text-muted-foreground">ظ…ظˆط±ط¯ ط¨ط§ط²غŒ ط¨ط±ط§غŒ ط§غŒظ† ظپغŒظ„طھط± ط«ط¨طھ ظ†ط´ط¯ظ‡ ط§ط³طھ.</p>
            {canManageOp ? (
              <Button size="sm" onClick={openNew}>
                <Plus className="h-4 w-4 ml-1" />
                ط«ط¨طھ ظپط§ع©طھظˆط± ط¯ط³طھغŒ
              </Button>
            ) : null}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-right text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">ط·ط±ظپ ط­ط³ط§ط¨</th>
                <th className="px-3 py-2 font-medium">ط´ظ…ط§ط±ظ‡</th>
                <th className="px-3 py-2 font-medium">طھط§ط±غŒط®</th>
                <th className="px-3 py-2 font-medium">ط³ط±ط±ط³غŒط¯</th>
                <th className="px-3 py-2 font-medium">ظ…ط¨ظ„ط؛ ط§طµظ„غŒ</th>
                <th className="px-3 py-2 font-medium">ظ…ط§ظ†ط¯ظ‡ ط¨ط§ط²</th>
                <th className="px-3 py-2 font-medium">ظˆط¶ط¹غŒطھ</th>
                <th className="px-3 py-2 font-medium">ط¹ظ…ظ„غŒط§طھ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const open = Number(r.open_amount || 0);
                const canAlloc =
                  canManageOp && open > 0 && (r.status === "OPEN" || r.status === "PARTIAL");
                return (
                  <tr key={r.open_item_id} className="border-b border-border/50 hover:bg-muted/40">
                    <td className="px-3 py-2 text-xs max-w-[140px] truncate">{partyName(r)}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {r.document_number ? toFaDigits(r.document_number) : "â€”"}
                    </td>
                    <td className="px-3 py-2 text-xs">{formatJalaliDate(r.document_date)}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.due_date ? formatJalaliDate(r.due_date) : "â€”"}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {formatMoney(Number(r.original_amount || 0))}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{formatMoney(open)}</td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                          statusChip[r.status ?? ""] ?? "bg-muted"
                        )}
                      >
                        {statusFa[r.status ?? ""] ?? r.status}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {canAlloc ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            setAllocTarget(r);
                            setAllocAmount(String(open));
                            setAllocDate(todayIso());
                            setAllocError(null);
                          }}
                        >
                          طھط®طµغŒطµ
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">â€”</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Dialog open={!!allocTarget} onOpenChange={(o) => !o && setAllocTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>طھط®طµغŒطµ ط±ظˆغŒ ط­ط³ط§ط¨ ط¨ط§ط²</DialogTitle>
            <DialogDescription>
              {allocTarget ? partyName(allocTarget) : ""} â€” ظ…ط§ظ†ط¯ظ‡:{" "}
              {allocTarget ? formatMoney(Number(allocTarget.open_amount || 0)) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">ظ…ط¨ظ„ط؛</label>
              <Input
                className="h-9 font-mono text-left"
                dir="ltr"
                value={allocAmount ? toFaDigits(allocAmount) : ""}
                onChange={(e) =>
                  setAllocAmount(toAsciiDigits(e.target.value).replace(/[^\d.]/g, ""))
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">طھط§ط±غŒط®</label>
              <ShamsiDatePicker value={allocDate} onChange={setAllocDate} className="h-9 w-full" />
            </div>
            {allocError ? <p className="text-sm text-destructive">{allocError}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAllocTarget(null)}>
              ط§ظ†طµط±ط§ظپ
            </Button>
            <Button disabled={allocateMut.isPending} onClick={() => void saveAllocate()}>
              {allocateMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin ml-1" />
              ) : null}
              طھط£غŒغŒط¯ طھط®طµغŒطµ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
