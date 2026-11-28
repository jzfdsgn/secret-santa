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

- **One personal link per person:** `…/secret-santa/?t=<token>`. The token is long and random (unguessable), so it works as the person's key.
- The same link changes with the stage:
  1. **Before they submit:** the form.
  2. **After they submit, before the draw:** the waiting screen.
  3. **After the draw:** the reveal and their match's answers.
- Opening a link with a missing or invalid token shows a friendly "This sleigh took a wrong turn" page.
- The organizer can open everyone's links (they send them). This is part of the honor system.

## 4. Participant experience

### 4.1 Form
Field labels are draft wording that we'll tune with the style guide.

| Field | Required | Notes |
|---|---|---|
| Name | ✅ | Prefilled from the organizer's list and **editable**. People can change it to a nickname, and their giver sees this name. |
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
- Progress shown without names, e.g. "12 of 18 elves have checked in," with a playful progress bar.
- Event details (budget, date, location, note).
- Their own answers, with an Edit button.

### 4.3 Reveal (after the draw)
- **First view:** a **scratch-off card**. People drag a finger (or mouse) to scratch off a frosty layer and reveal the name of the person they drew. Once about 50% is scratched, the rest clears with a small celebration.
- **Accessibility fallback:** a "Tap to reveal" button. Under reduced-motion settings (an operating-system setting that turns down animation), the reveal becomes a simple fade.
- **Later views:** the match is shown right away, with a "Replay reveal" button.
- Below the reveal:
  - **Their match's answers**, laid out as readable cards for shopping.
  - Event details.
  - Their own answers (collapsed), with Edit.
- **After a re-draw:** a banner says "Plot twist! The elves reshuffled. Here's your new match," and the scratch-off plays again.

## 5. Organizer (admin) experience

- The admin page lives at `…/secret-santa/admin.html` and asks for a **passcode**. Apps Script checks the passcode and returns a session key that lasts for a while, so the organizer isn't asked on every screen.
- **Setup**
  - Enter or edit the participant list (names). This creates the tokens.
  - Enter exclusion pairs (couples or households) by picking two names.
  - Event details: budget, exchange date, location and a free-text note.
- **Tracking**
  - A list of every participant showing submitted ✓ or pending, with a **Copy link** button. The list is searchable, since there are 15–20 people.
  - The organizer can see everyone's *answers*, which is harmless. The page never shows *who drew whom* unless the organizer asks.
- **Draw**
  - **Automatic:** the last person on the list to submit triggers the draw on the server.
  - The status shows "Waiting on N people," then "Names drawn on Dec 3 ✨."
- **View pairings:** a button that requires confirmation ("This will spoil the surprise for you. Are you sure?"). Nobody is notified when the organizer looks. The pairings are shown only for that screen and aren't saved in the browser.
- **Re-draw:** used when someone drops out or joins. It's a button with a strong warning that every match may change. It runs a new draw with a new `drawId`. Anyone who had already seen their match gets the "Plot twist" notice.
  - If someone is added after the draw, the organizer adds them, sends their link and presses Re-draw once that person has submitted. A re-draw never runs automatically after the first draw.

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

### 7.1 Visual system (expanded from the Paper style guide)

**Fonts** (Google Fonts): **Lilita One** for headlines, names and big moments. **Inter** for body text and forms. **Icons** use Google **Material Symbols Rounded**, because its rounded strokes match Lilita's chunky, friendly shapes.

| Token | Hex | From guide? | Role |
|---|---|---|---|
| `--snow` | #FAFAFA | ✅ | Page background, cards |
| `--midnight` | #040527 | ✅ | Main text, dark night-sky hero sections |
| `--cream` | #F3E3D3 | ✅ | Warm surfaces, the form "paper", the scratch-off card |
| `--pine` | #39916B | ✅ | Success, progress bar, decorative leaves |
| `--pine-deep` | #2B6E51 | new | Pine-colored *text* and links (passes contrast) |
| `--cranberry` | #9D3F49 | ✅ | Primary buttons (white text), ribbons |
| `--cranberry-deep` | #7E3039 | new | Pressed/hover state for buttons |
| `--apricot` | #FEB679 | ✅ | Highlights, the "your match" badge, confetti, glow |
| `--slate` | #6F7588 | ✅ | Secondary text (16px+ only), borders, placeholders |
| `--frost` | #E6E8EE | new | Input borders, dividers, the scratch layer's sheen |

**Contrast rules.** These are checked against WCAG (the standard readability guidelines):
- White text goes on cranberry (about 7:1, fine at any size). It isn't used on pine for small text (about 3.9:1), only for large bold labels.
- Midnight text works on every light color.
- Slate is used only on snow and only at 16px or larger. On cream it's too faint, so secondary text there uses midnight at 75% opacity.

**Type scale** (mobile; grows slightly on wide screens): Display 40/44 Lilita (the revealed name) · H1 32/36 Lilita · H2 24/30 Lilita · Body 16/24 Inter · Label 14/20 Inter Medium · Small 13/18 Inter.

**Shape and space:** 8px spacing grid. Rounded corners: 12px on inputs, 20px on cards, full pill shape on buttons. Shadows are soft and warm (midnight at about 8%), like paper lifting off a table. Buttons have a slight "press-down" squish when tapped.

**Mood:** cozy night sky over a snowy paper craft. A midnight header with gentle snowfall sits over warm cream and snow content cards. Confetti uses apricot, cranberry, pine and snow.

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
