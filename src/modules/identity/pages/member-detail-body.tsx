"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Pencil, Check, X, UserRound, Shield, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/shared/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { StatusChip } from "@/shared/components/data-display/status-chip";
import { EmptyState } from "@/shared/components/feedback/empty-state";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/components/ui/dialog";
import { useAuthStore, usePermission } from "@/auth";
import { useIdentityHoldingAccess } from "../hooks/use-identity-holding-access";
import { ApiClientError } from "@/api";
import { toFaDigits } from "@/shared/lib/utils";
import {
  useTenantUser, useUpdateTenantUser, useSoftDeleteTenantUser,
} from "../hooks/use-tenant-users";
import { useMembershipHistory } from "../hooks/use-membership-history";
import { IdentityPermissions } from "../types";
import { AssignRolesCard } from "./assign-roles-card";
import { AssignScopesCard } from "./assign-scopes-card";
import { MembershipHistoryPanel } from "./membership-history-panel";
import { MSG_GENERIC_ERROR, MSG_NO_ACCESS } from "../lib/ui-copy";
import { decodeMemberRef } from "../lib/member-ref";
import { profileService } from "../services/profile-service";
import { tenantUserService } from "../services/tenant-user-service";
import { normalizeIranMobile } from "../validations/member-schema";

function formatDate(value?: string | null): string {
  if (!value) return "—";
  try {
    return toFaDigits(new Intl.DateTimeFormat("fa-IR", {
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).format(new Date(value)));
  } catch {
    return toFaDigits(value || "");
  }
}

function FieldLine({ label, value, dir }: { label: string; value: string; dir?: "ltr" | "rtl" }) {
  const text = value?.trim() ? value : "—";
  return (
    <div className="min-w-0 text-sm leading-relaxed">
      <span className="text-muted-foreground">{label}:</span>{" "}
      {dir === "ltr" ? (
        <bdi className="break-all font-medium text-foreground" dir="ltr">{text}</bdi>
      ) : (
        <span className="font-medium text-foreground">{text}</span>
      )}
    </div>
  );
}

function splitEmail(email?: string | null): { local: string; host: string } {
  if (!email || !email.includes("@")) return { local: "", host: "" };
  const i = email.lastIndexOf("@");
  return { local: email.slice(0, i), host: email.slice(i + 1) };
}

export function MemberDetailBody() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromAccessCert = searchParams.get("from") === "access-cert";
  const certCampaignId = searchParams.get("campaign") || "";
  const certHint = searchParams.get("hint") || "";
  const rawId = params?.id;
  const rawSegment = typeof rawId === "string" ? rawId : Array.isArray(rawId) ? rawId[0] : "";
  const tenantUserId = decodeMemberRef(rawSegment) ?? "";

  const canView = usePermission(IdentityPermissions.userView);
  const canUpdate = usePermission(IdentityPermissions.userUpdate);
  const canManageOwner = useAuthStore((s) => s.securityContext?.is_owner === true);
  const canDelete = usePermission(IdentityPermissions.userDelete);
  const { canMutateMembers, isGroupObserver, isBranchScopedOnly } = useIdentityHoldingAccess();
  const canUpdateOp = canUpdate && canMutateMembers;
  const canDeleteOp = canDelete && canMutateMembers;
  const canViewHistory = usePermission(IdentityPermissions.membershipHistoryView);
  const canViewProfile = usePermission(IdentityPermissions.profileView);
  const canRequestPrivileged = usePermission(IdentityPermissions.privilegedRequest);
  const currentUserId = useAuthStore((s) => s.user?.user_id);
  const patchUser = useAuthStore((s) => s.patchUser);

  const { data, isLoading, isError, error, refetch } = useTenantUser(tenantUserId || null);
  const updateMutation = useUpdateTenantUser();
  const deleteMutation = useSoftDeleteTenantUser();
  const historyQuery = useMembershipHistory(canViewHistory && tenantUserId ? tenantUserId : null);

  const userId = data?.user_id;
  const profileQuery = useQuery({
    queryKey: ["identity", "profile", "user", userId ?? ""],
    queryFn: () => (userId ? profileService.getByUserId(userId) : Promise.resolve(null)),
    enabled: Boolean(userId && canViewProfile),
    staleTime: 60_000,
    retry: 1,
  });
  const profile = profileQuery.data;

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const avatarPreviewRef = useRef<string | null>(null);
  const setAvatarPreviewSafe = useCallback((url: string | null) => {
    if (avatarPreviewRef.current?.startsWith("blob:")) URL.revokeObjectURL(avatarPreviewRef.current);
    avatarPreviewRef.current = url;
    setAvatarPreview(url);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!userId) { setAvatarPreviewSafe(null); return; }
      const has =
        Boolean((profile as { has_avatar?: boolean } | null)?.has_avatar) ||
        Boolean((profile as { avatar_url?: string | null } | null)?.avatar_url);
      if (!has) { setAvatarPreviewSafe(null); return; }
      const url = await profileService.fetchAvatarObjectUrlForUser(userId);
      if (!cancelled) setAvatarPreviewSafe(url);
    };
    void load();
    return () => {
      cancelled = true;
      if (avatarPreviewRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreviewRef.current);
        avatarPreviewRef.current = null;
      }
    };
  }, [userId, profile, setAvatarPreviewSafe]);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobile, setMobile] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [emailLocalPart, setEmailLocalPart] = useState("");
  const [emailHost, setEmailHost] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setFirstName(data.user?.first_name ?? "");
    setLastName(data.user?.last_name ?? "");
    setMobile(data.user?.mobile ?? "");
    setIsOwner(Boolean(data.is_owner));
    setEmailLocalPart(splitEmail(data.user?.email).local);
  }, [data]);

  const isSelf = Boolean(data && currentUserId && data.user_id === currentUserId);
  const active = data ? Number(data.status) === 1 : false;

  const startEditIdentity = () => {
    if (!data) return;
    setFirstName(data.user?.first_name ?? "");
    setLastName(data.user?.last_name ?? "");
    setMobile(data.user?.mobile ?? "");
    setIsOwner(Boolean(data.is_owner));
    setEmailLocalPart(splitEmail(data.user?.email).local);
    setEditingIdentity(true);
    void tenantUserService.getEmailHost()
      .then((d) => setEmailHost(d.email_host))
      .catch(() => setEmailHost(splitEmail(data.user?.email).host || null));
  };

  const saveIdentity = async () => {
    if (!data) return;
    const fn = firstName.trim();
    const ln = lastName.trim();
    if (!fn || !ln) { toast.error("نام و نام خانوادگی الزامی است."); return; }
    const mob = mobile.trim() ? normalizeIranMobile(mobile) : "";
    if (mob && mob.length !== 11) { toast.error("موبایل باید ۱۱ رقم و با ۰۹ شروع شود."); return; }
    const local = emailLocalPart.trim().toLowerCase();
    if (!local) { toast.error("بخش ابتدایی ایمیل الزامی است."); return; }
    try {
      await updateMutation.mutateAsync({
        tenantUserId: data.tenant_user_id,
        payload: {
          first_name: fn, last_name: ln, mobile: mob || null, email_local_part: local,
          ...(canManageOwner ? { is_owner: isOwner } : {}),
        },
      });
      if (isSelf) {
        const host = emailHost ?? splitEmail(data.user?.email).host;
        patchUser({
          first_name: fn, last_name: ln, mobile: mob || null,
          email: host ? `${local}@${host}` : (data.user?.email ?? ""),
        });
      }
      toast.success("اطلاعات ذخیره شد.");
      setEditingIdentity(false);
      void refetch();
    } catch (e) {
      toast.error(e instanceof ApiClientError && e.message ? e.message : MSG_GENERIC_ERROR);
    }
  };

  const onToggleStatus = async () => {
    if (!data) return;
    if (isSelf && active) { toast.error("نمی‌توانید خودتان را غیرفعال کنید."); return; }
    try {
      await updateMutation.mutateAsync({
        tenantUserId: data.tenant_user_id,
        payload: { status: active ? 0 : 1 },
      });
      toast.success(active ? "کاربر غیرفعال شد." : "کاربر فعال شد.");
      void refetch();
    } catch (e) {
      toast.error(e instanceof ApiClientError && e.message ? e.message : MSG_GENERIC_ERROR);
    }
  };

  const onDelete = async () => {
    if (!data) return;
    if (isSelf) { toast.error("نمی‌توانید خودتان را حذف کنید."); return; }
    try {
      await deleteMutation.mutateAsync(data.tenant_user_id);
      toast.success("کاربر از فهرست جاری سازمان خارج شد.");
      setConfirmDelete(false);
      router.push("/dashboard/identity/members");
    } catch (e) {
      toast.error(e instanceof ApiClientError && e.message ? e.message : MSG_GENERIC_ERROR);
    }
  };

  if (!canView) {
    return (
      <div className="space-y-6">
        <PageHeader title="جزئیات کاربر" breadcrumbs={[
          { label: "داشبورد", href: "/dashboard" },
          { label: "هویت و دسترسی", href: "/dashboard/identity" },
          { label: "کاربران", href: "/dashboard/identity/members" },
          { label: "جزئیات" },
        ]} />
        <div className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">{MSG_NO_ACCESS}</div>
      </div>
    );
  }

  if (!tenantUserId) {
    return (
      <div className="space-y-6">
        <PageHeader title="جزئیات کاربر" breadcrumbs={[
          { label: "داشبورد", href: "/dashboard" },
          { label: "هویت و دسترسی", href: "/dashboard/identity" },
          { label: "کاربران", href: "/dashboard/identity/members" },
          { label: "جزئیات" },
        ]} />
        <EmptyState icon={UserRound} title="صفحه در دسترس نیست" description="از فهرست کاربران دوباره وارد شوید."
          action={<Button asChild variant="outline" size="sm"><Link href="/dashboard/identity/members">بازگشت به فهرست</Link></Button>} />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[12rem] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />در حال بارگذاری…
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <PageHeader title="جزئیات کاربر" breadcrumbs={[
          { label: "داشبورد", href: "/dashboard" },
          { label: "هویت و دسترسی", href: "/dashboard/identity" },
          { label: "کاربران", href: "/dashboard/identity/members" },
          { label: "جزئیات" },
        ]} />
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <p className="font-medium">بارگذاری ممکن نشد</p>
          <p className="mt-1 text-xs">{error instanceof ApiClientError && error.message ? error.message : MSG_GENERIC_ERROR}</p>
          <Button variant="outline" size="sm" className="mt-3 h-8" onClick={() => void refetch()}>تلاش مجدد</Button>
        </div>
      </div>
    );
  }

  const fullName = [data.user?.first_name, data.user?.last_name].filter(Boolean).join(" ") || "کاربر";
  const bioText = (
    (profile as { display_bio?: string | null; description?: string | null; bio?: string | null } | null)?.display_bio ??
    (profile as { description?: string | null } | null)?.description ??
    (profile as { bio?: string | null } | null)?.bio ??
    ""
  )?.trim() ?? "";

  return (
    <div className="space-y-6">
      <PageHeader
        title={fullName}
        breadcrumbs={[
          { label: "داشبورد", href: "/dashboard" },
          { label: "هویت و دسترسی", href: "/dashboard/identity" },
          { label: "کاربران", href: "/dashboard/identity/members" },
          { label: fullName },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            {canRequestPrivileged && data.user_id ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() =>
                  router.push(
                    `/dashboard/identity/privileged-access?requestUserId=${encodeURIComponent(String(data.user_id))}`
                  )
                }
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                درخواست دسترسی اضطراری
              </Button>
            ) : null}
            {canUpdateOp ? (
              <Button type="button" variant="outline" size="sm" disabled={updateMutation.isPending} onClick={() => void onToggleStatus()}>
                {active ? "غیرفعال‌سازی" : "فعال‌سازی"}
              </Button>
            ) : null}
            {canDeleteOp && !isSelf ? (
              <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>حذف از سازمان</Button>
            ) : null}
          </div>
        }
      />

      {fromAccessCert ? (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-sm">
            <p className="font-medium text-foreground">از بازبینی دسترسی آمده‌اید</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {certHint
                ? `مورد نیاز به توجه: ${certHint}`
                : "نقش‌های این عضو با قوانین تفکیک وظایف در تضاد است. نقش ناسازگار را در بخش نقش‌ها اصلاح کنید، یا بدون تغییر برگردید."}
            </p>
          </div>
          <Button type="button" size="sm" className="shrink-0"
            onClick={() => router.push(certCampaignId ? `/dashboard/identity/access-certifications/${certCampaignId}` : "/dashboard/identity/access-certifications")}>
            بازگشت به کمپین
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardContent className="p-5">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-border/80 bg-muted">
                  {avatarPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarPreview} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <UserRound className="h-9 w-9 text-muted-foreground/70" />
                  )}
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-base font-semibold leading-tight">{fullName}</p>
                {data.is_owner ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-200">
                    <Shield className="h-3 w-3" />مدیر اصلی
                  </span>
                ) : null}
                <p className="text-sm leading-relaxed text-muted-foreground">{bioText || "بیویی ثبت نشده است."}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-base">اطلاعات هویتی</CardTitle>
            <div className="flex items-center gap-2">
              <StatusChip label={active ? "فعال" : "غیرفعال"} tone={active ? "success" : "neutral"} />
              {canUpdateOp && !editingIdentity ? (
                <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5" onClick={startEditIdentity}>
                  <Pencil className="h-3.5 w-3.5" />ویرایش
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            {editingIdentity ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground">نام</label>
                    <Input className="h-9" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground">نام خانوادگی</label>
                    <Input className="h-9" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs text-muted-foreground">موبایل</label>
                    <Input className="h-9 tabular-nums" dir="ltr" value={mobile}
                      onChange={(e) => setMobile(normalizeIranMobile(e.target.value))} placeholder="09121234567" />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs text-muted-foreground">ایمیل سازمانی</label>
                    <div className="flex items-center gap-1.5">
                      <Input className="h-9 flex-1" dir="ltr" value={emailLocalPart}
                        onChange={(e) => setEmailLocalPart(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))} />
                      <span className="shrink-0 text-sm text-muted-foreground">@{emailHost ?? "…"}</span>
                    </div>
                  </div>
                  {canManageOwner ? (
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <Checkbox id="is-owner" checked={isOwner} onCheckedChange={(v) => setIsOwner(v === true)} />
                      <label htmlFor="is-owner" className="text-sm">مدیر اصلی سازمان (is_owner)</label>
                    </div>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" disabled={updateMutation.isPending} onClick={() => void saveIdentity()}>
                    {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    ذخیره
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setEditingIdentity(false)}>
                    <X className="h-4 w-4" />انصراف
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                <FieldLine label="نام" value={data.user?.first_name ?? ""} />
                <FieldLine label="نام خانوادگی" value={data.user?.last_name ?? ""} />
                <FieldLine label="موبایل" value={data.user?.mobile ?? ""} dir="ltr" />
                <FieldLine label="ایمیل" value={data.user?.email ?? ""} dir="ltr" />
                <FieldLine label="وضعیت عضویت" value={active ? "فعال" : "غیرفعال"} />
                <FieldLine label="تاریخ عضویت" value={formatDate((data.joined_at ?? data.created_at) as string | null | undefined)} />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AssignRolesCard tenantUserId={data.tenant_user_id} userId={data.user_id} canMutate={canUpdateOp} isSelf={isSelf} />
      <AssignScopesCard tenantUserId={data.tenant_user_id} canMutate={canUpdateOp} />

      {canViewHistory ? (
        <MembershipHistoryPanel items={historyQuery.data} isLoading={historyQuery.isLoading} isError={historyQuery.isError} />
      ) : null}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف از سازمان</DialogTitle>
            <DialogDescription>
              کاربر «{fullName}» از فهرست جاری سازمان خارج می‌شود (soft-delete). این عمل قابل بازگردانی است.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>انصراف</Button>
            <Button type="button" variant="destructive" disabled={deleteMutation.isPending} onClick={() => void onDelete()}>
              {deleteMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              تأیید حذف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
