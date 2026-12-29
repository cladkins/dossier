"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { SectionOrderList } from "@/components/documents/section-order-list";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Toggle } from "@/components/ui/toggle";
import type { ProfileData } from "@/lib/profile";
import { pageContacts, pageSections, type PageDraft, type PageSection } from "@/lib/public-page/draft";
import { withMoved, type SectionLayout } from "@/lib/resume-sections";

import { sectionHref } from "../profile/sections";

/** The Content tab: which sections and entries are on the page, in which order, and which contact details. */
export function ContentPanel({
  profileId,
  profile,
  hasPhoto,
  titles,
  draft,
  onChange,
}: {
  profileId: string;
  profile: ProfileData;
  hasPhoto: boolean;
  titles: SectionLayout;
  draft: PageDraft;
  onChange: (changes: Partial<PageDraft>) => void;
}) {
  const contactsId = useId();
  const sections = pageSections(profile, draft.order, titles);
  const on = sections.filter((section) => !draft.off.includes(section.key));
  const off = sections.filter((section) => draft.off.includes(section.key));
  const contacts = pageContacts(profile);
  const without = (list: string[], key: string) => list.filter((entry) => entry !== key);
  const hintFor = ({ entries }: PageSection) => {
    const hidden = entries.filter((entry) => draft.hidden.includes(entry.key)).length;
    if (hidden === 0) return undefined;
    return hidden === entries.length ? "Everything in it is hidden, so it isn't on the page" : `${hidden} of ${entries.length} hidden`;
  };

  return (
    <div className="flex flex-col gap-7">
      <fieldset className="flex flex-col gap-3">
        <legend id={contactsId} className="mb-1 text-label text-muted">
          Contact details
        </legend>
        {contacts.map((contact) => (
          <Checkbox
            key={contact.key}
            label={
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {contact.label} <span className="text-muted">{contact.value}</span>
              </span>
            }
            checked={draft.contacts.includes(contact.key)}
            onChange={(event) => onChange({ contacts: event.target.checked ? [...draft.contacts, contact.key] : without(draft.contacts, contact.key) })}
          />
        ))}
        {contacts.length === 0 && <p className="text-sm text-muted">An email address, a city or a link in Basics can be shown here.</p>}
        <p className="text-meta text-pretty text-muted">
          Each one is hidden until you tick it. Your phone number, street address, date of birth, references and facts are never on a public page.
        </p>
      </fieldset>

      {hasPhoto ? (
        <Toggle label="Photo" checked={draft.photo} onCheckedChange={(photo) => onChange({ photo })} />
      ) : (
        <p className="text-sm text-pretty text-muted">
          There&apos;s no photo yet. Add one in{" "}
          <Link href={sectionHref("basics", profileId)} className="font-medium text-ink underline underline-offset-2">
            Basics
          </Link>{" "}
          to show it here.
        </p>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-control font-medium">Sections</h2>
          <p className="text-meta text-pretty text-muted">Drag them into the order you want. This is the page&apos;s own order and choice: your resumes stay as they are.</p>
        </div>
        {sections.length === 0 && <p className="text-sm text-muted">Sections show up here as you fill in your profile.</p>}
        <SectionOrderList
          rows={on.map((section) => ({ key: section.key, name: section.name, hint: hintFor(section), inSidebar: false }))}
          sidebar={false}
          onMove={(keys) => onChange({ order: withMoved(draft.order, keys) })}
          onRemove={(key) => onChange({ off: [...draft.off, key] })}
          actions={({ key, name }) => {
            const section = on.find((entry) => entry.key === key)!;
            // The summary is all there is to it: Remove takes it off.
            return key === "summary" ? null : (
              <EntryChoice
                section={section}
                name={name}
                hidden={draft.hidden}
                onChange={(entry, shown) => onChange({ hidden: shown ? without(draft.hidden, entry) : [...draft.hidden, entry] })}
              />
            );
          }}
        />
        {off.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-label text-muted">Not on the page</p>
            <ul className="flex flex-col gap-1.5">
              {off.map((section) => (
                <li key={section.key} className="flex items-center justify-between gap-2 rounded-control border border-dashed border-line-card py-1 pr-1.5 pl-3">
                  <span className="truncate text-sm text-muted">{section.name}</span>
                  <Button variant="text" size="sm" onClick={() => onChange({ off: without(draft.off, section.key) })}>
                    Put back <span className="sr-only">{section.name}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <Toggle
        label="Skills under each role and project"
        description="The skills you linked to them. One you hide under Skills is hidden there too."
        checked={draft.entrySkills}
        onCheckedChange={(entrySkills) => onChange({ entrySkills })}
      />
    </div>
  );
}

/** A section's entries, to hide one by one: opened when they're wanted. */
function EntryChoice({ section, name, hidden, onChange }: { section: PageSection; name: string; hidden: string[]; onChange: (entry: string, shown: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 pb-1">
      <Button variant="text" size="sm" className="self-start" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        {open ? "Done choosing" : "Choose entries"} <span className="sr-only">in {name}</span>
      </Button>
      {open && (
        <ul id={listId} aria-label={`Shown in ${name}`} className="flex flex-col gap-2 pr-2 pb-1.5">
          {section.entries.map((entry) => (
            <li key={entry.key}>
              <Checkbox label={<span className="min-w-0 [overflow-wrap:anywhere]">{entry.label}</span>} checked={!hidden.includes(entry.key)} onChange={(event) => onChange(entry.key, event.target.checked)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
