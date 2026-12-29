"use client";

import { RadioGroup } from "radix-ui";
import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PublicAccess } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/cn";
import { pagePath, SLUG_MAX, slugSchema } from "@/lib/public-page/address";
import { DEFAULT_LINK_EXPIRY, LINK_EXPIRIES, LINK_NAME_MAX, type LinkExpiry } from "@/lib/public-page/link-options";

import { addLink, removeLink, setAccess, setAddress } from "./actions";
import type { PageLinkView, PageState } from "./page-state";

const ACCESS = [
  { value: PublicAccess.LINK, label: "Anyone with the link", hint: "Search engines are asked not to list it." },
  { value: PublicAccess.SEARCH, label: "Everyone", hint: "Search engines can list it, so people can find it by your name." },
  { value: PublicAccess.PRIVATE, label: "Only private links", hint: "Each employer gets a link of their own, which you can end." },
] as const;

type Run = (what: () => Promise<ActionResult<PageState>>) => Promise<ActionResult<PageState> | null>;

/** The Sharing tab: who can open the page, its address, and its private links. All of it applies at once. */
export function SharingPanel({ profileId, state, origin, busy, run, copy }: { profileId: string; state: PageState; origin: string; busy: boolean; run: Run; copy: (text: string) => Promise<unknown> }) {
  const accessId = useId();
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2.5">
        <span id={accessId} className="text-label text-muted">
          Who can open it
        </span>
        <RadioGroup.Root aria-labelledby={accessId} value={state.access} disabled={busy} onValueChange={(access) => void run(() => setAccess({ profileId, access: access as PublicAccess }))} className="flex flex-col gap-2">
          {ACCESS.map((option) => (
            <RadioGroup.Item
              key={option.value}
              value={option.value}
              className="flex flex-col gap-0.5 rounded-card border border-line-field bg-card px-3.5 py-2.5 text-left hover:border-line-strong data-[state=checked]:border-primary data-[state=checked]:shadow-[inset_0_0_0_1px_var(--color-primary)]"
            >
              <span className="text-control font-medium">{option.label}</span>
              <span className="text-meta text-pretty text-muted">{option.hint}</span>
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
        <p className="text-meta text-pretty text-muted">This applies right away. Whoever has seen the page can have kept a copy of it.</p>
      </div>
      {/* A new address starts the field over. */}
      <Address key={state.slug} profileId={profileId} state={state} origin={origin} busy={busy} run={run} />
      {(state.access === PublicAccess.PRIVATE || state.links.length > 0) && <PrivateLinks profileId={profileId} state={state} origin={origin} busy={busy} run={run} copy={copy} />}
    </div>
  );
}

function Address({ profileId, state, origin, busy, run }: { profileId: string; state: PageState; origin: string; busy: boolean; run: Run }) {
  const [typed, setTyped] = useState(state.slug ?? "");
  const [error, setError] = useState<string | null>(null);
  // The address to change to, while the page is live and somebody may have the old one; null in it asks for a new random one.
  const [asking, setAsking] = useState<{ slug: string | null } | null>(null);

  const change = async (slug: string | null) => {
    const result = await run(() => setAddress({ profileId, slug }));
    if (result && !result.ok) setError(result.fieldErrors?.slug?.[0] ?? result.error);
  };
  const ask = (slug: string | null) => (state.status === "off" ? void change(slug) : setAsking({ slug }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = slugSchema.safeParse(typed);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (parsed.data !== state.slug) ask(parsed.data);
  };

  return (
    <form className="flex flex-col gap-2.5" onSubmit={submit}>
      <Input
        label="Address"
        hint={
          <>
            After <span className="font-mono [overflow-wrap:anywhere]">{`${origin}/p/`}</span>.{" "}
            {state.access === PublicAccess.LINK && "The one Dossier makes up ends in letters nobody can guess. With one of your own, somebody could try your name and find the page."}
          </>
        }
        error={error ?? undefined}
        value={typed}
        placeholder={state.slug === null ? "Made up when you publish" : undefined}
        maxLength={SLUG_MAX}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        inputClassName="font-mono text-control"
        onChange={(event) => {
          setTyped(event.target.value);
          setError(null);
        }}
      />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="secondary" size="sm" disabled={busy || typed.trim() === (state.slug ?? "")}>
          Use this address
        </Button>
        <Button variant="text" size="sm" disabled={busy} onClick={() => ask(null)}>
          Make up a new one
        </Button>
      </div>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Change the page's address?"
        description="The address you have now stops working right away, and so does every private link you've sent: they start with it. The links under Sharing are updated, to send again."
        confirmLabel="Change the address"
        onConfirm={() => asking && void change(asking.slug)}
      />
    </form>
  );
}

const expiryValue = (days: LinkExpiry) => (days === null ? "never" : String(days));

function PrivateLinks({ profileId, state, origin, busy, run, copy }: { profileId: string; state: PageState; origin: string; busy: boolean; run: Run; copy: (text: string) => Promise<unknown> }) {
  const headingId = useId();
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState<LinkExpiry>(DEFAULT_LINK_EXPIRY);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<PageLinkView | null>(null);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError("Say who it's for.");
    const result = await run(() => addLink({ profileId, name, expiry }));
    if (!result) return;
    if (result.ok) setName("");
    else setError(result.fieldErrors?.name?.[0] ?? result.error);
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-control font-medium">
          Private links
        </h2>
        <p className="text-meta text-pretty text-muted">
          {state.access === PublicAccess.PRIVATE ? "The page opens only through these." : "These work too, next to the page's own address."} Each opens the same page, so name it after whoever gets it.
        </p>
      </div>
      {state.links.length > 0 && (
        <ul aria-label="Private links" className="flex flex-col divide-y divide-line border-y border-line">
          {state.links.map((link) => (
            <li key={link.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium [overflow-wrap:anywhere]">{link.name}</span>
                <span className={cn("text-meta", link.expired ? "text-error" : "text-muted")}>{link.expires}</span>
              </div>
              {!link.expired && (
                <Button variant="secondary" size="sm" onClick={() => void copy(`${origin}${pagePath(state.slug!, link.token)}`)}>
                  Copy <span className="sr-only">the link for {link.name}</span>
                </Button>
              )}
              <Button variant="text" size="sm" disabled={busy} onClick={() => setRevoking(link)}>
                {link.expired ? "Remove" : "Revoke"} <span className="sr-only">the link for {link.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-col gap-3" onSubmit={(event) => void add(event)}>
        <Input
          label="Who it's for"
          placeholder="Northwind"
          autoComplete="off"
          maxLength={LINK_NAME_MAX}
          value={name}
          error={error ?? undefined}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Stops working after" value={expiryValue(expiry)} onChange={(event) => setExpiry(LINK_EXPIRIES.find((option) => expiryValue(option.days) === event.target.value)?.days ?? null)}>
            {LINK_EXPIRIES.map((option) => (
              <option key={expiryValue(option.days)} value={expiryValue(option.days)}>
                {option.label}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary" className="min-h-10" disabled={busy}>
            Make a link
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={`${revoking?.expired ? "Remove" : "Revoke"} the link for “${revoking?.name ?? ""}”?`}
        description="It stops working right away, and can't be brought back: make a new one instead. Other links keep working."
        confirmLabel={revoking?.expired ? "Remove link" : "Revoke link"}
        onConfirm={() => revoking && void run(() => removeLink({ profileId, id: revoking.id }))}
      />
    </section>
  );
}
