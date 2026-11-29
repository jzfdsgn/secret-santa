# Family Secret Santa

A small, whimsical Secret Santa site. Everyone gets a personal link where they fill out a form. When the last person submits, names are drawn automatically, and the same link reveals their match with a scratch-off card.

- **Organizer page:** https://bigbountycards.com/secret-santa/admin.html
- **Data:** the Google Sheet named "Secret Santa" in your Google Drive. Who drew whom is on a hidden tab called `Pairings`.
- **Full design spec:** [specs/secret-santa-site.md](specs/secret-santa-site.md)

## Running it each year

1. Open the organizer page and sign in with your passcode. The first visit asks you to create one.
2. Fill in the gift exchange details: budget, a note, and (optional) the **headcount**. With a headcount, names are drawn automatically once that many people sign up. Without one, you tap **Draw names now** yourself.
3. Tap **Copy sign-up link** and paste it in the family group chat. Everyone uses the same link. Fill it out yourself too.
4. Each person's phone remembers them after they send the form, and their page shows a private link for other devices. If someone loses theirs, tap **Copy link** next to their name.
5. Add any "never pair these" couples once they've signed up (before the draw).
6. If someone drops out or joins late, use **Re-draw** at the bottom of the organizer page. To hand-pick a match, peek at the pairings and turn on **Naughty mode**. Only the two people affected get a "Plot twist!".
7. Next year, choose **Start over** to wipe everything except your passcode. The sign-up link stays the same.

## How it's built

- **Website:** plain HTML, CSS and JavaScript, hosted free on GitHub Pages (`index.html`, `admin.html`, `assets/`).
- **Backend:** Google Apps Script attached to the Sheet (`backend/`). The website talks to it over the web. All the rules, like the draw and passcode checks, are in `backend/core.js`.
- **Test mode:** start at `admin.html?mock=1`. Add pretend people there and copy their links, which also carry `?mock=1`. Test mode runs the same logic, but saves to your browser instead of the Sheet.

## Changing the backend code

When you edit `backend/`, upload the changes and update the live deployment so the existing URL keeps working:

```bash
clasp push --force
```

```bash
clasp create-deployment -i AKfycby5NbjFzD27bC_qhLfAe8VubbLbQkltR8f4UelsJTteR60_g9OT5zrmIPMuUJZH4U18 -d "update"
```

Changes to the website go live a minute or two after a `git push`. Cloudflare keeps scripts and styles cached for hours, so whenever you change anything in `assets/` or `backend/core.js`, bump the `?v=…` number on every file reference in `index.html` and `admin.html`. Browsers then fetch the new files within about 10 minutes.
