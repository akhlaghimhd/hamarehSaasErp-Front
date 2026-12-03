"use client";

import { useState } from "react";
import { channelService } from "../services/channel-service";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PageHeader } from "@/shared/components/layout/page-header";

export function ChannelHubPage() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [agreementId, setAgreementId] = useState("");
  const [percent, setPercent] = useState("10");
  const [baseAmount, setBaseAmount] = useState("1000");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [calc, setCalc] = useState<string | null>(null);

  const onPartner = async () => {
    try {
      const p = await channelService.createPartner({ code: code.trim(), name: name.trim() });
      setPartnerId(p.channel_partner_id);
      setOk(`شریک: ${p.channel_partner_id}`);
    } catch {
      setError("ایجاد شریک ناموفق بود.");
    }
  };

  const onAgreement = async () => {
    try {
      const a = await channelService.createAgreement({
        channel_partner_id: partnerId.trim(),
        principal_company_id: companyId.trim(),
      });
      const id = a.agreement_id ?? a.channel_agreement_id ?? "";
      setAgreementId(id);
      setOk(`قرارداد: ${id}`);
    } catch {
      setError("ایجاد قرارداد ناموفق بود.");
    }
  };

  const onRule = async () => {
    try {
      await channelService.addRule(agreementId.trim(), Number(percent) || 10);
      setOk("قانون کمیسیون ثبت شد.");
    } catch {
      setError("قانون کمیسیون ناموفق بود.");
    }
  };

  const onCalc = async () => {
    try {
      const r = await channelService.calculate({
        agreement_id: agreementId.trim(),
        source_type: "manual",
        source_id: crypto.randomUUID(),
        base_amount: Number(baseAmount) || 0,
      });
      setCalc(JSON.stringify(r));
      setOk("محاسبه کمیسیون انجام شد.");
    } catch {
      setError("محاسبه ناموفق بود.");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="نمایندگی / کانال" description="شریک، قرارداد، قانون و محاسبه کمیسیون (P1)" />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p> : null}

      <div className="grid max-w-xl gap-3 rounded-lg border border-border/70 p-4">
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="کد شریک" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input placeholder="نام" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button size="sm" onClick={() => void onPartner()}>
          ایجاد شریک
        </Button>
        <Label>channel_partner_id</Label>
        <Input className="font-mono text-xs" value={partnerId} onChange={(e) => setPartnerId(e.target.value)} />
        <Label>principal_company_id</Label>
        <Input className="font-mono text-xs" value={companyId} onChange={(e) => setCompanyId(e.target.value)} />
        <Button size="sm" variant="secondary" onClick={() => void onAgreement()}>
          ایجاد قرارداد
        </Button>
        <Label>agreement_id</Label>
        <Input className="font-mono text-xs" value={agreementId} onChange={(e) => setAgreementId(e.target.value)} />
        <Input type="number" value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="٪ کمیسیون" />
        <Button size="sm" variant="outline" onClick={() => void onRule()}>
          افزودن قانون ٪
        </Button>
        <Input type="number" value={baseAmount} onChange={(e) => setBaseAmount(e.target.value)} placeholder="base_amount" />
        <Button size="sm" onClick={() => void onCalc()}>
          محاسبه کمیسیون
        </Button>
        {calc ? <pre className="overflow-x-auto rounded bg-muted/40 p-2 text-xs">{calc}</pre> : null}
      </div>
    </div>
  );
}
