# 70.30 site: design notes

Working notes for the remake of the pages in this folder (three pages and a 404). Keep them in
step with the code.

## Brief

- **Subject:** 70.30, a platform a council switches on so retired tradespeople (mentors) and young
  apprentices do home services together for residents. Each service has a market price. The resident
  pays 70% of it, which goes to the mentor; the council pays the other 30%, which is the apprentice's pay.
  The platform takes nothing per job. Catalogue prices are market prices; the site shows what the resident
  pays (`split()` in site.js) with the market price under it.
  Swedish shows kronor: market price = euros × 11.25 (`SEK_PER_EUR` in site.js, mid-market December 2026),
  rounded to whole kronor, and the 70/30 split is in whole kronor too.
- **Audiences:** councils and parishes (`index.html`), residents who need a repair (`login.html`),
  mentors and apprentices who want to join (`acesso.html`).
- **Job:** councils book a demonstration; residents pick a service; mentors and apprentices sign up.
- **Languages:** Portuguese (default), English, Swedish.
- **Stack:** static HTML, one CSS file, plain JS modules, Three.js r187 self-hosted. No build step,
  so GitHub Pages can serve the folder as it is.

## Concept card

```
Idea:        Everything on the site is two parts that make one whole: 70 and 30.
Metaphor:    A carpentry joint (encaixe). Two pieces cut to fit each other.
Signature:   A 3D ring cut into a 70% piece and a 30% piece, held by dovetails. Drag it, tap a
             piece and it lifts out of the joint, tap again and it slots back.
Emotion:     "Oh, I can touch it", then "I get the model".
Motion verb: Join. Two parts arrive from opposite sides and meet at the seam.
Screenshot:  The green and orange ring next to the headline, with the orange piece half lifted.
```

Three concepts were weighed (originality / fit / feasibility / portability, 1 to 5, low
portability is better):

| Concept | Anchor | O | F | C | P |
|---|---|---|---|---|---|
| **A. Two parts, one whole** | the name is the split | 4 | 5 | 5 | 1 |
| B. The toolbox (a wall of tools you pick from) | the trades on offer | 3 | 4 | 4 | 3 |
| C. The parish in miniature (3D diorama) | the council as the place | 3 | 3 | 2 | 3 |

A wins because nothing else could carry that idea: the name is the mechanism. B survives inside it
as the 3D work-area picker on the residents page.

## How the idea shows up

| Where | 70 part | 30 part |
|---|---|---|
| Ring (hero, model section, home close, 404) | green piece | orange piece |
| Primary button | green label | orange arrow block, 30% of the width |
| Poster line "Um serviço, duas partes." (both model bands) | first 70% of the line in paper | last 30% in orange |
| Footer sign-off | "70." ends on the 70% line | "30" fills the 30% part |
| Split bar (logo underline, section rules, link hover) | green 70% | orange 30% |
| Photos (`.duo`) | left panel 70% | right panel 30%, a 4px seam between |
| Layout | wide column `7fr` | narrow column `3fr` |
| Role cards on `acesso.html` | mentor card | apprentice card |

Colour is a code, not decoration: **green is the mentor (70), orange is the apprentice (30)**.
On dark green grounds the 70 part turns to paper.

## Palette

| Role | Hex | Use |
|---|---|---|
| Paper (ground) | `#F3F1EA` | page ground |
| Paper 2 | `#E9E6DB` | panels, cards |
| White | `#FBFAF6` | inputs, raised cards |
| Green (ink, brand) | `#193730` | text, the 70 part, dark bands |
| Green deep | `#10241F` | text on orange, footer |
| Orange | `#FF7A2F` | the 30 part, fills only |
| Orange ink | `#B4470F` | small orange text on paper (4.8:1) |
| Muted | `#56655F` | secondary text (5.4:1 on paper) |
| Line | `rgba(25,55,48,.14)` | hairlines |

The app already uses this green (`theme-color #193730`) and an orange accent on the mentor
dashboard, so site and app stay one brand.

## Type

One family: **Bricolage Grotesque** (variable: optical size, width 75 to 100, weight 200 to 800),
self-hosted in `assets/fonts`. Display sizes run condensed (width 82) and heavy (720 to 800) with
tight tracking, text sizes run at normal width, weight 400. Numbers use tabular figures.

## Grid, shape, rhythm

