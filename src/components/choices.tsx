"use client";

import { RadioGroup } from "radix-ui";
import { useId, useState, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { ACCENTS, accentName } from "@/lib/themes";

// The controls a look is picked with: the theme builder's (RES-3), and the
// public page's.

/** The accent colours as swatches, and any other colour beside them. */
export function AccentChoice({ value, onChange, hint }: { value: string; onChange: (accent: string) => void; hint?: string }) {
  // Minimal's grey and custom colours aren't swatches; keep them on offer while they're the colour in use.
  const accents = ACCENTS.some((accent) => accent.value === value) ? ACCENTS : [{ value, name: accentName(value) }, ...ACCENTS];
  return (
    <Group label="Accent" hint={hint}>
      {(labelId) => (
        <>
          <RadioGroup.Root aria-labelledby={labelId} orientation="horizontal" value={value} onValueChange={onChange} className="flex flex-wrap gap-1.5">
            {accents.map((accent) => (
              <RadioGroup.Item
                key={accent.value}
                value={accent.value}
                aria-label={accent.name}
                title={accent.name}
                className="size-7 rounded-full data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                style={{ background: accent.value }}
              />
            ))}
          </RadioGroup.Root>
          <CustomColor value={value} onChange={onChange} />
        </>
      )}
    </Group>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Any accent: the system colour picker, and the colour as hex to type or
 * paste ("1f6f5c" works too). Typing takes effect once it's a whole colour;
 * the rest of the time the field shows the draft's.
 */
export function CustomColor({ value, onChange, label }: { value: string; onChange: (accent: string) => void; label?: string }) {
  const [typing, setTyping] = useState<string | null>(null);
  // Two of them on the form need names of their own.
  const names = label ? { picker: `Custom ${label} color`, hex: `Hex ${label} color` } : { picker: "Custom color", hex: "Hex color" };
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={names.picker}
        title={names.picker}
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        className="size-[34px] flex-none cursor-pointer rounded-control border border-line-field bg-card p-[3px] hover:border-line-strong"
      />
      <Input
        aria-label={names.hex}
        value={typing ?? value}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        onFocus={() => setTyping(value)}
        onBlur={() => setTyping(null)}
        onChange={(event) => {
          const text = event.target.value.trim();
          setTyping(text);
          const hex = text.startsWith("#") ? text : `#${text}`;
          if (HEX.test(hex)) onChange(hex.toLowerCase());
        }}
        className="w-[112px]"
        inputClassName="py-[7px] font-mono text-control"
      />
    </div>
  );
}

export function Group({ label, hint, children }: { label: string; hint?: string; children: (labelId: string) => ReactNode }) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-[9px]">
      <span id={labelId} className="text-label text-muted">
        {label}
      </span>
      {children(labelId)}
      {hint && <p className="text-label text-muted">{hint}</p>}
    </div>
  );
}

/** One choice out of a few, shown as chips; a radio group underneath. */
export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; font?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Group label={label} hint={hint}>
      {(labelId) => (
        <RadioGroup.Root
          aria-labelledby={labelId}
          orientation="horizontal"
          value={value}
          onValueChange={(next) => onChange(next as T)}
          disabled={disabled}
          className="flex flex-wrap gap-1.5"
        >
          {options.map((option) => (
            <RadioGroup.Item
              key={option.value}
              value={option.value}
              className={cn(
                "rounded-control border border-line-field bg-card px-3 py-[7px] text-control text-ink hover:border-line-strong",
                "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-field",
              )}
              style={option.font ? { fontFamily: option.font } : undefined}
            >
              {option.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
    </Group>
  );
}
