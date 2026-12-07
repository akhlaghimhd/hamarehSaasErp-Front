"use client";
import { useEffect, useState } from "react";
import type { ProductTemplateDto } from "../types";
import { EmptyState } from "@/shared/components/feedback/empty-state";

/** Temporary stub while full panel is restored — replace immediately. */
export function VariantsPanel({ template }: { template: ProductTemplateDto; onChanged?: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return (
    <EmptyState
      title="بازیابی پنل واحد فروش"
      description={`قالب ${template.name}: فایل کامل در حال بازیابی از گیت است. لطفاً pull نکنید تا کامیت restore برسد. اگر build می‌شکنید از دستور restore محلی استفاده کنید.`}
    />
  );
}
