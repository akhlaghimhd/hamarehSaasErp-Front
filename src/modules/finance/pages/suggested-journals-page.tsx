"use client";

import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Inbox, ChevronDown, ChevronLeft, Check, X } from "lucide-react";
import { PageHeader } from "@/shared/components/layout/page-header";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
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
import { suggestedJournalService } from "../services/suggested-journal-service";
import {
  FinancePermissions,
  type SuggestedJournalDto,
  type SuggestedJournalLineDto,
} from "../types";
import { ApiClientError } from "@/api";
import { cn, toFaDigits } from "@/shared/lib/utils";

const statusFa: Record<string, string> = {
  PENDING: "ط¯ط± ط§ظ†طھط¸ط§ط± ط¨ط±ط±ط³غŒ",
  ACCEPTED: "ظ¾ط°غŒط±ظپطھظ‡â€Œط´ط¯ظ‡",
  REJECTED: "ط±ط¯ط´ط¯ظ‡",
};

const statusChip: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  ACCEPTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
};

function formatMoney(n: number): string {
  return toFaDigits(
    n.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
  );
}

function lineDebit(l: SuggestedJournalLineDto): number {
  return Number(l.debit_amount || 0);
}
function lineCredit(l: SuggestedJournalLineDto): number {
  return Number(l.credit_amount || 0);
}

