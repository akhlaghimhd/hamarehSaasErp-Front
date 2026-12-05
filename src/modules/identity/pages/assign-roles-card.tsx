/** نقش‌های کاربر — درخت با cascade والد/فرزند (UX) — مجوزها همچنان snapshot */

"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronLeft,
  Loader2,
  Pencil,
  Search,
  Shield,
  X,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Input } from "@/shared/components/ui/input";
import { usePermission } from "@/auth";
import { ApiClientError } from "@/api";
import {
  useRoles,
  useUserRoles,
  useAssignRoleToUser,
} from "../hooks/use-roles";
import type { RoleDto } from "../services/role-service";
import { roleAssignmentRequestService } from "../services/role-assignment-request-service";
import { IdentityPermissions } from "../types";
import { MSG_GENERIC_ERROR } from "../lib/ui-copy";
import { cn } from "@/shared/lib/utils";

type RoleNode = Omit<RoleDto, "name" | "children"> & {
  name?: string;
  parent_role_id?: string | null;
  children: RoleNode[];
};

function buildTree(roles: RoleDto[]): RoleNode[] {
  const map = new Map<string, RoleNode>();
  for (const r of roles) {
    map.set(r.tenant_role_id, {
      ...r,
      parent_role_id:
        (r as RoleDto & { parent_role_id?: string | null }).parent_role_id ??
        null,
      children: [],
    });
  }
  const roots: RoleNode[] = [];
  for (const node of map.values()) {
    const pid = node.parent_role_id;
    if (pid && map.has(pid)) {
      map.get(pid)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sortFn = (a: RoleNode, b: RoleNode) =>
    (a.name || "").localeCompare(b.name || "", "fa");
  const sortRec = (nodes: RoleNode[]) => {
    nodes.sort(sortFn);
    nodes.forEach((n) => sortRec(n.children));
  };
  sortRec(roots);
  return roots;
}

function filterTree(nodes: RoleNode[], q: string): RoleNode[] {
  if (!q.trim()) return nodes;
  const needle = q.trim().toLowerCase();
  const walk = (list: RoleNode[]): RoleNode[] => {
    const out: RoleNode[] = [];
    for (const n of list) {
      const kids = walk(n.children);
      const selfMatch =
        (n.name || "").toLowerCase().includes(needle) ||
        (n.code || "").toLowerCase().includes(needle) ||
        (n.description || "").toLowerCase().includes(needle);
      if (selfMatch || kids.length > 0) {
        out.push({ ...n, children: kids });
      }
    }
    return out;
  };
  return walk(nodes);
}

function collectDescendantIds(node: RoleNode): string[] {
  const ids: string[] = [];
  for (const c of node.children) {
    ids.push(c.tenant_role_id, ...collectDescendantIds(c));
  }
  return ids;
}

function collectSubtreeIds(node: RoleNode): string[] {
  return [node.tenant_role_id, ...collectDescendantIds(node)];
}

type SelectionState = "kept" | "added" | "removed" | "none";

function selectionState(
  id: string,
  selected: Set<string>,
  initial: Set<string>
): SelectionState {
  const on = selected.has(id);
  const was = initial.has(id);
  if (on && was) return "kept";
  if (on && !was) return "added";
  if (!on && was) return "removed";
  return "none";
}

function subtreeCheckState(
  node: RoleNode,
  selected: Set<string>
): "all" | "some" | "none" {
  const ids = collectSubtreeIds(node);
  const count = ids.filter((id) => selected.has(id)).length;
  if (count === 0) return "none";
  if (count === ids.length) return "all";
  return "some";
}

function RoleTreeRow({
  node,
  depth,
  selected,
  initial,
  expanded,
  onToggleExpand,
  onToggleLeaf,
  onToggleSubtree,
}: {
  node: RoleNode;
  depth: number;
  selected: Set<string>;
  initial: Set<string>;
  expanded: Set<string>;
  onToggleExpand: (id: string) => void;
  onToggleLeaf: (id: string) => void;
  onToggleSubtree: (node: RoleNode) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isOpen = expanded.has(node.tenant_role_id);
  const state = selectionState(node.tenant_role_id, selected, initial);
  const checkState = hasChildren
    ? subtreeCheckState(node, selected)
    : selected.has(node.tenant_role_id)
      ? "all"
      : "none";

  return (
    <div>
      <div
        className="flex items-center gap-2 py-1.5 text-sm"
        style={{ paddingInlineStart: `${depth * 1.15 + 0.25}rem` }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted"
            onClick={() => onToggleExpand(node.tenant_role_id)}
            aria-label={isOpen ? "بستن" : "باز کردن"}
          >
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="inline-block w-6 shrink-0" />
        )}

        <Checkbox
          checked={
            checkState === "all"
              ? true
              : checkState === "some"
                ? "indeterminate"
                : false
          }
          onCheckedChange={() => {
            if (hasChildren) onToggleSubtree(node);
            else onToggleLeaf(node.tenant_role_id);
          }}
        />

        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            state === "added" && "text-emerald-700 dark:text-emerald-400",
            state === "removed" &&
              "text-destructive/80 line-through decoration-destructive/50"
          )}
        >
          {node.name}
        </span>
      </div>

      {hasChildren && isOpen
        ? node.children.map((c) => (
            <RoleTreeRow
              key={c.tenant_role_id}
              node={c}
              depth={depth + 1}
              selected={selected}
              initial={initial}
              expanded={expanded}
              onToggleExpand={onToggleExpand}
              onToggleLeaf={onToggleLeaf}
              onToggleSubtree={onToggleSubtree}
            />
          ))
        : null}
    </div>
  );
}

