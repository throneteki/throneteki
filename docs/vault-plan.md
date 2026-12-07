# The Vault (alt-art cards): plan

Premium alternate artwork for individual cards. Admins send an art to accounts, either directly or
with single-use codes. Players redeem arts to their account and choose which art each card uses.
Everyone at the table sees an owner's art, unless they have turned alt arts off for themselves.
Players can't upload art, and an art can never move to another account.

- **Mock-ups and diagrams:** [Alt-Art Cards Plan](https://claude.ai/artifact/T69mQTTbhkK5K2jECULccF)
  (shared page). This document is the working reference; where they differ, this document wins.
- **Names:** the UI calls the feature **Vault**. Code, tables and permissions say `altArt`
  (`alt_arts`, `AltArtService`, `canManageAltArts`), so the UI name can change without a migration.

## How to use this document

- Read it before working on the feature, and again after each phase. Tick each item only when it is
  built **and** checked, and list any gaps under the phase.
- Record every decision in [Decisions](#decisions) with its date. When a decision replaces an older
  one, strike out the old one (`~~…~~`) and say what replaced it.
- Review concerns go in [Review notes](#review-notes) as V1, V2, …, each marked **fix now** or given
  a phase.
- Raise open questions with the user rather than guessing, and move each answer into Decisions.
- Follow the repo guides: [docs/design.md](design.md) for every client screen,
  [docs/database.md](database.md) for migrations, and CLAUDE.md for commits and branches. Don't
  commit or open a pull request without asking.

## Goals

- Admins create an alt art for **one card code**, from an image URL. The server downloads and keeps
  the image, the same way it keeps card images.
- Admins send an art straight to accounts, or generate single-use codes (each can be locked to one
  account). Both can expire.
- Players are told by email and in the site, redeem the art, and pick which art each card uses
  across all their decks.
- Opponents and spectators see the owner's art on face-up cards. Any viewer can turn alt arts off for
  what **they** see.
- Sending is permission-gated. Each grant records who sent it, when it was sent, when it was
  redeemed, and who revoked it and why.
- Admins can see at a glance who has redeemed, who hasn't, and which codes are still unused, and can
  revoke.

## Not in this version

- A different art per deck (a deck editor panel; it would need a `deck_alt_art_selections` table).
- Grouping arts into bundles or campaigns.
- Multi-use codes (one code for many accounts). This would split codes out of `alt_art_grants`.
- A separate add-only audit log. For now the history lives on the grant rows (see Decisions).
- Players uploading art, or trading or gifting arts.
- Alt art for **title cards** (melee). Titles are shared game cards, not tied to one player's deck,
  so whose art they show needs its own decision.

## Decisions

| Date       | Decision                                                                                                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-25 | Everyone sees the owner's art; each viewer's **Show alternate art cards** setting (on by default) changes only what they see.                                                                                                     |
| 2026-11-25 | Delivery is both direct grants to accounts and generated codes.                                                                                                                                                                   |
| 2026-11-25 | Images come from a URL the admin gives (e.g. DigitalOcean Spaces). The server downloads the image once and serves it itself, like card images. No uploads.                                                                        |
| 2026-11-25 | Two permissions: `canManageAltArts` and `canSendAltArts` (see [Permissions](#permissions)).                                                                                                                                       |
| 2026-11-25 | An art is for **exactly one card code**. Redesigns and reprints with other codes need their own art. Faction cards (`stark`), agendas and plots are codes like any other. ~~Titles too.~~ Replaced 2026-12-03: no titles for now. |
| 2026-11-25 | ~~Arts are grouped into campaigns.~~ Replaced 2026-11-26: no campaigns. Each art has a **For** field: a TiT event (a row in `events`, shown by its name) or free text.                                                            |
| 2026-11-25 | ~~Global choice plus a per-deck override.~~ Replaced 2026-11-26: global choice only. Per-deck is under Not in this version.                                                                                                       |
| 2026-11-25 | Admins can revoke, with a required reason. Unclaimed grants and codes can expire. A code can be locked to one account. Codes are single-use.                                                                                      |
| 2026-11-26 | The feature is called **Vault** in the UI, for players and admins.                                                                                                                                                                |
| 2026-11-26 | The Vault page is a grid of owned arts in card-code order, without showing codes. Redeeming is a pop-up shown only when something is waiting.                                                                                     |
| 2026-11-26 | The hover preview shows a gold star in the corner for alt arts.                                                                                                                                                                   |
| 2026-11-26 | A revoked art, or a change of art, applies from the player's next game.                                                                                                                                                           |
| 2026-11-26 | Retiring an art stops new sends; owners keep it and can still use it.                                                                                                                                                             |
| 2026-11-26 | Only `canManageAltArts` can revoke. `canSendAltArts` can send and view tracking.                                                                                                                                                  |
| 2026-11-30 | Two new tables only: `alt_arts` and `alt_art_grants`. Codes are grant rows with a `code_hash`. The art in use is an `in_use` flag on the grant. No audit log table: the history is in the grant and art rows.                     |
| 2026-11-30 | Failed code attempts are rate-limited, and written to the server log (user, IP, reason, never the code). They are not stored in the database, and not in `abuse_events`, which is for ban evasion.                                |
| 2026-12-03 | No allowed-hosts list for image URLs. The admin form shows a preview of the image as soon as a URL is entered, or an error if it can't be found, reached or read. The server still refuses internal addresses.                    |
| 2026-12-03 | The Image URL field is disabled until a card is chosen. The preview is landscape for plots and portrait for everything else.                                                                                                      |
| 2026-12-03 | Title cards can't have alt art in this version (see Not in this version).                                                                                                                                                         |
| 2026-12-03 | Arts that aren't activated yet show a **Draft** chip wherever arts are listed in admin, and can't be picked in Send.                                                                                                              |
| 2026-12-03 | Redeeming a code for an art the player was also sent directly redeems the direct grant, and leaves the code unused for someone else.                                                                                              |
| 2026-12-03 | Codes locked to an account don't appear in that player's redeem pop-up or badge count. Otherwise the code would be pointless; they redeem it by typing it.                                                                        |
| 2026-12-03 | Every redeem failure is "Code not valid", except a valid code for an art the player already owns, which says so. The code stays unused.                                                                                           |
| 2026-12-03 | Arts go draft → active → retired, one way only. An art can't be deleted once it has grants (`ON DELETE RESTRICT`).                                                                                                                |
| 2026-12-03 | Only PNG and JPEG images: the image library on the server can't read WebP.                                                                                                                                                        |
| 2026-12-03 | Changing an art's image or card downloads it again under a new file name, so browsers never show a cached old image. Old files are left for games already running.                                                                |
| 2026-12-03 | Images are stored at 304×419 (419×304 for plots), cropped from the centre, the same size as card images.                                                                                                                          |
| 2026-12-03 | All IPv4-mapped IPv6 addresses are refused, along with private, loopback and link-local ones.                                                                                                                                     |
| 2026-12-03 | The badge and pop-up read the player's Vault from the server, not a count in the login token, which would go stale. The lobby tells a connected player to reload it when an art is sent.                                          |
| 2026-12-03 | The redeem pop-up never opens during a game; the badge shows instead. "Later" hides it until a new art arrives or the next visit.                                                                                                 |
| 2026-12-03 | Grant emails are sent in the background after the grant is saved, so sending to many players doesn't hold up the admin.                                                                                                           |
| 2026-12-03 | A game gets only the arts for the deck's own cards and faction, looked up when the deck is chosen.                                                                                                                                |
| 2026-12-03 | Cards that are face up but facedown-placed (such as a facedown attachment seen by its owner) carry no art; the board shows a card back for them anyway.                                                                           |
| 2026-12-04 | No art name. The **Occasion** (was For) names an art to players, with an optional description under it. Folded into the one Vault migration, so a live site runs a single migration.                                              |
| 2026-12-04 | Choosing an art in the Vault picker needs Save; Cancel leaves the art in use unchanged.                                                                                                                                           |
| 2026-12-04 | Retired arts are the archive: the Arts list hides them unless the Retired filter is chosen. There is no separate archive step.                                                                                                    |
| 2026-12-05 | Sending to accounts, and looking up usernames, needs `canManageUsers` on top of a Vault permission, in the API as well as the page. A sender without it can still generate codes.                                                 |
| 2026-12-05 | `/vault?mock=1` stays for design review, but only in development builds (`import.meta.env.DEV`).                                                                                                                                  |
| 2026-12-05 | One pull request for the whole `feature/vault` branch. It is not opened until the end-to-end check below has been run by hand. Helm templates are listed in it as unchecked.                                                      |
| 2026-12-03 | Grants keep an explicit `status` column (`pending`, `redeemed`, `expired`, `revoked`), so unique rules and the Tracking filters can use it.                                                                                       |
| 2026-12-03 | The art for a game is worked out when the player selects their deck and travels with the deck to the game node. The map of a player's arts is **never** sent to other players, as it would reveal what is in the deck.            |

## Terms

| Term     | Meaning                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------ |
| Art      | One alternate artwork for one card code (`alt_arts` row).                                                          |
| Grant    | One copy of an art: sent to an account, or waiting behind a code (`alt_art_grants` row).                           |
| Code     | The secret a player types to redeem a grant that has a `code_hash`. Shown once when generated.                     |
| Redeem   | The player accepts a grant. From then on they own the art.                                                         |
| In use   | The owned art that player's copies of the card show. At most one per player per card; none means the original art. |
| Occasion | What the art was given out for: a TiT event's name, or free text. Shown in gold under the card name.               |
| Retired  | An art that can't be sent any more. Owners keep it.                                                                |

## Data model

One migration, created with `npm run db:migrate:create`; then `npm run db:schema:dump`. Shape (final
SQL is written in phase 1):

```sql
CREATE TABLE alt_arts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id text NOT NULL UNIQUE,              -- random, URL-safe; the image file name
    card_code text NOT NULL,                     -- checked against cards / faction codes in code
    description text,                            -- optional line shown under the occasion
    artist text,
    source_url text NOT NULL,
    occasion_event_id bigint REFERENCES events (id) ON DELETE SET NULL,
    occasion_text text,                          -- free text, or a copy of the event's name
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'retired')),
    width integer, height integer,
    image_fetched_at timestamptz,
    created_by bigint REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_by bigint REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    retired_at timestamptz,
    UNIQUE (id, card_code)                       -- lets grants copy card_code safely
);

CREATE TABLE alt_art_grants (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    alt_art_id bigint NOT NULL,
    card_code text NOT NULL,
    user_id bigint REFERENCES users (id) ON DELETE CASCADE,   -- empty = code not used yet
    code_hash text UNIQUE,                                     -- empty = sent directly
    code_hint text,                                            -- last 4 characters
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'redeemed', 'expired', 'revoked')),
    in_use boolean NOT NULL DEFAULT false,
    sent_by bigint REFERENCES users (id) ON DELETE SET NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    email_sent_at timestamptz,
    expires_at timestamptz,
    redeemed_at timestamptz,
    revoked_by bigint REFERENCES users (id) ON DELETE SET NULL,
    revoked_at timestamptz,
    revoke_reason text,
    note text,
    updated_by bigint REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (alt_art_id, card_code) REFERENCES alt_arts (id, card_code),
    CHECK (user_id IS NOT NULL OR code_hash IS NOT NULL),
    CHECK (status <> 'redeemed' OR (user_id IS NOT NULL AND redeemed_at IS NOT NULL)),
    CHECK (status <> 'revoked' OR (revoked_at IS NOT NULL AND revoke_reason IS NOT NULL)),
    CHECK (NOT in_use OR status = 'redeemed')
);

-- One live grant per player per art
CREATE UNIQUE INDEX ON alt_art_grants (alt_art_id, user_id)
    WHERE user_id IS NOT NULL AND status IN ('pending', 'redeemed');
-- At most one art in use per player per card
CREATE UNIQUE INDEX ON alt_art_grants (user_id, card_code) WHERE in_use;
CREATE INDEX ON alt_art_grants (user_id, status);
CREATE INDEX ON alt_art_grants (alt_art_id, status);
CREATE INDEX ON alt_art_grants (status, expires_at) WHERE status = 'pending';
```

How each kind of row looks:

| Row                                  | `user_id` | `code_hash` | `status`   | `redeemed_at` |
| ------------------------------------ | --------- | ----------- | ---------- | ------------- |
| Sent to an account, not redeemed yet | set       | empty       | `pending`  | empty         |
| Code not used yet                    | empty     | set         | `pending`  | empty         |
| Code locked to a player              | set       | set         | `pending`  | empty         |
| Redeemed                             | set       | either      | `redeemed` | set           |

- **How it was sent** comes from `code_hash`: empty means Direct, set means Code (shown by
  `code_hint`).
- **Permissions** are added to the `Permissions` list in
  [UserService.js](../server/services/UserService.js) and to the `user_permissions` CHECK constraint,
  which the migration replaces (as `1794925856523_banners.sql` does).
- A user deleted (including unverified accounts cleaned up by `UserService`) takes their grants with
  them. Admin columns are set to null.
- **Occasion:** when an event is picked, `occasion_event_id` is set and its name is also copied
  into `occasion_text`, so the label survives if the event is deleted. Players see the event's current name
  while it exists.

## Rules the server enforces

- An art can be sent only while `active`. Drafts are invisible to players.
- An art can't be created for a title card.
- Only `draft` arts can be edited. Activating locks the art (card, image and text); a fix means
  retiring it and creating a new one. The admin confirms this in a dialog before activating.
- Sending directly skips usernames that already hold a live grant for that art, and reports them.
- Redeeming a code, in one transaction, with the grant row locked (`SELECT … FOR UPDATE`):
    1. find the row by `code_hash`;
    2. check: `status = 'pending'`, not expired, the art is `active` or `retired`, and `user_id` is
       empty or the caller;
    3. check the caller doesn't already own the art (else the code stays unused and they're told they
       already have it);
    4. set `user_id`, `status = 'redeemed'`, `redeemed_at`; set `in_use` if the caller has no art in
       use for that card.
- Redeeming a direct grant is the same from step 2, for the caller's own grant id.
- Every redeem failure tells the player only "Code not valid". The server log records the real
  reason.
- Redeeming needs a verified email.
- Choosing an art: clear `in_use` on the caller's other grants for that `card_code`, then set it on
  the chosen redeemed grant, in one transaction. "Original" clears them all.
- Revoking sets `status = 'revoked'`, `in_use = false`, `revoked_by`, `revoked_at` and the reason.
  Works on pending, redeemed and unused-code rows.
- Pending grants past `expires_at` become `expired` (a lobby timer, plus a check at redeem time).
- No endpoint ever changes `user_id` on a grant once it is set.

## Codes

- **Format:** 20 characters of Crockford base32 (about 100 random bits from `crypto.randomBytes`),
  shown as `XXXXX-XXXXX-XXXXX-XXXXX`.
- **Typing is forgiving:** case and dashes are ignored, and `O` is read as `0`, `I`/`L` as `1`.
- **Storage:** only `HMAC-SHA256(hmacSecret, normalisedCode)` and the last 4 characters. The full
  codes are returned once, in the generate response, for Copy and Download CSV.
- **Limits:** at most 500 codes per request. A locked code is generated one at a time.
- **Rate limits:** `altArtRedeemIpLimiter` (20 failures per 15 minutes) and
  `altArtRedeemUserLimiter` (10) in [rateLimits.js](../server/rateLimits.js), counting failures
  only, as `loginUserLimiter` does.

## Images

- **Any host:** there is no list of allowed hosts. The URL must be `http` or `https`.
- **No internal addresses:** the server resolves the host and refuses loopback, private and
  link-local addresses, and checks again on each redirect (at most 5). This keeps an admin URL from
  reaching services inside our network.
- **Limits:** 15 MB, 6,000 pixels a side, and 20 seconds for the whole download. Any 2xx status
  is accepted.
- **User-Agent:** a generic `Mozilla/5.0 (compatible; ImageFetch/1.0)`, naming no site or person.
  Some hosts (Wikimedia, some CDNs) refuse requests without one.
- **Preview:** `POST /api/alt-arts/image-preview` with `{ url, cardCode }` runs the same download and
  checks as saving, and returns the re-encoded image. It doesn't store anything. Errors are short
  and specific:
    - "Nothing at that address (404)" (404 or 410)
    - "The site refused the download (403). It may need you to be signed in." (401 or 403)
    - "The site is limiting downloads (429)", "The site had an error (5xx)", or "The site didn't
      send the image (status)" for anything else
    - "That address is a web page, not an image" (an HTML answer, such as a share page)
    - "Couldn't reach that address" (DNS, connection, timeout or refused address)
    - "That isn't an image we can read. Use a PNG or JPEG" (the server can't read WebP)
    - "That image is too large. The limit is 15 MB and 6,000 pixels a side."
- **Checks:** `readImageInfo` in [server/imageInfo.js](../server/imageInfo.js) checks type and size.
  Jimp (as in
  [CardgameDbImageSource.js](../server/scripts/fetchdata/CardgameDbImageSource.js)) re-encodes it to
  PNG at card size: 304×419, or 419×304 for plots.
- **Storage:** written to `altArts.imageDir` (default `public/img/alt-arts`) as
  `<public_id>.png`, a new name each time the image changes. Served by Express from `public/` in
  development, and by nginx from the `throneteki-alt-arts` volume in production.
- **Fresh environments:** `npm run fetch-alt-arts` downloads any missing image again from
  `source_url`, under its existing name.

## Permissions

| Action                                | `canManageAltArts`         | `canSendAltArts`           | Player      |
| ------------------------------------- | -------------------------- | -------------------------- | ----------- |
| Create, edit, activate or retire arts | ✓                          |                            |             |
| Generate codes                        | ✓                          | ✓                          |             |
| Send to accounts, look up usernames   | needs `canManageUsers` too | needs `canManageUsers` too |             |
| View tracking                         | ✓                          | ✓                          |             |
| Revoke, or delete an unused code      | ✓                          |                            |             |
| Redeem, choose arts                   |                            |                            | own account |

Checked on every route with middleware like `requireBannerManager` in
[banners.js](../server/api/banners.js). The client hides what the user can't do, but the server is
the gate.

## API

New `server/api/altArts.js`, registered in `server/api/index.js`. Handlers use `wrapAsync`, and
reply `{ success, data | message }`.

| Method and path                                    | Who                     | Does                                                     |
| -------------------------------------------------- | ----------------------- | -------------------------------------------------------- |
| `GET /api/alt-arts`                                | send                    | A page of 20 arts with counts; status filter and search  |
| `GET /api/alt-arts/options`                        | send                    | Every art (or only active ones), for the art pickers     |
| `GET /api/alt-arts/:id`                            | send                    | One art with its counts                                  |
| `POST /api/alt-arts/image-preview`                 | manage                  | Fetch and check an image URL; return the preview         |
| `POST /api/alt-arts`                               | manage                  | Create a draft: card, URL, occasion, description, artist |
| `PUT /api/alt-arts/:id`                            | manage                  | Edit details; re-fetch the image if the URL changed      |
| `POST /api/alt-arts/:id/activate` / `retire`       | manage                  | Change status                                            |
| `POST /api/alt-arts/:id/grants/preview`            | send + `canManageUsers` | Sort usernames into found, not found, already has it     |
| `POST /api/alt-arts/:id/grants`                    | send + `canManageUsers` | Send to accounts, with optional expiry and note          |
| `POST /api/alt-arts/:id/codes`                     | send                    | Generate codes; returns them once                        |
| `GET /api/alt-arts/:id/grants`                     | send                    | Tracking list with status and method filters             |
| `POST /api/alt-art-grants/:id/revoke`              | manage                  | Revoke with a reason                                     |
| `DELETE /api/alt-art-grants/:id`                   | manage                  | Delete a code nobody has used                            |
| `GET /api/account/:username/alt-arts`              | owner                   | The player's owned and waiting arts                      |
| `POST /api/account/:username/alt-arts/:id/redeem`  | owner                   | Redeem a direct grant                                    |
| `POST /api/account/:username/alt-arts/redeem-code` | owner                   | Redeem a code (rate-limited)                             |
| `PUT /api/account/:username/alt-arts/in-use`       | owner                   | `{ cardCode, grantId \| null }`; null means the original |

Owner routes check that the logged-in user is the one in the path. Redeeming also needs a verified
email.

## Notifications

- The badge and pop-up read the player's Vault (`GET /api/account/:username/alt-arts`).
- When arts are sent, `AltArtService` emits `altArtsSent`, and the lobby sends `altartspending` to
  those players' sockets, so the client reloads its Vault and the badge and pop-up appear.
- **Email:** a new `AltArtEmailService` with text and HTML bodies in the style of
  [WrappedEmailService.js](../server/services/WrappedEmailService.js), sent with `EmailService`.
  "You've received an alternate art for <card>, from <occasion>", then the description, linking to `/vault`. Sent only to
  verified emails; it's transactional, so it ignores `email_updates`. Success sets `email_sent_at`.
  A failed send is logged and doesn't stop the grant.
- Codes are never emailed by the site. Admins hand them out.

## Getting art into games

- **When the art is worked out:** in `lobby.onSelectDeck` ([lobby.js](../server/lobby.js)) and the
  locked-event path in `pendinggame.addPlayer` ([pendinggame.js](../server/pendinggame.js)), call
  `AltArtService.getArtsInUse(userId)` and set `deck.altArts = { cardCode: publicId }`.
    - It contains only the deck's cards: draw deck, plots, faction and agendas.
    - Arts whose grant is revoked, or whose art is still a draft, are left out.
- **On the game node:** `Player` keeps `this.altArts` from its deck.
- **Card summaries:** `basecard.getSummary` adds `art: this.owner.altArts?.[code]` **only in the
  face-up branch** ([basecard.js](../server/game/basecard.js)). Do the same in `getShortSummary`, and
  for card fragments in `Message.js`, so prompts, chat and overlays carry it.
- **Never in player state:** the `altArts` map is not added to `player.getState`, deck summaries or
  the lobby game summary.
- **Control:** a card controlled by another player keeps its **owner's** art.
- **Titles:** never carry art in this version.
- **Cosmetic only:** no `GameAction` and no rules effect. The engine docs don't need a change beyond a
  note on what `art` is.

## Client

Follow [docs/design.md](design.md): tokens, ruled rows not boxes, standard switches and buttons.
Mock-ups are on the shared page.

### Rendering

- `cardImageSrc(code, art)` in [cardImageSrc.js](../client/cardImageSrc.js) returns
  `/img/alt-arts/<art>.png` when `art` is set and the viewer's `showAltArts` isn't off. Otherwise it
  returns the original path.
- **Pass `art` through** `CardFace`, `CardImage`, `CardHoverable`, `cardHoverStore`, `CardHover` and
  `CardZoom`. On the board, `GameBoard/Card.jsx` passes `card.art`; in chat, `Messages.jsx` passes
  `fragment.art`.
- If an alt image fails to load, `CardFace` tries the original before `CardFallback`.
- `CardHover` shows a gold star in a corner when the card has `art`.
- **Use `cardImageSrc` everywhere.** These build card image URLs by hand:
    - `Decks/CardHoverPreview.jsx`
    - `Decks/DeckSummaryHeader.jsx`
    - `Drafting/DraftCard.jsx`
    - `Drafting/DraftingTable.jsx`
    - `Wrapped/useWrappedCards.jsx`
- **Outside games:** deck screens show the player's own in-use arts, from the collection data.

### Appearance setting

- `settings.showAltArts`, default `true`:
    - a default in [server/settings.js](../server/settings.js);
    - added to the `sanitizeSettings` whitelist in [account.js](../server/api/account.js);
    - a switch in `Profile/AppearanceSettings.jsx`: "Show alternate art cards. Yours and other
      players'. When off, you see the original artwork."
- A small `useShowAltArts()` hook reads it.

### Vault page (`/vault`)

- **Opening it:** "Vault" in `ProfileMenu` ([menus.js](../client/menus.js)), with a gold count badge
  when arts are waiting. The same badge shows on the avatar in `ProfileDropdown` and on the in-game
  `BoardNavBar`.
- **The grid:** owned arts in card-code order, showing card name only. The tile shows the art in use
  (or, if the original is chosen, the original with a quiet marker). A count badge shows when more
  than one art is owned for the card.
- **Filters:** a card name search and the deck list's faction icons, for the factions the player
  has arts in (hidden when there's only one). Pages of 48 tiles.
- **Picker:** clicking a tile opens the original next to each owned art for that card. Picking one
  only selects it; Save applies it and closes the picker, Cancel closes it unchanged.
- **Redeem pop-up:**
    - It opens on login, or when an art is sent while the player is online, if anything is waiting.
    - It shows the art, card name, occasion, description, artist and expiry, with Redeem and Later.
    - Later leaves the badge.
    - "Redeem a code" in the Vault opens the same pop-up with one code field.
- **Empty state:** "No alt arts yet", with a line on how arts are given out.

### Admin (`/admin/vaults`)

The Admin menu entry is shown with either permission. The page has three tabs, and every field has
its own input.

- **Arts** (manage):
    - A table, newest first, with the art, a status chip (**Draft**, Active or Retired), counts,
      the created date and Edit, Activate, Send and Retire. Send opens the Send tab with the art
      chosen. Phones get one card per art, as the deck list does. 10, 25 or 50 to a page. Above it, one row: a search across card names and occasions, and Draft, Active and
      Retired checkboxes, with Draft and Active ticked. Retired arts are archived: hidden until
      Retired is ticked. New art is in the page's actions, beside the title, on this tab.
    - The new and edit form has these fields:
        - Card (a search picker, without title cards). It lists the first 50 cards whose name
          contains the typed text, once two letters are typed, from the card data the client
          already caches. Cards show ThronesDB's label: the pack code only when a name repeats.
        - Image URL, disabled until a card is chosen
        - Occasion (required): a TiT event / something else toggle, with an event picker or a
          text field
        - Description (optional, up to 140 characters)
        - Artist (optional)
    - **How players see it:** under the image previews, the card name, occasion, description and
      artist, laid out as in the redeem pop-up.
    - The form's heading shows the same status chip, so a draft is obvious while editing.
    - **Preview:** once a URL is entered (after a short pause in typing), the server's preview
      shows beside the original card, at the same size. Both are landscape for plots and portrait
      otherwise. While it loads a placeholder shows; on failure the field shows the error under it
      and Save is disabled.
    - Buttons: Save draft, Activate and Retire.
- **Send** (send):
    - Pick the art from a search picker (active arts only; drafts and retired arts aren't listed), then a method toggle: Add to accounts or Generate codes.
    - Once an art is chosen, its card and how players see it show on the right (under the picker
      on phones).
    - **Accounts:**
        - Fields: Usernames (one per line), Expires and Note.
        - "Review and send" shows found, not found and already has it.
    - **Codes:**
        - Fields: How many, Expires, and Lock to username (only when How many is 1).
        - A result screen shows the codes once, with Copy and Download CSV, and a warning that they
          can't be shown again.
- **Tracking** (send; Revoke for manage):
    - Every art's grants by default, newest first. The art picker narrows it to one art, and then
      shows that art's totals: sent, redeemed, waiting, unused codes, revoked.
    - A username search and status and method checkboxes. 10, 25 or 50 to a page.
    - Table rows: the art (thumbnail, card and occasion), player (or "Not claimed"), a How chip
      (Direct / Code ··XXXX / locked), a Status chip, Sent, Redeemed, and Revoke. Phones get one
      card per grant.
    - Revoke opens a dialog with a required reason.

Routes in [routes.jsx](../client/routes.jsx) with `permission`. RTK Query endpoints in
[redux/middleware/api.js](../client/redux/middleware/api.js). Admin permission toggles in
[UserAdmin.jsx](../client/pages/UserAdmin.jsx).

## Phases

The work is on the `feature/vault` branch, as one pull request.

### Phase 1: Foundations

- [x] Migration for both tables, indexes and the new permissions; `db:schema:dump`
      (`1796295621174_vault-alt-arts.sql`; applied, reverted and applied again)
- [x] `canManageAltArts` and `canSendAltArts` in `Permissions` and `UserAdmin.jsx` (shown as
      "Vault" and "Vault sending")
- [x] `AltArtService` (registered in `ServiceFactory`) with these methods:
    - art create, edit, activate and retire
    - send to accounts, generate codes
    - redeem a grant, redeem a code
    - set in use, revoke, expire
    - tracking list, collection, `getArtsInUse`
- [x] Code generation, normalising and hashing helpers (`server/altArtCodes.js`, with
      `test/server/altArtCodes.spec.js`)
- [x] DB specs (`test/server/db-integration`) for:
    - a code redeemed once only, including two at the same time
    - a locked code rejecting other users
    - expired and revoked rows rejected
    - one live grant per user per art
    - one in use per card
    - revoking clears in use
    - `getArtsInUse` leaving out revoked arts and keeping retired ones (drafts can't be sent, so
      they never have grants)
    - also: titles and unknown cards refused, faction cards allowed, event labels surviving the
      event's deletion, the card locked once sent, only active arts sent, tracking filters and
      counts, expiry

### Phase 2: Admin

- [x] Image import (internal addresses refused, redirects checked, size cap, timeout, re-encode,
      write to `altArts.imageDir`) and the `altArts.imageDir` config key in `config/default.json5`
- [x] Image preview endpoint and its error messages (`server/altArtImages.js`)
- [x] Admin API routes with permission middleware (`server/api/altArts.js`)
- [x] `/admin/vaults` Arts, Send and Tracking tabs, Admin menu entry, routes (`client/pages/VaultAdmin/`).
      Menu items and routes now take a list of permissions, any one of which will do.
- [x] Arts form: URL field disabled until a card is chosen; live preview in the card's orientation;
      error under the field; Draft / Active / Retired chips; title cards left out of the picker
- [x] API specs for:
    - each permission combination (`canManage` and `canSend`, `test/server/api/altArts.spec.js`)
    - image import refusing internal addresses (also after a redirect), big files and non-images
      (`test/server/altArtImages.spec.js`)
    - creating an art for a title card refused (DB spec)
    - the codes response being the only place codes appear (only the hash and hint are stored;
      the response is `no-store`)

### Phase 3: Player

- [x] Player API routes, redeem limiters (per IP and per user, failures only), verified-email
      check, generic failure message, server log on failure
- [x] ~~`pendingAltArts` on wire-safe details~~ (see Decisions: the badge reads the Vault
      itself), live socket notice (`altartspending`), expiry timer (every 10 minutes)
- [x] `AltArtEmailService` and sending on grant
- [x] `/vault` grid, filters, picker, redeem pop-up, code entry, empty state
- [x] Badges on the profile menu and avatar (the in-game navbar reuses the same profile menu)
- [x] Specs: the email (escaping, verified players only, recording sends) and the lobby notice
      (`test/server/services/AltArtEmail.spec.js`). The failure reasons are covered by the DB
      specs. The limiter, the single failure message and the account-send gate are covered by route specs
      (`test/server/api/altArtsRoutes.spec.js`).

### Phase 4: Display

- [x] `deck.altArts` on deck selection (both paths); `Player.altArts`
- [x] `art` in `getSummary` (face-up only), `getShortSummary` and `Message.js` fragments
- [x] Engine spec (`test/server/AltArtSummaries.spec.js`):
    - `art` only on face-up cards
    - absent on facedown cards and on cards hidden from the viewer
    - kept by the owner under another player's control
    - no `altArts` in player state
- [x] `cardImageSrc(code, art)`, pass-through components (board, hover, prompts, chat, targets,
      plot and faction overlays, dragged cards), fallback to the original, hover star
- [x] Hand-built image URLs moved to `cardImageSrc` (only `CardHoverPreview.jsx` and
      `useWrappedCards.jsx` were left; the drafting files have since moved to `CardImage`). Deck
      screens show the player's own arts (`OwnCardImage`, `OwnCardHoverable`).
- [x] `showAltArts` setting, default, whitelist and Appearance switch (a new "Cards" group)

### Phase 5: Ops

- [x] `/img/alt-arts/` in nginx (cached for good, as names change with the image), image
      directory on a new `throneteki-alt-arts` volume, written by the lobby and read by nginx. The
      ingress already sends `/img/` to nginx. **Not checked:** Helm isn't installed here, so the
      templates weren't rendered.
- [x] ~~`fetchdata --alt-arts`~~ `npm run fetch-alt-arts` (`server/scripts/fetchAltArts.js`), its
      own script, as it reads the database rather than the card data
- [x] Production config: `altArts.imageDir` defaults to `public/img/alt-arts`, where the volume
      is mounted, so production needs nothing new

## Checking it end to end

Run on a dev stack:

1. As an admin, create an art: the URL field is locked until a card is picked; a bad URL shows an
   error; a plot shows a landscape preview. Save it as a draft (Draft chip, not in Send), then
   activate it.
2. Send it to user B. Check the email log, B's badge, and the pop-up appearing live.
3. B redeems it. The art is in use, and B starts a game with C.
4. C sees B's art and the hover star. C turns alt arts off and sees the original.
5. Generate a code locked to C. B can't redeem it; C can.
6. Revoke B's grant. B's next game shows the original.
7. Tracking shows each row with the right chips and dates.

## Open questions

- None right now. Add new ones here, and move each answer into Decisions.

## Review notes

Add review concerns as V1, V2, …, each marked **fix now** or given a phase.

- **V1** (fixed): the card picker lagged. It rendered every card as a list item; it now renders at
  most 50 matches.
- **V2** (fixed): the For text field wasn't marked required, though Save needed it.
- **V3** (fixed): fit on phones and efficiency, from a review of every Vault screen. Tracking pages
  and searches on the server; the Vault page only lists factions the player has arts in, in a row
  that scrolls sideways on phones; deck screens look up each card's art from one map per
  response; the codes CSV is downloaded without leaking its object URL.
- **V4** (fixed): the Vault picker saved as soon as an art was clicked. It now has Save and Cancel.
- **V5** (fixed): the art name is gone, replaced by an optional description, and For is renamed
  Occasion. The editor shows how players will see the art.
- **V9** (fixed): Tracking lists every art's grants, with the art on each row; Arts and Tracking
  are `ReactTable`s with phone cards and the site's page footer (page, total, rows per page), both
  newest first; Send from an art's row; an art preview on the Send tab. Each list keeps one empty
  message whatever the filters. The Vault admin lists are tables, not the ruled rows the design
  guide asks of admin lists, because they have many columns and page on the server.
- **V8** (fixed): image downloads were refused by hosts that need a User-Agent, and every refusal
  read as "No image at that address". A generic User-Agent is sent; errors say what the site
  answered and spot web pages; limits relaxed to 5 redirects, 20 s, 15 MB and any 2xx status.
- **V7** (fixed): space and consistency. Filters are checkboxes (Arts, Tracking) or the deck
  list's faction icons (Vault page) on one row with the search, instead of custom chips; New art
  moved into the page actions, as Add banner is.
- **V6** (fixed): every list pages. Arts (20) and Tracking (50) page on the server, the Vault grid
  (48) in the browser; Send and Tracking pick an art from a light options list. Retired arts are
  archived: hidden from the Arts list unless the Retired filter is chosen.

## Progress log

| Date       | Note                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | Plan written from the shared page. No code yet.                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-03 | Image URLs from any host, with a live preview; titles out; Draft chip.                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-03 | Phase 2 done: image import and preview, admin API, Vault admin page.                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-03 | Phase 3 done: player API, redeem limiters, email, live notice, expiry timer, Vault page, redeem pop-up, badges.                                                                                                                                                                                                                                                                                                 |
| 2026-12-03 | Phase 4 done: arts reach games and every card view; Appearance setting; client and engine specs.                                                                                                                                                                                                                                                                                                                |
| 2026-12-03 | Phase 5 done: volume, nginx, fetch script, docs. A real image downloaded from DigitalOcean Spaces came through at card size. **Still to do:** the end-to-end check on a running dev stack.                                                                                                                                                                                                                      |
| 2026-12-03 | Phase 1 done on `feature/vault`: migration, permissions, `AltArtService`, code helpers. 22 DB specs and 5 unit specs pass; the full DB suite (158) passes.                                                                                                                                                                                                                                                      |
| 2026-12-04 | Review V1–V3: faster card picker, required For fields, paged Tracking, phone layouts.                                                                                                                                                                                                                                                                                                                           |
| 2026-12-04 | Review V4–V5: picker saves on Save; art name replaced by an optional description; For renamed Occasion.                                                                                                                                                                                                                                                                                                         |
| 2026-12-04 | Review V6: paged Arts list and Vault grid, retired arts archived behind a filter, search pickers for arts.                                                                                                                                                                                                                                                                                                      |
| 2026-12-04 | Review V7: checkbox filters on one row, New art in the page actions, faction icons on the Vault page.                                                                                                                                                                                                                                                                                                           |
| 2026-12-04 | Review V8: User-Agent on image downloads, clearer download errors, relaxed limits.                                                                                                                                                                                                                                                                                                                              |
| 2026-12-04 | Review V9: Tracking across all arts, tables with phone cards, newest first, Send from the Arts list, Send preview. Local alt-art data cleared.                                                                                                                                                                                                                                                                  |
| 2026-12-04 | Review V13: art editor as a modal (View for locked arts); accounts added one at a time and checked; Add to accounts needs `canManageUsers` (the page only, the API still lets senders look up names); codes dialog restyled and opens Tracking on the art; unused codes are deleted, everything else revoked; revoking tells the player's open page; no "next game" wording; `/vault?mock=1` for design review. |
