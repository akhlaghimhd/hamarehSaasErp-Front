"use client";

import { Label } from "@/shared/components/ui/label";

type Opt = { value: string; label: string };

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Opt[];
  placeholder?: string;
  allowManual?: boolean;
};

/** Thin select: options from API + optional free-text UUID fallback. */
export function EntitySelect({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = "انتخاب کنید",
  allowManual = true,
}: Props) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {options.length > 0 ? (
        <select
          id={id}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={options.some((o) => o.value === value) ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : null}
      {allowManual ? (
        <input
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 font-mono text-xs shadow-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="یا UUID را دستی وارد کنید"
        />
      ) : null}
    </div>
  );
}
