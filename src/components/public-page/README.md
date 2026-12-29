# Styling a public page

A profile's public page has a **Your own CSS** field on its Look tab. This is what that CSS can rely on. The names below stay the same from version to version; anything else on the page (other classes, `style` attributes, the order of elements inside an entry) can change.

Your CSS always wins over the page's own. The built-in styles are in a cascade layer (`@layer public-page`), and yours are in none, so a plain `.page-name { … }` is enough: no `!important`, no long selectors.

```css
:root {
  --page-accent-text: light-dark(#0b5d8a, #8fd0f5);
}

.page {
  --page-width: 640px;
}

.page-section-title {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.9rem;
}

[data-section="skills"] .page-chip {
  border-radius: 4px;
}
```

## Properties

Set the colors and fonts on `:root`, and the sizes on `.page`.

| Property | What it is |
|---|---|
| `--page-accent` | The color: the Banner design's band, and what the tint is mixed from |
| `--page-on-accent` | Text on top of it |
| `--page-accent-text` | The color for small text and links, darkened or lightened until it reads |
| `--page-background` | The page |
| `--page-ink` | Its text |
| `--page-muted` | Quieter text: dates, places, notes |
| `--page-line` | Lines and borders |
| `--page-tint` | Behind a skill's chip |
| `--page-head-font`, `--page-body-font` | The two fonts |
| `--page-width` | How wide the text gets |
| `--page-gap`, `--page-entry-gap` | Between sections, and between entries |
| `--page-radius`, `--page-card` | The Cards design's corners and cards |

The page is light, dark or whatever the visitor's device is set to, as chosen under **Light or dark**. `light-dark(light, dark)` gives a color for each.

## Classes

| Class | What it is |
|---|---|
| `.page` | The whole page. `data-design` is `column`, `sidebar`, `banner` or `cards`; `data-scheme` is `light`, `dark` or `auto`; `data-spacing` is `compact`, `comfortable` or `airy` |
| `.page-frame` | The middle, which holds the header and the sections |
| `.page-header`, `.page-intro` | Who it is: the photo, and the text next to it |
| `.page-photo` | The photo. `data-shape` is `circle`, `rounded` or `square` |
| `.page-name`, `.page-headline` | The name and the line under it |
| `.page-contacts`, `.page-contact` | The contact details, and each one |
| `.page-nav` | The Sidebar design's list of sections |
| `.page-main` | All sections |
| `.page-section` | A section. `data-section` says which: `summary`, `experience`, `volunteering`, `projects`, `education`, `certifications`, `publications`, `skills`, `languages`, or `custom-…` for one you made. `data-lead` is on a summary that opens the page, whose title only screen readers get |
| `.page-section-title`, `.page-section-body` | Its title, and what's in it |
| `.page-summary` | A paragraph of the summary |
| `.page-entry` | A role, project, degree or certificate |
| `.page-entry-head` | The entry's first lines, a grid of the three below |
| `.page-entry-title`, `.page-entry-place`, `.page-entry-dates` | What it was, where, and when |
| `.page-entry-note`, `.page-entry-points` | The line about it, and its points |
| `.page-entry-skills`, `.page-entry-skills-label` | The skills used in it, and the word before them |
| `.page-skills`, `.page-skill-group`, `.page-skill-group-title` | The skills, by group |
| `.page-chips`, `.page-chip` | Skills as chips |
| `.page-skill-line` | Skills as a line of text |
| `.page-languages`, `.page-language` | The languages: a `dt` with the name and a `dd` with the level |
| `.page-lines`, `.page-line` | Publications, and lines in a section you made |

With **The resume in its theme**, `.page` also has `.page-resume`, and the resume is on `.page-sheet` inside it. The resume itself is drawn by its theme, and has no names to rely on.

## What it can't do

- **Load anything.** No `@import`, no fonts from another site, and `url(…)` only with a picture written into it (`url("data:image/png;base64,…")`). A picture from another site would tell that site about everyone who opens your page. Dossier says so as you type, and the page's Content-Security-Policy stops the browser from loading such a thing whatever the CSS says.
- **Run code.** There's no JavaScript of your own on the page.
- **Show what you hid.** What isn't on the page isn't in it either: visitors get a copy with only what you chose.
- **Be endless.** It can have 50,000 characters.

## Sharing a look

**Save as a file** under *Share this look* makes a `….dossier-page-theme.json` with the design, its options, the color and fonts, and your CSS. Nothing from your profile is in it. Somebody else opens it on their own Dossier with **Open a theme file**, where it goes through the same checks.

## For developers

- [`public-page.tsx`](public-page.tsx) draws the page from a published copy and nothing else, for visitors (`/p/…`) and for the preview (`/page-preview/…`).
- [`public-page.css`](public-page.css) has the designs. The names above are what people's CSS and shared themes are written against: add to them, but don't rename or drop one.
- `src/lib/public-page/` has the choices, the copy, the checks on the CSS, and the theme file.