- Wrap: 1320px max, side padding `clamp(20px, 4vw, 56px)`. Equal left and right edges.
- Splits are `7fr 3fr` or `3fr 7fr`. Stacked under 900px (see Pages for the other widths).
- Radius: 12px for controls and cards, 22px for large panels and photos, 36px for the phone.
- Section rhythm: paper, dark green band, paper, paper 2, paper, dark close. No two neighbours
  share a layout family.

## Motion language

- Verb: **join**. `[data-join]` moves its two parts 14px toward each other on reveal.
- Ease: `cubic-bezier(.2,.8,.2,1)`. Small things 180ms, panels 420ms, the ring settles on a spring.
- One clock: a single `requestAnimationFrame` loop in `assets/js/gl.js` drives every 3D stage and
  reads scroll there. No scroll listeners.
- Idle: the ring sways a few degrees and the orange piece breathes in its socket. Tools bob.
  Where the ring fills most of the screen's width (a phone) it sways less than half as far: the
  same angle is a far larger share of what is in view there.
- The account page (`acesso.html`) is still at rest by decision: it is a form, and nothing should
  move beside a field someone is typing in. Its life is in the hovers and the two role cards.
- Hover, one treatment per role: a button rests with its joint open (8px, 6px on small ones) and
  closes it under the pointer or keyboard focus while the arrow runs on, text links swap the plain rule for
  the 70/30 rule, chips lift and take a tint, language buttons lift onto a ground of their own,
  steps pull number and text together, an area tile turns green and its tool tilts toward the
  pointer.
- The buttons that lift a piece (the legend under the ring, the two amounts of the residents'
  calculator) carry a key: a small square in the piece's colour with an arrow out of the joint.
  Pointing at one, or tabbing to it, tints the button and already tugs its piece in the ring;
  pressing floods the button and turns the arrow round.
- The ring leans after the pointer but never turns flat to the camera: from its left, where the
  text and the buttons are, it gives way a third as much. Flat on, it loses its sides and its
  green goes grey.
- Page to page: the new page arrives as two parts, 70 from the left and 30 from the right, that
  close at the seam over the old page while it pales. The header cross-fades in place (CSS view
  transitions, 640ms with a run-up before the house settle, skipped under reduced motion and in
  browsers without them).
- The ring's springs are stepped in 60ths of a second whatever the frame rate, so a slow phone
  drops frames instead of slowing the entrance down.
- The ring at the end of the home page arrives apart and its piece seats itself 0.4s after the ring
  is 60% in view (`data-ring="apart" data-dock`; site.js sets `data-docked`). Under reduced motion it
  is drawn joined.
- Reduced motion: no idle, no intro, no pointer tilt. The 3D is drawn as a still frame and
  redrawn only when the state changes. All content is visible without animation.
- No WebGL: an SVG ring and flat icons stand in. Every control still works.

## Pages

```
index.html (councils)
  hero        [ headline | ring ]  legend: 70% mentor / 30% aprendiz. On wide screens the two
              columns share rows, so the button row and the legend stand on one line
  modelo      dark band: poster line across the grid; price slider and catalogue shortcuts ->
              split bar with amounts | 3 points
  programas   two duo photos, 70/30 then 30/70, four 3D tools (2 x 2) in the trades list
  passos      three steps | one photo that changes with the step (the third: hands on a pipe)
  plataforma  ledger of what the council gets and what people get | phone with an app screen
  faq         details list
  close       dark band + mailto | the ring again, arriving apart and joining

login.html (residents)
  hero        [ headline, lede, 12 tools grid 7 | service panel 3, sticky, from the top ]
  passos      three steps | phone with app screens
  modelo      dark band: poster line; calculator (each amount is a button that lifts its piece) | ring
  confianca   duo photo (mentor and apprentice at a kitchen sink) + three guarantees
  juntar      mentor card 7 | apprentice card 3
  faq
  close       dark band with a 3D tap that drips

acesso.html   sign-in form, "Escolhe o teu lado." with role cards 7/3, a line for residents,
              register and reset dialogs
footer        the info and the email beside a "70.30" set as wide as the grid on the seam, a split
              bar under it, then the links under the 70 part and the small print under the 30. The
              note about AI pictures only on the two pages that have pictures
404.html      the ring with its orange piece out of the joint, and a chip that joins it
```

