"use client";

import { useCallback, useEffect, useState } from "react";
import { marketingService } from "../services/marketing-service";
import type { LeadDto } from "../types";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PageHeader } from "@/shared/components/layout/page-header";

export function MarketingLeadsHubPage() {
  const [leads, setLeads] = useState<LeadDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [stageId, setStageId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [stageCode, setStageCode] = useState("NEW");
  const [stageName, setStageName] = useState("جدید");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLeads(await marketingService.listLeads());
    } catch {
      setError("بارگذاری سرنخ‌ها ناموفق بود (مجوز marketing.lead.view).");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreateStage = async () => {
    setError(null);
    try {
      const st = await marketingService.createStage({
        code: stageCode.trim() || "NEW",
        name: stageName.trim() || "جدید",
      });
      setStageId(st.pipeline_stage_id);
      setOk(`مرحله ایجاد شد: ${st.pipeline_stage_id}`);
    } catch {
      setError("ایجاد مرحله ناموفق بود.");
    }
  };

  const onCreateLead = async () => {
    if (!companyId.trim() || !displayName.trim() || !stageId.trim()) {
      setError("شرکت، نام نمایشی و مرحله الزامی است.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await marketingService.createLead({
        company_id: companyId,
        display_name: displayName,
        pipeline_stage_id: stageId,
      });
      setOk("سرنخ ایجاد شد.");
      setDisplayName("");
      await load();
    } catch {
      setError("ایجاد سرنخ ناموفق بود.");
    } finally {
      setSaving(false);
    }
  };

  const onQualify = async (id: string) => {
    try {
      await marketingService.qualify(id);
      setOk("سرنخ Qualify شد (رویداد Outbox).");
      await load();
    } catch {
      setError("Qualify ناموفق بود.");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="بازاریابی" description="سرنخ‌ها و Qualify (W0/W1)" />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <section className="grid max-w-xl gap-3 rounded-lg border border-border/70 p-4">
        <h2 className="text-sm font-medium">مرحله پایپ‌لاین (یک‌بار)</h2>
        <div className="grid grid-cols-2 gap-2">
          <Input value={stageCode} onChange={(e) => setStageCode(e.target.value)} placeholder="کد" />
          <Input value={stageName} onChange={(e) => setStageName(e.target.value)} placeholder="نام" />
        </div>
        <Button size="sm" variant="outline" onClick={() => void onCreateStage()}>
          ساخت مرحله و پر کردن شناسه
        </Button>
        <div className="space-y-1">
          <Label>pipeline_stage_id</Label>
          <Input className="font-mono text-xs" value={stageId} onChange={(e) => setStageId(e.target.value)} />
        </div>
      </section>

      <section className="grid max-w-xl gap-3 rounded-lg border border-border/70 p-4">
        <h2 className="text-sm font-medium">سرنخ جدید</h2>
        <Input
          className="font-mono text-xs"
          placeholder="company_id"
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
        />
        <Input
          placeholder="نام نمایشی"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <Button onClick={() => void onCreateLead()} disabled={saving}>
          {saving ? "…" : "ایجاد سرنخ"}
        </Button>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">لیست سرنخ</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">بارگذاری…</p>
        ) : leads.length === 0 ? (
          <p className="text-sm text-muted-foreground">سرنخی نیست.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="text-right">
                  <th className="px-3 py-2">نام</th>
                  <th className="px-3 py-2">وضعیت</th>
                  <th className="px-3 py-2">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.lead_id} className="border-t border-border/60">
                    <td className="px-3 py-2">{l.display_name}</td>
                    <td className="px-3 py-2">{String(l.status ?? "—")}</td>
                    <td className="px-3 py-2">
                      <Button size="sm" variant="outline" onClick={() => void onQualify(l.lead_id)}>
                        Qualify
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