export function SuggestedJournalsPage() {
  const canView = usePermission(FinancePermissions.suggestView);
  const canDecide = usePermission(FinancePermissions.suggestDecide);

  const {
    canOperateSelected, isTechnicalOwnerReadOnly, isGroupObserver,
  } = useFinanceCompanyScope();
  const canDecideOp = canDecide && canOperateSelected;
  const qc = useQueryClient();
  const { data: companies } = useCompanies();
  const { data: accountsFlat } = useAccountFlat();

  const accountLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accountsFlat ?? []) {
      m.set(a.account_id, `${toFaDigits(a.account_code)} â€” ${a.name}`);
    }
    return m;
  }, [accountsFlat]);

  const primaryCompanyId = useMemo(() => {
    const list = companies ?? [];
    const p = list.find((c) => c.is_primary) ?? list[0];
    return p?.company_id ?? null;
  }, [companies]);

  const [companyId, setCompanyId] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const effectiveCompany = companyId || primaryCompanyId;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["finance", "suggested", effectiveCompany, status],
    queryFn: () =>
      suggestedJournalService.list({
        company_id: effectiveCompany ?? undefined,
        status: status === "ALL" ? "ALL" : status,
      }),
    enabled: canView,
  });

  const filtered = useMemo(() => {
    let list = data ?? [];
    const q = search.trim();
    if (q) {
      list = list.filter(
        (s) =>
          (s.description ?? "").includes(q) ||
          (s.source_event_type ?? "").includes(q) ||
          (s.source_document_id ?? "").includes(q)
      );
    }
    return list;
  }, [data, search]);

  const [acceptTarget, setAcceptTarget] = useState<SuggestedJournalDto | null>(
    null
  );
  const [rejectTarget, setRejectTarget] = useState<SuggestedJournalDto | null>(
    null
  );
  const [note, setNote] = useState("");
  const [decideError, setDecideError] = useState<string | null>(null);

  const acceptMut = useMutation({
    mutationFn: ({ id, note: n }: { id: string; note?: string }) =>
      suggestedJournalService.accept(id, n),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance", "suggested"] });
    },
  });

  const rejectMut = useMutation({
    mutationFn: ({ id, note: n }: { id: string; note?: string }) =>
      suggestedJournalService.reject(id, n),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance", "suggested"] });
    },
  });

  async function doAccept() {
    if (!acceptTarget) return;
    setDecideError(null);
    try {
      await acceptMut.mutateAsync({
        id: acceptTarget.suggested_journal_id,
        note: note.trim() || undefined,
      });
      setMsg(
        "ظ¾غŒط´ظ†ظ‡ط§ط¯ ظ¾ط°غŒط±ظپطھظ‡ ط´ط¯ ظˆ ظ¾غŒط´â€Œظ†ظˆغŒط³ ط³ظ†ط¯ ط³ط§ط®طھظ‡ ط´ط¯ (ظ‡ظ†ظˆط² ط«ط¨طھ ظ‚ط·ط¹غŒ ظ†ط´ط¯ظ‡)."
      );
      setAcceptTarget(null);
      setNote("");
    } catch (e) {
      setDecideError(
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "ظ‚ط¨ظˆظ„ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯"
      );
    }
  }

  async function doReject() {
    if (!rejectTarget) return;
    setDecideError(null);
    if (!note.trim()) {
      setDecideError("ط¨ط±ط§غŒ ط±ط¯ ظ¾غŒط´ظ†ظ‡ط§ط¯طŒ ط¯ظ„غŒظ„ ط±ط§ ط¨ظ†ظˆغŒط³غŒط¯.");
      return;
    }
    try {
      await rejectMut.mutateAsync({
        id: rejectTarget.suggested_journal_id,
        note: note.trim(),
      });
      setMsg("ظ¾غŒط´ظ†ظ‡ط§ط¯ ط±ط¯ ط´ط¯.");
      setRejectTarget(null);
      setNote("");
    } catch (e) {
      setDecideError(
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "ط±ط¯ ظ†ط§ظ…ظˆظپظ‚ ط¨ظˆط¯"
      );
    }
  }

  function totals(s: SuggestedJournalDto) {
    const lines = s.lines ?? [];
    let d = 0;
    let c = 0;
    for (const l of lines) {
      d += lineDebit(l);
      c += lineCredit(l);
    }
    return { d, c };
  }

  if (!canView) {
    return (
      <div className="p-6 text-sm text-amber-700">
        ظ…ط¬ظˆط² ظ…ط´ط§ظ‡ط¯ظ‡ ظ¾غŒط´ظ†ظ‡ط§ط¯ظ‡ط§غŒ ط³ظ†ط¯ ط±ط§ ظ†ط¯ط§ط±غŒط¯.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="طµظ†ط¯ظˆظ‚ ظ¾غŒط´ظ†ظ‡ط§ط¯ظ‡ط§"
        description="ط±ظˆغŒط¯ط§ط¯ ط¹ظ…ظ„غŒط§طھغŒ â†’ ظ¾غŒط´â€Œظ†ظˆغŒط³ ظ¾غŒط´ظ†ظ‡ط§ط¯غŒط› ظ‚ط¨ظˆظ„ ظپظ‚ط· ط³ظ†ط¯ ظ¾غŒط´â€Œظ†ظˆغŒط³ ظ…غŒâ€Œط³ط§ط²ط¯ (ط¨ط¯ظˆظ† ط«ط¨طھ ظ‚ط·ط¹غŒ)"
        breadcrumbs={[
          { label: "ط¯ط§ط´ط¨ظˆط±ط¯", href: "/dashboard" },
          { label: "ط­ط³ط§ط¨ط¯ط§ط±غŒ", href: "/dashboard/finance" },
          { label: "ظ¾غŒط´ظ†ظ‡ط§ط¯ظ‡ط§" },
        ]}
      />
      {(isTechnicalOwnerReadOnly || isGroupObserver) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
          ط¯ط³طھط±ط³غŒ ط´ظ…ط§ ط¯ط± ط§غŒظ† ط³ط·ط­ ظپظ‚ط· ظ…ط´ط§ظ‡ط¯ظ‡ ظˆ ع¯ط²ط§ط±ط´ ط§ط³طھط› ط«ط¨طھ غŒط§ ظˆغŒط±ط§غŒط´ ط±ظˆغŒ ط´ط±ع©طھâ€Œظ‡ط§غŒ ط²غŒط±ظ…ط¬ظ…ظˆط¹ظ‡ ظ…ط¬ط§ط² ظ†غŒط³طھ.
        </div>
      )}

      {msg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ط´ط±ع©طھ</label>
          <select
            className="h-9 min-w-[160px] rounded-md border bg-background px-2 text-sm"
            value={effectiveCompany ?? ""}
            onChange={(e) => setCompanyId(e.target.value)}
          >
            <option value="">â€”</option>
            {(companies ?? []).map((c) => (
              <option key={c.company_id} value={c.company_id}>
                {c.legal_name || c.name || c.company_id}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">ظˆط¶ط¹غŒطھ</label>
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="PENDING">ط¯ط± ط§ظ†طھط¸ط§ط±</option>
            <option value="ACCEPTED">ظ¾ط°غŒط±ظپطھظ‡â€Œط´ط¯ظ‡</option>
            <option value="REJECTED">ط±ط¯ط´ط¯ظ‡</option>
            <option value="ALL">ظ‡ظ…ظ‡</option>
          </select>
        </div>
        <div className="space-y-1 flex-1 min-w-[140px]">
          <label className="text-xs text-muted-foreground">ط¬ط³طھط¬ظˆ</label>
          <Input
            className="h-9"
            placeholder="ط´ط±ط­ غŒط§ ظ†ظˆط¹ ط±ظˆغŒط¯ط§ط¯â€¦"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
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
          <div className="p-8 text-center space-y-2">
            <Inbox className="h-8 w-8 mx-auto text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              ظ¾غŒط´ظ†ظ‡ط§ط¯غŒ ط¯ط± ط§غŒظ† ظپغŒظ„طھط± ظ†غŒط³طھ.
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              ظˆظ‚طھغŒ ط±ظˆغŒط¯ط§ط¯ ط¹ظ…ظ„غŒط§طھغŒ (ظپط±ظˆط´طŒ ط®ط±غŒط¯طŒ ط®ط²ط§ظ†ظ‡ ظˆ â€¦) ظ¾غŒط´ظ†ظ‡ط§ط¯ ط³ظ†ط¯ ط¨ط³ط§ط²ط¯طŒ ط§غŒظ†ط¬ط§
              ط¨ط±ط§غŒ ط¨ط±ط±ط³غŒ ط­ط³ط§ط¨ط¯ط§ط± ط¸ط§ظ‡ط± ظ…غŒâ€Œط´ظˆط¯. ظ‚ط¨ظˆظ„ = ط³ط§ط®طھ ظ¾غŒط´â€Œظ†ظˆغŒط³ ط¯ط± ط§ط³ظ†ط§ط¯ط› ط«ط¨طھ
              ظ‚ط·ط¹غŒ ط¬ط¯ط§ع¯ط§ظ†ظ‡ ط§ط² طµظپط­ظ‡ ط§ط³ظ†ط§ط¯ ط§ظ†ط¬ط§ظ… ظ…غŒâ€Œط´ظˆط¯.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-right text-xs text-muted-foreground">
                <th className="px-2 py-2 w-8" />
                <th className="px-3 py-2 font-medium">ظ…ظ†ط¨ط¹</th>
                <th className="px-3 py-2 font-medium">ط´ط±ط­</th>
                <th className="px-3 py-2 font-medium">ط³ط·ط±ظ‡ط§</th>
                <th className="px-3 py-2 font-medium">ط¨ط¯ظ‡ع©ط§ط±</th>
                <th className="px-3 py-2 font-medium">ط¨ط³طھط§ظ†ع©ط§ط±</th>
                <th className="px-3 py-2 font-medium">ظˆط¶ط¹غŒطھ</th>
                <th className="px-3 py-2 font-medium">ط¹ظ…ظ„غŒط§طھ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => {
                const id = s.suggested_journal_id;
                const open = !!expanded[id];
                const { d, c } = totals(s);
                const lineCount = s.lines?.length ?? 0;
                return (
                  <Fragment key={id}>
                    <tr className="border-b border-border/50 hover:bg-muted/40">
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          className="p-1 rounded hover:bg-muted"
                          onClick={() =>
                            setExpanded((prev) => ({
                              ...prev,
                              [id]: !prev[id],
                            }))
                          }
                          aria-label="ط¬ط²ط¦غŒط§طھ ط³ط·ط±ظ‡ط§"
                        >
                          {open ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronLeft className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-xs max-w-[120px] truncate font-mono">
                        {s.source_event_type || "â€”"}
                      </td>
                      <td className="px-3 py-2 text-xs max-w-[180px] truncate">
                        {s.description || "â€”"}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {toFaDigits(lineCount)}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {formatMoney(d)}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {formatMoney(c)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                            statusChip[s.status] ?? "bg-muted"
                          )}
                        >
                          {statusFa[s.status] ?? s.status}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {s.status === "PENDING" && canDecideOp ? (
                          <div className="flex flex-wrap gap-1">
                            <Button
                              size="sm"
                              className="h-7 text-[11px]"
                              disabled={acceptMut.isPending}
                              onClick={() => {
                                setAcceptTarget(s);
                                setNote("");
                                setDecideError(null);
                              }}
                            >
                              <Check className="h-3.5 w-3.5 ml-0.5" />
                              ظ‚ط¨ظˆظ„
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              disabled={rejectMut.isPending}
                              onClick={() => {
                                setRejectTarget(s);
                                setNote("");
                                setDecideError(null);
                              }}
                            >
                              <X className="h-3.5 w-3.5 ml-0.5" />
                              ط±ط¯
                            </Button>
                          </div>
                        ) : s.journal_entry_id ? (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            ظ¾غŒط´â€Œظ†ظˆغŒط³ ط³ط§ط®طھظ‡ ط´ط¯
                          </span>
                        ) : s.decision_note ? (
                          <span
                            className="text-[10px] text-muted-foreground max-w-[120px] truncate block"
                            title={s.decision_note}
                          >
                            {s.decision_note}
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            â€”
                          </span>
                        )}
                      </td>
                    </tr>
                    {open ? (
                      <tr className="bg-muted/20">
                        <td colSpan={8} className="px-4 py-2">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-muted-foreground">
                                <th className="py-1 text-right font-medium">
                                  ط­ط³ط§ط¨
                                </th>
                                <th className="py-1 text-right font-medium">
                                  ظ†ظ‚ط´ / ط¯ظ„غŒظ„
                                </th>
                                <th className="py-1 text-right font-medium">
                                  ط¨ط¯ظ‡ع©ط§ط±
                                </th>
                                <th className="py-1 text-right font-medium">
                                  ط¨ط³طھط§ظ†ع©ط§ط±
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {(s.lines ?? []).map((l: SuggestedJournalLineDto, i: number) => (
                                <tr
                                  key={l.suggested_line_id ?? i}
                                  className="border-t border-border/40"
                                >
                                  <td className="py-1.5">
                                    {accountLabel.get(l.account_id) ??
                                      l.account_id.slice(0, 8)}
                                  </td>
                                  <td className="py-1.5 text-muted-foreground">
                                    {l.line_role || l.suggestion_reason || "â€”"}
                                  </td>
                                  <td className="py-1.5 font-mono">
                                    {lineDebit(l) > 0
                                      ? formatMoney(lineDebit(l))
                                      : "â€”"}
                                  </td>
                                  <td className="py-1.5 font-mono">
                                    {lineCredit(l) > 0
                                      ? formatMoney(lineCredit(l))
                                      : "â€”"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Dialog
        open={!!acceptTarget}
        onOpenChange={(o) => !o && setAcceptTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ظ‚ط¨ظˆظ„ ظ¾غŒط´ظ†ظ‡ط§ط¯</DialogTitle>
            <DialogDescription>
              غŒع© ظ¾غŒط´â€Œظ†ظˆغŒط³ ط¯ط± ط§ط³ظ†ط§ط¯ ط­ط³ط§ط¨ط¯ط§ط±غŒ ط³ط§ط®طھظ‡ ظ…غŒâ€Œط´ظˆط¯. ط«ط¨طھ ظ‚ط·ط¹غŒ ط±ط§ ط¨ط¹ط¯ط§ظ‹ ط§ط²
              طµظپط­ظ‡ ط§ط³ظ†ط§ط¯ ط§ظ†ط¬ط§ظ… ط¯ظ‡غŒط¯.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">غŒط§ط¯ط¯ط§ط´طھ (ط§ط®طھغŒط§ط±غŒ)</label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
            {decideError ? (
              <p className="text-sm text-destructive">{decideError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAcceptTarget(null)}>
              ط§ظ†طµط±ط§ظپ
            </Button>
            <Button disabled={acceptMut.isPending} onClick={() => void doAccept()}>
              طھط£غŒغŒط¯ ظ‚ط¨ظˆظ„
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!rejectTarget}
        onOpenChange={(o) => !o && setRejectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ط±ط¯ ظ¾غŒط´ظ†ظ‡ط§ط¯</DialogTitle>
            <DialogDescription>ط¯ظ„غŒظ„ ط±ط¯ ط§ظ„ط²ط§ظ…غŒ ط§ط³طھ.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">ط¯ظ„غŒظ„</label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
            {decideError ? (
              <p className="text-sm text-destructive">{decideError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              ط§ظ†طµط±ط§ظپ
            </Button>
            <Button
              variant="destructive"
              disabled={rejectMut.isPending}
              onClick={() => void doReject()}
            >
              طھط£غŒغŒط¯ ط±ط¯
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
