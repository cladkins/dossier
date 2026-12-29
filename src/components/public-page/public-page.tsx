import { Fragment, type CSSProperties, type ReactNode } from "react";

import { CitationText } from "@/components/citation";
import { Contact } from "@/components/documents/document-page";
import { ResumeDocument } from "@/components/documents/resume-document";
import { PaperSize } from "@/generated/prisma/enums";
import { documentLabels } from "@/lib/document-labels";
import { documentLanguage } from "@/lib/document-language";
import type { PageCopy } from "@/lib/public-page/copy";
import { pageVariables } from "@/lib/public-page/look";
import type { ProfileData } from "@/lib/profile";
import { resumeContent, type ResumeContent, type ResumeRole } from "@/lib/resume-content";
import { customKey, sectionHeading, shownSections } from "@/lib/resume-sections";
import { inEditorOrder, skillGroups } from "@/lib/skill-groups";
import { PAGE_WIDTH } from "@/lib/themes";

import "./public-page.css";

/**
 * A public page (1.17), drawn from a published copy and nothing else, for
 * visitors and for the preview alike. Its class names are what the user's own
 * CSS is written against: they're listed in README.md in this folder and on
 * the Look tab, so they stay as they are.
 */
export function PublicPage({ copy, photo }: { copy: PageCopy; /** What the photo's `src` is: its address, or a data URL in the preview. */ photo: string | null }) {
  const profile: ProfileData = { ...copy.profile, photo: photo ? { src: photo, onResumes: true } : null };
  return (
    <>
      <style>{pageVariables(copy.look, copy.theme)}</style>
      {copy.show === "RESUME" ? <ResumeSheet copy={copy} profile={profile} /> : <WebPage copy={copy} profile={profile} />}
      {/* Last, and outside every cascade layer, so it wins over all of the above. React escapes a "</style" in it. */}
      {copy.css.trim() && <style>{copy.css}</style>}
    </>
  );
}

/** The resume in its theme, on one long sheet: paper, so it's light whatever the web page would be. */
function ResumeSheet({ copy, profile }: { copy: PageCopy; profile: ProfileData }) {
  return (
    <main className="page page-resume" data-scheme="light">
      <div className="page-sheet" style={{ "--u": `min(1.4px, calc(100cqw / ${PAGE_WIDTH}))` } as CSSProperties}>
        <ResumeDocument theme={copy.theme} profile={profile} paper={PaperSize.A4} sections={copy.sections} language={copy.language} />
      </div>
    </main>
  );
}