export function AssignRolesCard({ userId, tenantUserId: _tenantUserId, canMutate: _canMutate, isSelf: _isSelf }: { userId?: string; tenantUserId?: string; canMutate?: boolean; isSelf?: boolean }) {
  const qc = useQueryClient();
  const canAssign = usePermission(IdentityPermissions.roleAssign);
  const { data: allRoles, isLoading: loadingAll } = useRoles();
  const {
    data: userRoles,
    isLoading: loadingUser,
    refetch: refetchUserRoles,
  } = useUserRoles(userId);
  const assignMutation = useAssignRoleToUser();
  const { data: pendingReqs = [] } = useQuery({
    queryKey: ["identity", "role-assignment-requests"],
    queryFn: () => roleAssignmentRequestService.listPending(),
    enabled: Boolean(userId),
  });
  const pendingForUser = useMemo(() => {
    return pendingReqs.filter((r) => String(r.user_id ?? "") === String(userId));
  }, [pendingReqs, userId]);
  const pendingGrantIds = useMemo(() => {
    const s = new Set<string>();
    for (const r of pendingForUser) {
      const a = String(
        (r as { request_action?: string }).request_action ?? "GRANT"
      ).toUpperCase();
      if (a !== "REVOKE") s.add(String(r.tenant_role_id ?? ""));
    }
    return s;
  }, [pendingForUser]);
  const pendingRevokeIds = useMemo(() => {
    const s = new Set<string>();
    for (const r of pendingForUser) {
      const a = String(
        (r as { request_action?: string }).request_action ?? "GRANT"
      ).toUpperCase();
      if (a === "REVOKE") s.add(String(r.tenant_role_id ?? ""));
    }
    return s;
  }, [pendingForUser]);
  const roleNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of allRoles ?? []) {
      m.set(r.tenant_role_id, r.name || r.code || r.tenant_role_id);
    }
    return m;
  }, [allRoles]);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [initial, setInitial] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!editing && userRoles) {
      const ids = new Set(userRoles.map((r) => r.tenant_role_id));
      setSelected(ids);
      setInitial(ids);
    }
  }, [userRoles, editing]);

  const tree = useMemo(() => buildTree(allRoles ?? []), [allRoles]);
  const filtered = useMemo(() => filterTree(tree, query), [tree, query]);

  useEffect(() => {
    if (!editing) return;
    const next = new Set<string>();
    const walk = (nodes: RoleNode[]) => {
      for (const n of nodes) {
        if (n.children.length > 0) {
          next.add(n.tenant_role_id);
          walk(n.children);
        }
      }
    };
    walk(filtered);
    setExpanded(next);
  }, [editing, query, filtered]);

  const toggleLeaf = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSubtree = (node: RoleNode) => {
    const ids = collectSubtreeIds(node);
    setSelected((prev) => {
      const next = new Set(prev);
      const allOn = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (allOn) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startEdit = () => {
    const ids = new Set((userRoles ?? []).map((r) => r.tenant_role_id));
    setSelected(ids);
    setInitial(ids);
    setQuery("");
    setEditing(true);
  };

  const cancelEdit = () => {
    setSelected(new Set(initial));
    setQuery("");
    setEditing(false);
  };

  const onSave = async () => {
    if (selected.size === 0) {
      toast.error("دست‌کم یک نقش را انتخاب کنید.");
      return;
    }
    try {
      if (!userId) {
        toast.error("شناسه کاربر مشخص نیست.");
        return;
      }
      const result = await assignMutation.mutateAsync({
        userId,
        roleIds: Array.from(selected),
      });
      if (result?.mode === "pending") {
        toast.message(
          result.message ||
            "تغییر نقش‌ها در صف تأیید دوگانه ثبت شد. دسترسی‌های فعلی تا تأیید نفر دوم اعمال یا برداشته نمی‌شوند.",
          { duration: 6000 }
        );
      } else {
        toast.success(result?.message || "نقش‌ها با موفقیت ذخیره و اعمال شد.");
      }
      setEditing(false);
      void refetchUserRoles();
      void qc.invalidateQueries({ queryKey: ["identity", "role-assignment-requests"] });
    } catch (e) {
      toast.error(
        e instanceof ApiClientError && e.message
          ? e.message
          : MSG_GENERIC_ERROR
      );
    }
  };

  const isLoading = loadingAll || loadingUser;
  const assigned = userRoles ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
        <div className="space-y-1">
          <CardTitle className="text-base">نقش‌ها</CardTitle>
          <CardDescription>
            نقش‌های سازمانی این کاربر — تیک والد همهٔ زیرنقش‌ها را هم انتخاب می‌کند
          </CardDescription>
        </div>
        {canAssign && !editing ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 shrink-0"
            onClick={startEdit}
          >
            <Pencil className="h-3.5 w-3.5" />
            ویرایش
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            در حال بارگذاری…
          </div>
        ) : editing ? (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 ps-8"
                placeholder="جستجوی نقش…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {(allRoles ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                نقشی تعریف نشده است. از بخش نقش‌ها یک نقش بسازید.
              </p>
            ) : filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                نقشی با این جستجو پیدا نشد.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-lg border border-border/40 px-1 py-1">
                {filtered.map((n) => (
                  <RoleTreeRow
                    key={n.tenant_role_id}
                    node={n}
                    depth={0}
                    selected={selected}
                    initial={initial}
                    expanded={expanded}
                    onToggleExpand={toggleExpand}
                    onToggleLeaf={toggleLeaf}
                    onToggleSubtree={toggleSubtree}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={assignMutation.isPending}
                onClick={cancelEdit}
              >
                <X className="h-3.5 w-3.5" />
                انصراف
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={assignMutation.isPending || selected.size === 0}
                onClick={() => void onSave()}
              >
                {assignMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                ثبت تغییرات نقش
              </Button>
            </div>
          </>
        ) : assigned.length === 0 && pendingGrantIds.size === 0 ? (
          <p className="text-sm text-muted-foreground">
            هنوز نقشی برای این کاربر ثبت نشده است.
            {canAssign ? " با ویرایش می‌توانید نقش اضافه کنید." : ""}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {assigned.map((r) => {
                const revoking = pendingRevokeIds.has(r.tenant_role_id);
                return (
                  <span
                    key={r.tenant_role_id}
                    className={
                      revoking
                        ? "inline-flex items-center gap-1.5 rounded-full border border-dashed border-amber-500/50 bg-amber-500/5 px-2.5 py-1 text-xs text-muted-foreground opacity-70"
                        : "inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-muted/30 px-2.5 py-1 text-xs text-foreground/90"
                    }
                    title={
                      revoking
                        ? "در انتظار تأیید برای برداشتن این نقش"
                        : undefined
                    }
                  >
                    <Shield className="h-3 w-3 text-muted-foreground" />
                    {r.name}
                    {revoking ? (
                      <span className="text-[10px] text-amber-700 dark:text-amber-400">
                        (حذف — در انتظار تأیید)
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>
            {pendingGrantIds.size > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  نقش‌های در صف اعطا (هنوز اعمال نشده)
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from(pendingGrantIds).map((id) => (
                    <span
                      key={`pg-${id}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 bg-primary/5 px-2.5 py-1 text-xs text-muted-foreground opacity-75"
                    >
                      <Shield className="h-3 w-3 text-primary/70" />
                      {roleNameById.get(id) ?? id.slice(0, 8)}
                      <span className="text-[10px] text-primary/80">
                        (افزودن — در انتظار تأیید)
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            {pendingForUser.length > 0 ? (
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                درخواست‌های معلق در بخش «تأیید تخصیص نقش» قابل تأیید یا رد هستند.
                در صورت رد، دوباره نقش‌ها را ویرایش کنید تا درخواست جدید ثبت شود.
              </p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