Widths: the header collapses to a menu at 1080px and keeps its call to action beside the menu
button. Under 641px the languages move into the menu and the call to action takes its short label
("Agendar demo"); under 360px only the logo and the menu button stay. The tool picker stacks above
its panel at 1080px. From
1081 to 1279px the picker runs 6/4 with three tools a row so the panel keeps its width. Splits and
role cards stack under 900px. In every 7/3 pair that holds an amount, the 30 part never gets
narrower than its own number; under 470px of calculator width the amounts say "mentor" and
"aprendiz" instead of "para o mentor" and "para o aprendiz". On short wide screens (under 780px
tall) the residents' service panel keeps its button in view and scrolls its services inside.

The header keeps its logo and links in the same place on every page: links beside the logo, the
page's button and the language switch at the right edge (the account page and the 404 have no button).

Account links: `acesso.html#register-client`, `#register-mentor` and `#register-mentee` open the
matching dialog. `acesso.html#mentor` and `#apprentice` (the footer's "Ser mentor" and "Ser
aprendiz") land on the role cards. They are hash links so they survive any host and any redirect.

Sign-in is not wired up: the two Supabase values in the script at the end of `acesso.html` are still
placeholders. Until they are filled in, the page fetches nothing from outside the site and a
submitted form answers that accounts are not active yet. Once they are filled in, the page loads
the Supabase library by itself.

## Editing the pages

- There is no build step. The header, the phone menu and the footer are repeated in each of the four
  HTML files, so a change to any of them goes in all four.
- Portuguese is the markup. Every visible string carries a `data-i18n` key, and its English and
  Swedish text live in `assets/js/i18n.js`. Change the three together.
- A visitor who chose English or Swedish must not see the Portuguese markup flash by on a slow
  load. The first script in each page's `<head>` adds `i18n-wait` to `<html>` when that choice is
  saved, the stylesheet hides the body while it is there, and `site.js` removes it once the words
  are in (after 2 s at the latest, should the script never arrive). Keep that script in the head.
- Services, prices and durations come from `assets/js/catalogue.js`, for the tool picker, the
  service panel and the calculator shortcuts.
- The two amounts of the calculator are set in the proportion of the split: the 30 is three
  sevenths the size of the 70, both sized from the calculator's own width (container units, with a
  viewport fallback before them in the stylesheet). The largest amounts (245,00 € and 105,00 € at
  350 €) still fit their cards at 1440px.
- The poster line and the footer's "70.30" are sized from one number each, the text's width in
  ems (`--fit` on `.poster`, `--w30` on `.foot__mark`). site.js measures it when the font is in and
  when the language or the width changes; the stylesheet carries the Portuguese values for a page
  without scripts. The poster line is the heading plus a silent copy over it: the heading shows
  the first 70%, the copy the last 30% (`clip-path`), so screen readers read it once.
- A photograph in a 7/3 frame should have its seam fall between people, not through one. The
  village square does it with `duo--left` (one `object-position` for the tall crop, one for the
  wide crop under 900px); the pipe close-up keeps the wrench and both hands with `duo--work`, the
  kitchen pair keeps both faces in the 70 panel with `duo--pair`.
- A button whose visible words are shorter than its purpose ("Criar conta" on a role card) keeps
  the full purpose in `aria-label`, and that label starts with the visible words, in the three
  languages.
- The ring's canvas is 16% larger than the ring's box, and its outer rim fades out; the shadow
  also thins out from 30% of the canvas's half-width to nothing at its edge (in the shadow
  material, gl.js), so a lifted piece and its shadow never end in a straight line. A piece lifts 0.78 at most (the 404 and the
  entrance): higher than that and it reaches the edge of the canvas.
- The share image is `assets/img/og.jpg` (1200 x 630). Its meta tag uses a relative address; switch
  it to the full public address once the site has one, and add a canonical link and a sitemap then.

## Content rules

- Sentence case. No dashes in visible copy. Buttons are a verb and an object.
- No invented proof: no ratings, review counts, city counts or testimonials. Prices and the list of
  services come from the app's own catalogue (`70-30-app/client/src/data/mockData.js`).
- App screens are real captures of the app running locally, in Portuguese.
- Photos are the existing AI-generated illustrations, converted to WebP. Replace them with real
  photography when it exists; file names in `assets/img` can stay.

## Genericness test

Changed after asking "would a generic model land here?": the cream ground with a serif headline
became paper with a condensed grotesque; the photo hero became a touchable object; icon cards for
the trades became 3D tools; the equal three-card rows became 70/30 splits; the gold accent became
the apprentice's orange with a meaning attached.
