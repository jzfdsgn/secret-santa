# Secret Santa Site: Spec

Status: draft, decided through interview on 2026-11-28. Style guide still to come.

## 1. Goal

A small, whimsical website for a family Secret Santa (about 15–20 people, mostly on phones). Each person gets one personal link where they fill out a short form. Once everyone has submitted, names are drawn automatically. The same link then reveals who they drew, along with that person's answers. The organizer also takes part, so the pairings are hidden from the organizer by default.

### Non-goals
- No PDFs, and no emails or texts sent automatically. The organizer copies the links and sends them by hand.
- No paid domain or paid hosting.
- No protection against an organizer who sets out to cheat. The organizer owns the Google Sheet and can always dig into the data. We rely on the honor system.

## 2. Architecture

**Why two parts:** GitHub Pages only serves files. It can't save anyone's answers. A free Google Apps Script attached to a Google Sheet acts as a tiny backend (the server part that stores data). The site talks to it over the web.

| Piece | Role | Cost |
|---|---|---|
| **GitHub Pages** (static HTML/CSS/JS) | Everything people see: form, waiting screen, reveal, admin page | Free (`username.github.io/secret-santa`) |
| **Google Apps Script web app** | A small API (a set of web addresses the site sends data to and reads data from). It saves answers, runs the draw and checks the admin passcode | Free |
| **Google Sheet** | The database. One tab per kind of data | Free |

Notes:
- The GitHub repo can be public, because it holds no family data. Everything private lives in the Sheet.
- Because the site's code is public, **every secret check (passcode, tokens) happens in Apps Script**, never in the browser.
- Apps Script responses take about 1–2 seconds, so the UI needs friendly loading states (see §7).
- No frameworks. Plain HTML, CSS and a little JavaScript, so the code stays readable and easy to tweak.

### Sheet tabs

