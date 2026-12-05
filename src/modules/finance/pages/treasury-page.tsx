"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X, CheckCircle2, Wallet, Landmark } from "lucide-react";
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
import { useCompanies } from "@/modules/organization/hooks/use-companies";
import { useAccountFlat } from "../hooks/use-accounts";
import {
  treasuryService,
  type CreateTreasuryDocumentPayload,
} from "../services/treasury-service";
import {
  FinancePermissions,
  DEMO_PERIOD_ID,
  type TreasuryDocumentDto,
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

const typeLabel: Record<string, string> = {
  RECEIPT: "ط¯ط±غŒط§ظپطھ",
  PAYMENT: "ظ¾ط±ط¯ط§ط®طھ",
};
const statusLabel: Record<string, string> = {
  DRAFT: "ظ¾غŒط´â€Œظ†ظˆغŒط³",
  POSTED: "ط«ط¨طھâ€Œط´ط¯ظ‡",
  VOID: "ط¨ط§ط·ظ„",
};
const statusChip: Record<string, string> = {
  DRAFT: "bg-amber-50 text-amber-800 border-amber-200",
  POSTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  VOID: "bg-slate-100 text-slate-600 border-slate-200",
};
const kindLabel: Record<string, string> = {
  BANK: "ط¨ط§ظ†ع©",
  PETTY_CASH: "طھظ†ط®ظˆط§ظ‡",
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

export function TreasuryPage() {
  const canView = usePermission(FinancePermissions.treasuryView);
  const canManage = usePermission(FinancePermissions.treasuryManage);
  const canPost = usePermission(FinancePermissions.treasuryPost);

  const {
    canOperateSelected, isTechnicalOwnerReadOnly, isGroupObserver,
  } = useFinanceCompanyScope();
  const canManageOp = canManage && canOperateSelected;
  const canPostOp = canPost && canOperateSelected;  const qc = useQueryClient();
  const { data: companies } = useCompanies();
  const primaryCompanyId = useMemo(() => {
    const list = companies ?? [];
    const p = list.find((c) => c.is_primary) ?? list[0];
    return p?.company_id ?? "";
  }, [companies]);

  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [cashFilter, setCashFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["finance", "treasury-docs", primaryCompanyId, statusFilter],
    queryFn: () =>
      treasuryService.listDocuments({
        company_id: primaryCompanyId || undefined,
        status: statusFilter || undefined,
      }),
    enabled: canView && !!primaryCompanyId,
  });

  const {
    data: cashAccounts,
    refetch: refetchCash,
  } = useQuery({
    queryKey: ["finance", "cash-accounts", primaryCompanyId],
    queryFn: () => treasuryService.listCashAccounts(primaryCompanyId),
    enabled: canView && !!primaryCompanyId,
  });

  const { data: accountsFlat } = useAccountFlat();
  const postableAccounts = useMemo(
    () => (accountsFlat ?? []).filter((a) => a.is_postable !== false),
    [accountsFlat]
  );

  const cashLabel = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cashAccounts ?? []) {
      map.set(c.cash_account_id, `${toFaDigits(c.code)} â€” ${c.name}`);
    }
    return map;
  }, [cashAccounts]);

  const filtered = useMemo(() => {
    let list = data ?? [];
    if (typeFilter) list = list.filter((d) => d.document_type === typeFilter);
    if (cashFilter) list = list.filter((d) => d.cash_account_id === cashFilter);
    if (dateFrom) list = list.filter((d) => (d.document_date ?? "") >= dateFrom);
    if (dateTo) list = list.filter((d) => (d.document_date ?? "") <= dateTo);
    const q = search.trim();
    if (q) {
      list = list.filter(
        (d) =>
          (d.document_number ?? "").includes(q) ||
          (d.counterparty_name ?? "").includes(q) ||
          (d.description ?? "").includes(q)
      );
    }
    return list;
  }, [data, typeFilter, search, cashFilter, dateFrom, dateTo]);

  const filteredTotals = useMemo(() => {
    let receipt = 0;
    let payment = 0;
    for (const d of filtered) {
      const amt = Number(d.amount || 0);
      if (d.document_type === "RECEIPT") receipt += amt;
      else if (d.document_type === "PAYMENT") payment += amt;
    }
    return { receipt, payment, net: receipt - payment, count: filtered.length };
  }, [filtered]);

  const statusCounts = useMemo(() => {
    const all = data ?? [];
    return {
      all: all.length,
      DRAFT: all.filter((d) => d.status === "DRAFT").length,
      POSTED: all.filter((d) => d.status === "POSTED").length,
    };
  }, [data]);

  const [formOpen, setFormOpen] = useState(false);
  const [docType, setDocType] = useState<"RECEIPT" | "PAYMENT">("RECEIPT");
  const [documentDate, setDocumentDate] = useState(todayIso());
  const [amount, setAmount] = useState("");
  const [cashAccountId, setCashAccountId] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [description, setDescription] = useState("");
  const [offsetAccountId, setOffsetAccountId] = useState("");
  const [autoPost, setAutoPost] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [postTarget, setPostTarget] = useState<TreasuryDocumentDto | null>(null);
  const [postOffset, setPostOffset] = useState("");

  const [cashDialogOpen, setCashDialogOpen] = useState(false);
  const [cashCode, setCashCode] = useState("");
  const [cashName, setCashName] = useState("");
  const [cashKind, setCashKind] = useState<"BANK" | "PETTY_CASH">("BANK");
  const [cashGlId, setCashGlId] = useState("");
  const [cashError, setCashError] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: (payload: CreateTreasuryDocumentPayload) =>
      treasuryService.createDocument(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance", "treasury-docs"] });
    },
  });

  const postMut = useMutation({
    mutationFn: ({
      id,
      offset_account_id,
    }: {
      id: string;
      offset_account_id: string;
    }) => treasuryService.postDocument(id, { offset_account_id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance", "treasury-docs"] });
    },
  });

  const createCashMut = useMutation({
    mutationFn: () =>
      treasuryService.createCashAccount({
        company_id: primaryCompanyId,
        gl_account_id: cashGlId,
        code: cashCode.trim(),
        name: cashName.trim(),
        cash_kind: cashKind,
      }),
    onSuccess: async (row) => {
      await qc.invalidateQueries({ queryKey: ["finance", "cash-accounts"] });
      await refetchCash();
      setCashAccountId(row.cash_account_id);
      setCashDialogOpen(false);
      setMsg("ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ/ط¨ط§ظ†ع©غŒ ط«ط¨طھ ط´ط¯.");
    },
  });

  function openCashDialog() {
    setCashCode("");
    setCashName("");
    setCashKind("BANK");
    setCashGlId("");
    setCashError(null);
    setCashDialogOpen(true);
  }

  async function saveCashAccount() {
    setCashError(null);
    if (!primaryCompanyId) {
      setCashError("ط´ط±ع©طھ ط§طµظ„غŒ غŒط§ظپطھ ظ†ط´ط¯.");
      return;
    }
    if (!cashCode.trim() || !cashName.trim()) {
      setCashError("ع©ط¯ ظˆ ظ†ط§ظ… ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ.");
      return;
    }
    if (!cashGlId) {
      setCashError("ط­ط³ط§ط¨ ط¯ظپطھط± ع©ظ„ (طھظپطµغŒظ„غŒ) ط±ط§ ط§ظ†طھط®ط§ط¨ ع©ظ†غŒط¯.");
      return;
    }
    try {
      await createCashMut.mutateAsync();
    } catch (e) {
      setCashError(
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "ط«ط¨طھ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯"
      );
    }
  }

  function openNew() {
    setFormOpen(true);
    setDocType("RECEIPT");
    setDocumentDate(todayIso());
    setAmount("");
    setCashAccountId(cashAccounts?.[0]?.cash_account_id ?? "");
    setCounterparty("");
    setDescription("");
    setOffsetAccountId("");
    setAutoPost(false);
    setFormError(null);
    setMsg(null);
  }

  async function saveForm() {
    setFormError(null);
    if (!primaryCompanyId) {
      setFormError("ط´ط±ع©طھ ط§طµظ„غŒ غŒط§ظپطھ ظ†ط´ط¯.");
      return;
    }
    if (!cashAccountId) {
      setFormError("ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ/ط¨ط§ظ†ع©غŒ ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ. ط§ط¨طھط¯ط§ غŒع©غŒ طھط¹ط±غŒظپ ع©ظ†غŒط¯.");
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
    if (autoPost && !offsetAccountId) {
      setFormError("ط¨ط±ط§غŒ ط«ط¨طھ ظ…ط³طھظ‚غŒظ…طŒ ط­ط³ط§ط¨ ظ…ظ‚ط§ط¨ظ„ ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ.");
      return;
    }
    try {
      await createMut.mutateAsync({
        company_id: primaryCompanyId,
        period_id: DEMO_PERIOD_ID,
        cash_account_id: cashAccountId,
        document_type: docType,
        document_date: documentDate,
        amount: amt,
        counterparty_name: counterparty.trim() || undefined,
        description: description.trim() || undefined,
        offset_account_id: autoPost ? offsetAccountId : undefined,
        auto_post: autoPost || undefined,
      });
      setMsg(
        autoPost
          ? "ط³ظ†ط¯ ط®ط²ط§ظ†ظ‡ ط§غŒط¬ط§ط¯ ظˆ ط¯ط± ط¯ظپطھط± ط«ط¨طھ ط´ط¯."
          : "ظ¾غŒط´â€Œظ†ظˆغŒط³ ط®ط²ط§ظ†ظ‡ ط°ط®غŒط±ظ‡ ط´ط¯."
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

  if (!canView) {
    return (
      <div className="p-6 text-sm text-amber-700">
        ظ…ط¬ظˆط² ظ…ط´ط§ظ‡ط¯ظ‡ ط®ط²ط§ظ†ظ‡ ط±ط§ ظ†ط¯ط§ط±غŒط¯.
      </div>
    );
  }

  if (formOpen) {
    return (
      <div className="space-y-4 pb-20">
        <PageHeader
          title={docType === "RECEIPT" ? "ط³ظ†ط¯ ط¯ط±غŒط§ظپطھ" : "ط³ظ†ط¯ ظ¾ط±ط¯ط§ط®طھ"}
          description="ط«ط¨طھ ط¯ط±غŒط§ظپطھ غŒط§ ظ¾ط±ط¯ط§ط®طھ ظ†ظ‚ط¯غŒ/ط¨ط§ظ†ع©غŒ"
          breadcrumbs={[
            { label: "ط¯ط§ط´ط¨ظˆط±ط¯", href: "/dashboard" },
            { label: "ط­ط³ط§ط¨ط¯ط§ط±غŒ", href: "/dashboard/finance" },
            { label: "ط®ط²ط§ظ†ظ‡", href: "/dashboard/finance/treasury" },
            { label: "ط¬ط¯غŒط¯" },
          ]}
        />
      {(isTechnicalOwnerReadOnly || isGroupObserver) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
          ط¯ط³طھط±ط³غŒ ط´ظ…ط§ ط¯ط± ط§غŒظ† ط³ط·ط­ ظپظ‚ط· ظ…ط´ط§ظ‡ط¯ظ‡ ظˆ ع¯ط²ط§ط±ط´ ط§ط³طھط› ط«ط¨طھ غŒط§ ظˆغŒط±ط§غŒط´ ط±ظˆغŒ ط´ط±ع©طھâ€Œظ‡ط§غŒ ط²غŒط±ظ…ط¬ظ…ظˆط¹ظ‡ ظ…ط¬ط§ط² ظ†غŒط³طھ.
        </div>
      )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={docType === "RECEIPT" ? "default" : "outline"}
            onClick={() => setDocType("RECEIPT")}
          >
            ط¯ط±غŒط§ظپطھ
          </Button>
          <Button
            type="button"
            size="sm"
            variant={docType === "PAYMENT" ? "default" : "outline"}
            onClick={() => setDocType("PAYMENT")}
          >
            ظ¾ط±ط¯ط§ط®طھ
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 rounded-xl border bg-card p-4">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">طھط§ط±غŒط®</label>
            <ShamsiDatePicker
              value={documentDate}
              onChange={setDocumentDate}
              className="h-9 w-full"
              placeholder="ط§ظ†طھط®ط§ط¨ طھط§ط±غŒط®"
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
          <div className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs text-muted-foreground">
                ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ / ط¨ط§ظ†ع©غŒ
              </label>
              {canManageOp ? (
                <button
                  type="button"
                  className="text-[11px] text-primary hover:underline"
                  onClick={openCashDialog}
                >
                  + طھط¹ط±غŒظپ ط­ط³ط§ط¨ ط¬ط¯غŒط¯
                </button>
              ) : null}
            </div>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={cashAccountId}
              onChange={(e) => setCashAccountId(e.target.value)}
            >
              <option value="">ط§ظ†طھط®ط§ط¨â€¦</option>
              {(cashAccounts ?? []).map((c) => (
                <option key={c.cash_account_id} value={c.cash_account_id}>
                  {toFaDigits(c.code)} â€” {c.name}
                  {c.cash_kind === "PETTY_CASH" ? " (طھظ†ط®ظˆط§ظ‡)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs text-muted-foreground">ط·ط±ظپ ط­ط³ط§ط¨</label>
            <Input
              className="h-9"
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder="ظ†ط§ظ… ط´ط®طµ غŒط§ ط´ط±ع©طھ"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs text-muted-foreground">ط´ط±ط­</label>
            <Input
              className="h-9"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ط´ط±ط­ ط³ظ†ط¯"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              id="autoPost"
              type="checkbox"
              checked={autoPost}
              onChange={(e) => setAutoPost(e.target.checked)}
              className="h-4 w-4"
            />
            <label htmlFor="autoPost" className="text-sm">
              ظ‡ظ…ط²ظ…ط§ظ† ط¯ط± ط¯ظپطھط± ع©ظ„ ط«ط¨طھ ط´ظˆط¯
            </label>
          </div>
          {autoPost ? (
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs text-muted-foreground">
                ط­ط³ط§ط¨ ظ…ظ‚ط§ط¨ظ„
              </label>
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={offsetAccountId}
                onChange={(e) => setOffsetAccountId(e.target.value)}
              >
                <option value="">ط§ظ†طھط®ط§ط¨ ط­ط³ط§ط¨â€¦</option>
                {postableAccounts.map((a) => (
                  <option key={a.account_id} value={a.account_id}>
                    {toFaDigits(a.account_code)} â€” {a.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        {formError ? (
          <p className="text-sm text-destructive">{formError}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
            <X className="h-4 w-4 ml-1" />
            ط§ظ†طµط±ط§ظپ
          </Button>
          <Button
            type="button"
            disabled={createMut.isPending}
            onClick={() => void saveForm()}
          >
            {createMut.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin ml-1" />
            ) : null}
            {autoPost ? "ط°ط®غŒط±ظ‡ ظˆ ط«ط¨طھ ط¯ط± ط¯ظپطھط±" : "ط°ط®غŒط±ظ‡ ظ¾غŒط´â€Œظ†ظˆغŒط³"}
          </Button>
        </div>
        <CashAccountDialog
          open={cashDialogOpen}
          onOpenChange={setCashDialogOpen}
          cashCode={cashCode}
          setCashCode={setCashCode}
          cashName={cashName}
          setCashName={setCashName}
          cashKind={cashKind}
          setCashKind={setCashKind}
          cashGlId={cashGlId}
          setCashGlId={setCashGlId}
          cashError={cashError}
          postableAccounts={postableAccounts}
          pending={createCashMut.isPending}
          onSave={() => void saveCashAccount()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="ط§ط³ظ†ط§ط¯ ط®ط²ط§ظ†ظ‡"
        description="ط¯ط±غŒط§ظپطھ ظˆ ظ¾ط±ط¯ط§ط®طھ ظ†ظ‚ط¯غŒ / ط¨ط§ظ†ع©غŒ"
        breadcrumbs={[
          { label: "ط¯ط§ط´ط¨ظˆط±ط¯", href: "/dashboard" },
          { label: "ط­ط³ط§ط¨ط¯ط§ط±غŒ", href: "/dashboard/finance" },
          { label: "ط®ط²ط§ظ†ظ‡" },
        ]}
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={openCashDialog}>
                <Landmark className="h-4 w-4 ml-1" />
                ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ
              </Button>
              <Button size="sm" onClick={openNew}>
                <Plus className="h-4 w-4 ml-1" />
                ط³ظ†ط¯ ط¬ط¯غŒط¯
              </Button>
            </div>
          ) : undefined
        }
      />

      {msg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ظˆط¶ط¹غŒطھ</label>
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">ظ‡ظ…ظ‡ ({toFaDigits(statusCounts.all)})</option>
            <option value="DRAFT">
              ظ¾غŒط´â€Œظ†ظˆغŒط³ ({toFaDigits(statusCounts.DRAFT)})
            </option>
            <option value="POSTED">
              ط«ط¨طھâ€Œط´ط¯ظ‡ ({toFaDigits(statusCounts.POSTED)})
            </option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ظ†ظˆط¹</label>
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">ظ‡ظ…ظ‡</option>
            <option value="RECEIPT">ط¯ط±غŒط§ظپطھ</option>
            <option value="PAYMENT">ظ¾ط±ط¯ط§ط®طھ</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ</label>
          <select
            className="h-9 min-w-[140px] rounded-md border bg-background px-2 text-sm"
            value={cashFilter}
            onChange={(e) => setCashFilter(e.target.value)}
          >
            <option value="">ظ‡ظ…ظ‡</option>
            {(cashAccounts ?? []).map((c) => (
              <option key={c.cash_account_id} value={c.cash_account_id}>
                {toFaDigits(c.code)} â€” {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ط§ط² طھط§ط±غŒط®</label>
          <ShamsiDatePicker
            value={dateFrom}
            onChange={setDateFrom}
            className="h-9 w-[140px]"
            placeholder="ط§ط²"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">طھط§ طھط§ط±غŒط®</label>
          <ShamsiDatePicker
            value={dateTo}
            onChange={setDateTo}
            className="h-9 w-[140px]"
            placeholder="طھط§"
          />
        </div>
        <div className="space-y-1 flex-1 min-w-[140px]">
          <label className="text-xs text-muted-foreground">ط¬ط³طھط¬ظˆ</label>
          <Input
            className="h-9"
            placeholder="ط´ظ…ط§ط±ظ‡طŒ ط·ط±ظپ ط­ط³ط§ط¨ غŒط§ ط´ط±ط­â€¦"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl border bg-card px-3 py-2 space-y-0.5">
          <div className="text-[11px] text-muted-foreground">طھط¹ط¯ط§ط¯</div>
          <div className="font-mono text-sm font-medium">
            {toFaDigits(filteredTotals.count)}
          </div>
        </div>
        <div className="rounded-xl border bg-card px-3 py-2 space-y-0.5">
          <div className="text-[11px] text-muted-foreground">ط¬ظ…ط¹ ط¯ط±غŒط§ظپطھ</div>
          <div className="font-mono text-sm font-medium text-emerald-700">
            {formatMoney(filteredTotals.receipt)}
          </div>
        </div>
        <div className="rounded-xl border bg-card px-3 py-2 space-y-0.5">
          <div className="text-[11px] text-muted-foreground">ط¬ظ…ط¹ ظ¾ط±ط¯ط§ط®طھ</div>
          <div className="font-mono text-sm font-medium text-rose-700">
            {formatMoney(filteredTotals.payment)}
          </div>
        </div>
        <div className="rounded-xl border bg-card px-3 py-2 space-y-0.5">
          <div className="text-[11px] text-muted-foreground">ط®ط§ظ„طµ</div>
          <div className="font-mono text-sm font-medium">
            {formatMoney(filteredTotals.net)}
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-card overflow-x-auto">
        {isLoading ? (
          <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> ط¨ط§ط±ع¯ط°ط§ط±غŒâ€¦
          </div>
        ) : error ? (
          <div className="p-4 text-sm text-destructive">
            ط®ط·ط§.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => void refetch()}
            >
              طھظ„ط§ط´ ظ…ط¬ط¯ط¯
            </button>
          </div>
        ) : !filtered.length ? (
          <div className="p-6 text-center space-y-3">
            <Wallet className="h-8 w-8 mx-auto text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              ط³ظ†ط¯ ط®ط²ط§ظ†ظ‡â€Œط§غŒ ط«ط¨طھ ظ†ط´ط¯ظ‡ ط§ط³طھ.
            </p>
            {canManageOp ? (
              <Button size="sm" onClick={openNew}>
                <Plus className="h-4 w-4 ml-1" />
                ط«ط¨طھ ط§ظˆظ„غŒظ† ط³ظ†ط¯
              </Button>
            ) : null}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-right text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">ط´ظ…ط§ط±ظ‡</th>
                <th className="px-3 py-2 font-medium">طھط§ط±غŒط®</th>
                <th className="px-3 py-2 font-medium">ظ†ظˆط¹</th>
                <th className="px-3 py-2 font-medium">ظˆط¶ط¹غŒطھ</th>
                <th className="px-3 py-2 font-medium">ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ</th>
                <th className="px-3 py-2 font-medium">ط·ط±ظپ ط­ط³ط§ط¨</th>
                <th className="px-3 py-2 font-medium">ظ…ط¨ظ„ط؛</th>
                <th className="px-3 py-2 font-medium">ط¹ظ…ظ„غŒط§طھ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => (
                <tr
                  key={d.treasury_document_id}
                  className="border-b border-border/50 hover:bg-muted/40"
                >
                  <td className="px-3 py-2 font-mono text-xs">
                    {d.document_number ? toFaDigits(d.document_number) : "â€”"}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {formatJalaliDate(d.document_date)}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {typeLabel[d.document_type] ?? d.document_type}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                        statusChip[d.status] ?? "bg-muted"
                      )}
                    >
                      {statusLabel[d.status] ?? d.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs max-w-[140px] truncate">
                    {cashLabel.get(d.cash_account_id ?? "") ?? "â€”"}
                  </td>
                  <td className="px-3 py-2 text-xs max-w-[120px] truncate">
                    {d.counterparty_name ?? "â€”"}
                  </td>
                  <td
                    className={
                      d.document_type === "RECEIPT"
                        ? "px-3 py-2 font-mono text-xs text-emerald-700"
                        : "px-3 py-2 font-mono text-xs text-rose-700"
                    }
                  >
                    {formatMoney(Number(d.amount || 0))}
                  </td>
                  <td className="px-3 py-2">
                    {d.status === "DRAFT" && canPost ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8"
                        onClick={() => {
                          setPostTarget(d);
                          setPostOffset("");
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 ml-1" />
                        ط«ط¨طھ ط¯ط± ط¯ظپطھط±
                      </Button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">â€”</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Dialog
        open={!!postTarget}
        onOpenChange={(o) => !o && setPostTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ط«ط¨طھ ط¯ط± ط¯ظپطھط± ع©ظ„</DialogTitle>
            <DialogDescription>
              ط­ط³ط§ط¨ ظ…ظ‚ط§ط¨ظ„ ط±ط§ ط§ظ†طھط®ط§ط¨ ع©ظ†غŒط¯ طھط§ ط³ظ†ط¯ ط®ط²ط§ظ†ظ‡ ط¨ظ‡ ط¯ظپطھط± ظ…ظ†طھظ‚ظ„ ط´ظˆط¯.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <label className="text-xs text-muted-foreground">ط­ط³ط§ط¨ ظ…ظ‚ط§ط¨ظ„</label>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={postOffset}
              onChange={(e) => setPostOffset(e.target.value)}
            >
              <option value="">ط§ظ†طھط®ط§ط¨â€¦</option>
              {postableAccounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>
                  {toFaDigits(a.account_code)} â€” {a.name}
                </option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPostTarget(null)}>
              ط§ظ†طµط±ط§ظپ
            </Button>
            <Button
              disabled={postMut.isPending || !postOffset}
              onClick={() => {
                if (!postTarget || !postOffset) return;
                void postMut
                  .mutateAsync({
                    id: postTarget.treasury_document_id,
                    offset_account_id: postOffset,
                  })
                  .then(() => {
                    setMsg("ط³ظ†ط¯ ط¯ط± ط¯ظپطھط± ع©ظ„ ط«ط¨طھ ط´ط¯.");
                    setPostTarget(null);
                  })
                  .catch((e) => {
                    setMsg(
                      e instanceof ApiClientError
                        ? e.message
                        : e instanceof Error
                          ? e.message
                          : "ط«ط¨طھ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯"
                    );
                  });
              }}
            >
              {postMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin ml-1" />
              ) : null}
              طھط£غŒغŒط¯ ط«ط¨طھ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CashAccountDialog
        open={cashDialogOpen}
        onOpenChange={setCashDialogOpen}
        cashCode={cashCode}
        setCashCode={setCashCode}
        cashName={cashName}
        setCashName={setCashName}
        cashKind={cashKind}
        setCashKind={setCashKind}
        cashGlId={cashGlId}
        setCashGlId={setCashGlId}
        cashError={cashError}
        postableAccounts={postableAccounts}
        pending={createCashMut.isPending}
        onSave={() => void saveCashAccount()}
      />
    </div>
  );
}

function CashAccountDialog({
  open,
  onOpenChange,
  cashCode,
  setCashCode,
  cashName,
  setCashName,
  cashKind,
  setCashKind,
  cashGlId,
  setCashGlId,
  cashError,
  postableAccounts,
  pending,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cashCode: string;
  setCashCode: (v: string) => void;
  cashName: string;
  setCashName: (v: string) => void;
  cashKind: "BANK" | "PETTY_CASH";
  setCashKind: (v: "BANK" | "PETTY_CASH") => void;
  cashGlId: string;
  setCashGlId: (v: string) => void;
  cashError: string | null;
  postableAccounts: Array<{
    account_id: string;
    account_code: string;
    name: string;
  }>;
  pending: boolean;
  onSave: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>طھط¹ط±غŒظپ ط­ط³ط§ط¨ ظ†ظ‚ط¯غŒ / ط¨ط§ظ†ع©غŒ</DialogTitle>
          <DialogDescription>
            ط¨ظ‡ غŒع© ط­ط³ط§ط¨ طھظپطµغŒظ„غŒ ظ‚ط§ط¨ظ„â€Œط«ط¨طھ ط¯ط± ط¯ظپطھط± ع©ظ„ ظˆطµظ„ ظ…غŒâ€Œط´ظˆط¯.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ع©ط¯</label>
            <Input
              className="h-9 font-mono"
              value={cashCode}
              onChange={(e) => setCashCode(e.target.value)}
              placeholder="ظ…ط«ظ„ط§ظ‹ غ±غ°غ°غ±"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ظ†ط§ظ…</label>
            <Input
              className="h-9"
              value={cashName}
              onChange={(e) => setCashName(e.target.value)}
              placeholder="طµظ†ط¯ظˆظ‚ ط§طµظ„غŒ / ط¨ط§ظ†ع© ظ…ظ„غŒ"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ظ†ظˆط¹</label>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={cashKind}
              onChange={(e) =>
                setCashKind(e.target.value as "BANK" | "PETTY_CASH")
              }
            >
              <option value="BANK">{kindLabel.BANK}</option>
              <option value="PETTY_CASH">{kindLabel.PETTY_CASH}</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">ط­ط³ط§ط¨ ط¯ظپطھط± ع©ظ„</label>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={cashGlId}
              onChange={(e) => setCashGlId(e.target.value)}
            >
              <option value="">ط§ظ†طھط®ط§ط¨â€¦</option>
              {postableAccounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>
                  {toFaDigits(a.account_code)} â€” {a.name}
                </option>
              ))}
            </select>
          </div>
          {cashError ? (
            <p className="text-sm text-destructive">{cashError}</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ط§ظ†طµط±ط§ظپ
          </Button>
          <Button disabled={pending} onClick={onSave}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin ml-1" /> : null}
            ط«ط¨طھ ط­ط³ط§ط¨
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