function WebPage({ copy, profile }: { copy: PageCopy; profile: ProfileData }) {
  const labels = documentLabels(copy.language);
  const content = resumeContent(profile, { entrySkills: copy.sections.entrySkills }, labels);
  const { lang, dir } = documentLanguage(copy.language, sampleText(content));
  const { look, sections } = copy;

  const roles = (entries: ResumeRole[]) =>
    entries.map((entry) => (
      <Entry key={entry.id} title={entry.role} place={entry.company} dates={entry.dates} note={entry.descriptor} points={entry.bullets} skills={entry.skills} skillsLabel={labels.skills} />
    ));
  const drawn: Record<string, { usual: string; body: ReactNode } | false> = {
    summary: content.summary !== "" && {
      usual: labels.profile,
      body: content.summary.split(/\n+/).map((paragraph, index) => (
        <p key={index} className="page-summary">
          {paragraph}
        </p>
      )),
    },
    experience: content.experience.length > 0 && { usual: labels.experience, body: roles(content.experience) },
    volunteering: content.volunteering.length > 0 && { usual: labels.volunteering, body: roles(content.volunteering) },
    projects: content.projects.length > 0 && {
      usual: labels.projects,
      body: content.projects.map((project) => (
        <Entry key={project.id} title={project.name} titleHref={project.href} place={project.link} dates={project.dates} points={project.bullets} skills={project.skills} skillsLabel={labels.skills} />
      )),
    },
    education: content.education.length > 0 && {
      usual: labels.education,
      body: content.education.map((entry) => <Entry key={entry.id} title={entry.degree} place={entry.school} dates={entry.dates} note={entry.notes} />),
    },
    certifications: content.certifications.length > 0 && {
      usual: labels.certifications,
      body: content.certifications.map((entry) => (
        <Entry key={entry.id} title={entry.name} titleHref={entry.href} place={entry.issuer} dates={entry.date} note={entry.details.join(" · ")} />
      )),
    },
    publications: content.publications.length > 0 && {
      usual: labels.publications,
      body: <Lines items={content.publications.map((entry) => ({ id: entry.id, text: entry.citation, link: entry.link, href: entry.href }))} />,
    },
    skills: content.skills !== "" && { usual: labels.skills, body: <Skills groups={skillGroups(inEditorOrder(profile.skills))} style={look.skills} /> },
    languages: content.languageLevels.length > 0 && {
      usual: labels.languages,
      body: (
        <dl className="page-languages">
          {content.languageLevels.map((language) => (
            <div key={language.name} className="page-language">
              <dt>{language.name}</dt>
              <dd>{language.level}</dd>
            </div>
          ))}
        </dl>
      ),
    },
  };
  for (const section of content.customSections) {
    drawn[customKey(section.id)] = { usual: section.title, body: <CustomSection section={section} style={look.skills} /> };
  }

  const shown = shownSections(sections, Object.keys(drawn).filter((key) => drawn[key])).flatMap((key) => {
    const section = drawn[key];
    return section ? [{ key, id: key.replace(":", "-"), title: sectionHeading(sections, key, section.usual), renamed: Boolean(sections.titles?.[key]), body: section.body }] : [];
  });

  return (
    <div className="page" data-design={look.design.toLowerCase()} data-scheme={look.scheme.toLowerCase()} data-spacing={look.spacing.toLowerCase()} lang={lang} dir={dir}>
      <div className="page-frame">
        <header className="page-header">
          {content.photo && (
            // Its own address on this server, or a data URL in the preview: there's nothing for next/image to optimise.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={content.photo} alt={content.name} className="page-photo" data-shape={look.photoShape.toLowerCase()} width={360} height={480} />
          )}
          <div className="page-intro">
            <h1 className="page-name">{content.name}</h1>
            {content.headline && <p className="page-headline">{content.headline}</p>}
            {content.contacts.length > 0 && (
              <ul className="page-contacts" aria-label={labels.contact}>
                {content.contacts.map((item, index) => (
                  <li key={index} className="page-contact">
                    {item.href ? (
                      <a href={item.href} rel="noreferrer">
                        <Contact>{item.text}</Contact>
                      </a>
                    ) : (
                      <Contact>{item.text}</Contact>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {look.design === "SIDEBAR" && shown.length > 1 && (
            <nav className="page-nav" aria-label={content.name}>
              <ul>
                {shown.map((section) => (
                  <li key={section.key}>
                    <a href={`#${section.id}`}>{section.title}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </header>
        <main className="page-main">
          {shown.map((section, index) => (
            // A summary that comes first is an introduction: its title is there for screen readers, unless the user named it.
            <section key={section.key} id={section.id} className="page-section" data-section={section.id} data-lead={index === 0 && section.key === "summary" && !section.renamed ? "" : undefined} aria-labelledby={`${section.id}-title`}>
              <h2 id={`${section.id}-title`} className="page-section-title">
                {section.title}
              </h2>
              <div className="page-section-body">{section.body}</div>
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}

/** Enough of the page's own words to tell its script and direction. */
const sampleText = (content: ResumeContent) =>
  [content.name, content.headline, content.summary, ...[...content.experience, ...content.volunteering].flatMap((role) => [role.role, ...role.bullets]), ...content.projects.flatMap((project) => [project.name, ...project.bullets])].join(" ");

function Entry({
  title,
  titleHref,
  place,
  dates,
  note,
  points = [],
  skills = [],
  skillsLabel,
}: {
  title: string;
  titleHref?: string | null;
  place?: string;
  dates?: string;
  note?: string;
  points?: string[];
  skills?: string[];
  skillsLabel?: string;
}) {
  // A role without a title leads with where it was.
  const [lead, second] = title ? [title, place] : [place ?? "", ""];
  return (
    <article className="page-entry">
      <div className="page-entry-head">
        <h3 className="page-entry-title">
          {titleHref ? (
            <a href={titleHref} rel="noreferrer">
              {lead}
            </a>
          ) : (
            lead
          )}
        </h3>
        {second && (
          <p className="page-entry-place">
            <Contact>{second}</Contact>
          </p>
        )}
        {dates && <p className="page-entry-dates">{dates}</p>}
      </div>
      {note && <p className="page-entry-note">{note}</p>}
      {points.length > 0 && (
        <ul className="page-entry-points">
          {points.map((point, index) => (
            <li key={index}>
              <CitationText text={point} />
            </li>
          ))}
        </ul>
      )}
      {skills.length > 0 && (
        <p className="page-entry-skills">
          <span className="page-entry-skills-label">{skillsLabel}</span> {skills.join(", ")}
        </p>
      )}
    </article>
  );
}

/** Citations and lines, word for word, each with its link after it. */
function Lines({ items }: { items: { id: string; text: string; link: string; href: string | null }[] }) {
  return (
    <ul className="page-lines">
      {items.map((item) => (
        <li key={item.id} className="page-line">
          <CitationText text={item.text} />
          {item.link && (
            <>
              {" "}
              {item.href ? (
                <a href={item.href} rel="noreferrer">
                  <Contact>{item.link}</Contact>
                </a>
              ) : (
                <Contact>{item.link}</Contact>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function Skills({ groups, style }: { groups: { group: string; skills: { name: string }[] }[]; style: PageCopy["look"]["skills"] }) {
  return (
    <div className="page-skills">
      {groups.map(({ group, skills }) => (
        <div key={group} className="page-skill-group">
          {group && <h3 className="page-skill-group-title">{group}</h3>}
          <Words words={skills.map((skill) => skill.name)} style={style} />
        </div>
      ))}
    </div>
  );
}

/** Single words, such as skills: each on a chip, or all on one line. */
function Words({ words, style }: { words: string[]; style: PageCopy["look"]["skills"] }) {
  if (style === "LINE") return <p className="page-skill-line">{words.join(" · ")}</p>;
  return (
    <ul className="page-chips">
      {words.map((word, index) => (
        <li key={index} className="page-chip">
          {word}
        </li>
      ))}
    </ul>
  );
}

/** A section the user made, in its format (#298). */
function CustomSection({ section, style }: { section: ResumeContent["customSections"][number]; style: PageCopy["look"]["skills"] }) {
  if (section.format === "INLINE") return <Words words={section.items.map((item) => item.title)} style={style} />;
  if (section.format === "LINES") return <Lines items={section.items.map((item) => ({ id: item.id, text: item.title, link: item.link, href: item.href }))} />;
  return section.items.map((item) => (
    <Fragment key={item.id}>
      <Entry title={item.title} titleHref={item.href} place={item.subtitle} dates={item.dates} points={item.bullets} />
    </Fragment>
  ));
}