| Tab | Columns |
|---|---|
| `Participants` | id, listName (the organizer's entry), token (long random code), submittedAt, updatedAt |
| `Responses` | participantId, displayName, colors, animal, moviesShows, sportsTeam, character, drinks, snacks, shopping, restaurants, hobbies |
| `Exclusions` | personA, personB (never matched in either direction) |
| `Pairings` | giverId, receiverId, drawId. Kept on a separate tab so the organizer doesn't see it while browsing responses |
| `Settings` | adminPasscodeHash, budget, exchangeDate, location, note, drawStatus, drawId, drawnAt |
| `Views` | participantId, drawId, firstRevealedAt (used for the "first time" reveal and the "plot twist" notice) |

Pairings can't be fully hidden from the Sheet's owner. Storing them on their own tab and by ID instead of name keeps an accidental glance from spoiling anything.

## 3. Links and identity

- **One shared sign-up link** for the group chat: `…/secret-santa/`. Anyone with it can fill out the form (open sign-up). There's no list prepared in advance.
- Sending the form creates that person's spot and a long, random **private code** (token). Their device remembers it (browser storage), so the shared link opens straight to their own page next time. The address bar switches to their **private link** `…/secret-santa/?t=<token>`, and their page offers "Copy my link" for other devices.
- Names must be unique (ignoring capitals). A duplicate gets "Someone named X already signed up… add a last initial." This also stops accidental double sign-ups.
- "Not Pam? Sign up" on someone's page makes a shared phone or tablet forget them and opens the blank form.
- The private link moves through the stages: waiting → reveal.
- Opening a private link with an invalid code shows "This sleigh took a wrong turn" with a button to the sign-up form. If a *remembered* code stops working (removed, or Start over), the page quietly forgets it and shows the form.
- The organizer can copy anyone's private link from Santa HQ (for people who lose theirs). This is part of the honor system.

## 4. Participant experience

### 4.1 Form
Field labels are draft wording that we'll tune with the style guide.

| Field | Required | Notes |
|---|---|---|
| Name | ✅ | The name their giver sees, and their name on the organizer's list. Must be unique. |
| Favorite colors | ✅ | |
| Favorite place to shop (online or in person) | ✅ | |
| Favorite restaurants | ✅ | |
| Favorite snacks / candies | ✅ | |
| Favorite movies / shows | ✅ | |
| Favorite animal | optional | |
| Favorite drinks (alcoholic or otherwise) | optional | |
| Favorite sports team(s) | optional | Shown next to the character field. People can fill in either, both or neither. |
| Favorite character / cartoon | optional | |
| Hobbies | optional | |

- Mobile-first: one column, large tap targets, and the right keyboard for each field.
- Short inline errors on empty required fields. No error scolding before the person has typed anything.
- **Submit animation:** a burst of snow and confetti over a thank-you message ("Your list is off to the North Pole!"), then the screen moves to the waiting view.
- **Editing:** people can change their answers at any time, even after the draw, using an "Edit my answers" button on their page. Their giver always sees the latest version.

### 4.2 Waiting view (submitted, not all in yet)
- Progress shown without names, e.g. "12/18 elves have checked in," plus a full-width striped progress strip under the header. Without a headcount there's no total, so it shows "12" and no strip. The strip disappears once everyone is in.
- Event details (budget and a note).
- Their own answers, with an Edit button.

### 4.3 Reveal (after the draw)
- **First view:** a **scratch-off card**. People drag a finger (or mouse) to scratch off a frosty layer and reveal the name of the person they drew. Once about 50% is scratched, the rest clears with a small celebration.
- **Accessibility fallback:** a "Tap to reveal" button. Under reduced-motion settings (an operating-system setting that turns down animation), the reveal becomes a simple fade.
- **Later views:** the match is shown right away, with a "Replay reveal" button.
- Below the reveal:
  - **Their match's answers**, in the same label/value rows as "Your answers". The reveal itself sits on the green band.
  - Event details.
  - Their own answers, with Edit, and their private link.
- **After a re-draw or a naughty-mode switch:** a banner says "Plot twist! The elves reshuffled. Here's your new match," and the scratch-off plays again.

## 5. Organizer (admin) experience

- The admin page lives at `…/secret-santa/admin.html` and asks for a **passcode**. Apps Script checks the passcode and returns a session key that lasts for a while, so the organizer isn't asked on every screen.
- **Setup**
  - **Copy sign-up link** (or Share…) to paste in the group chat.
  - Event details: budget, an optional **headcount**, and a free-text note (shown like a pull quote).
  - Enter exclusion pairs (couples or households) by picking two names, once people have signed up.
- **Tracking**
  - A list of everyone who has signed up, with a **Copy link** button for their private link. People can be renamed or removed (e.g. a duplicate). The list is searchable, since there are 15–20 people.
  - The organizer can see everyone's *answers*, which is harmless. The page never shows *who drew whom* unless the organizer asks.
- **Draw**
  - **Automatic, if a headcount is set:** the sign-up that reaches the headcount triggers the draw on the server.
  - **By hand:** "Draw names now" whenever 2 or more people are in.
  - The status shows "5/9 elves are in," then "Names have been drawn!"
- **View pairings:** a button that requires confirmation ("This will spoil the surprise for you. Are you sure?"). Nobody is notified when the organizer looks. The pairings are shown only for that screen and aren't saved in the browser.
- **Re-draw:** used when someone drops out or joins. It's a button with a strong warning that every match may change. It runs a new draw with a new `drawId`. Anyone who had already seen their match gets the "Plot twist" notice.
  - Someone who signs up after the draw sees "Making room at the table" until the organizer presses Re-draw. A re-draw never runs automatically after the first draw.
- **Naughty mode:** after peeking, the organizer can turn on naughty mode (with a confirm) and pick a new match for any giver. Whoever had that person takes the giver's old match, so everyone still has exactly one. Switches that would give someone their own name are blocked, and a switch that breaks a "never pair" rule is allowed with a warning. Only the two givers whose match changed get the "Plot twist!" and a fresh scratch card.

## 6. Draw rules

- **One big loop:** everyone is shuffled into a single circle, and each person gives to the next person in it. No one draws themselves, and no small separate circles form, so the exchange feels connected.
- Exclusion pairs are never adjacent in the loop, in either direction.
- How it works: shuffle, check the rules, and retry until a loop works (up to a few thousand tries, which is instant for 20 people). If no valid loop exists, the draw doesn't run and the admin page explains why, e.g. "Too many exclusions around Maria."
- The draw runs on the server with a lock so two people submitting at the same moment can't trigger two draws.

## 7. Polish and feel

- The visual style comes from the organizer's style guide (still to come). The interactions in §4 are fixed. Colors, fonts and illustrations follow the guide.
- Loading states have personality, e.g. "Checking the list twice…", which covers the 1–2 second wait for Apps Script.
- Ambient touches are light, such as a soft snowfall in the background. They pause when reduced motion is on.
- Everything works on recent iOS Safari and Android Chrome at 360px width and up.

### 7.1 Visual system (expanded from the Paper style tiles and moodboard)

**Direction.** A bold, editorial poster. Big condensed headlines, full-width color bands instead of cards, a few hand-drawn squiggles, and a full-width striped progress strip under the header. Grouping comes from type, spacing and color, not boxes. Icons are rare: only "more", "close" and an arrow. No custom illustrations.

**Fonts** (Google Fonts): **Boldonse** for headlines, labels, buttons and the big check-in count. **Inter** for body text, answers and inputs. Boldonse has tall built-in spacing, so line heights are set explicitly (about 1.14 for headlines, 1.2 for section titles).

**Colors.** The style-tile swatches are the 500s. Lighter and darker steps were generated from each one (in `assets/css/styles.css`).

| Family | Steps | Base (500) | Main uses |
|---|---|---|---|
| Snow / Midnight | — | #FAFAFA / #040527 | Page background / text, header, rules, sticker shadows |
| Pine | 100–800 | #24B37E | Buttons, wishlist band, progress, "drawn" status |
| Cranberry | 100–700 | #C12946 | Ticker, section numbers, the match's name, danger actions, celebration takeover |
| Apricot | 100–700 | #FFA85B | Header headline, stickers, scratch-card ribbon, squiggles |
| Cream | 100–700 | #F3DFC9 | Event details band, bonus-clues band, admin event form |
| Slate | 100–700 | #757D97 | Secondary text (600+), thin dividers (300) |

**Contrast rules** (WCAG AA):
- Pine surfaces get **midnight** text (7.4:1). White on pine is only 2.6:1, so it's never used.
- Secondary text is slate-600 on snow (5.5:1) and slate-700 on cream. Slate-500 is placeholders and decoration only.
- Cranberry-500 is fine for text on snow (5.5:1). Small cranberry text on cream uses cranberry-600.
- Apricot only appears as a surface (with midnight text) or as text on midnight.

**Type scale** (fluid between phone and desktop): Display XL 44–80 (page headline) · Display L 40–64 (match name) · Display M 30–44 (section titles) · Display S 22 · Display XS 16 (labels, buttons) · Body L 18 · Body 16 · Small 14 · Caption 12 caps.

**Text size and accessibility:** type sizes are in rem, so they follow the browser's text-size setting. Big display sizes are also capped by screen width so long words never run off a phone, and layout breakpoints are in em so larger text switches to the stacked layout sooner. Long placeholder hints truncate with "…" instead of wrapping. Checked at 100%, 150% and 200% text on a 375px-wide phone with no sideways scrolling.

**After the draw:** the header is hidden. The first reveal is a full screen of green with the scratch card; afterward the green band shows the match's name, followed by the other sections.

**Shape and space:** 4px spacing base, sections 48px apart. Inputs are underlined, not boxed. Buttons are pills with a 2px midnight outline and an offset "sticker" shadow that presses in when tapped. The header sticker, test-mode flag and scratch card are slightly tilted.

## 8. Privacy and security summary

| Threat | Protection |
|---|---|
| A family member guesses another person's link | Tokens are long and random |
| A family member finds the admin page | A passcode, checked on the server |
| The organizer accidentally sees the pairings | They are hidden by default behind a confirmation step, kept on a separate Sheet tab and stored by ID |
| The organizer deliberately cheats | Not prevented (honor system) |
| Answers end up in the public repo | They can't. The repo holds code only |

## 9. Setup steps for the organizer (to document in a README)
1. Create the Google Sheet and paste in the Apps Script code.
2. Deploy the script as a web app ("Anyone" can access it) and copy its URL into the site's `config.js`.
3. Push the site to GitHub and turn on Pages.
4. Open the admin page, set the passcode, then add participants, exclusions and event details.
5. Copy each person's link and send it.

## 10. Open items
- **Style guide** from the organizer: colors, fonts, illustration style and tone of voice.
- Final wording for the form labels and playful messages.
- The list of participants and the exclusion pairs (entered on the admin page, not in code).
