# Alt arts (alt-art cards): plan

Premium alternate artwork for individual cards. Admins upload an art and send it to accounts,
either directly or with single-use codes. Players redeem arts to their account and choose which art
each card uses. Everyone at the table sees an owner's art, unless they have turned alt arts off for
themselves. Players can't upload art, and an art can never move to another account.

- **Mock-ups and diagrams:** [Alt-Art Cards Plan](https://claude.ai/artifact/T69mQTTbhkK5K2jECULccF)
  (shared page). It predates the 2026-12-11 changes (uploads, the name Alt Arts, one permission).
  This document is the working reference; where they differ, this document wins.
- **Names:** the UI calls the feature **Alt Arts**, for players and admins. Code, tables and
  permissions say `altArt` (`alt_arts`, `AltArtService`, `canManageAltArts`). Nothing in the code
  says Vault any more; the cards Underground Vault and The Maidenvault are unrelated.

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

- Admins create an alt art for **one card code** by uploading an image. The site keeps it with the
  card images, and a copy in S3 storage (DigitalOcean Spaces).
- Admins send an art straight to accounts, or generate single-use codes (each can be locked to one
  account). Both can expire.
- Players are told by email and in the site, redeem the art, and pick which art each card uses
  across all their decks.
- Opponents and spectators see the owner's art on face-up cards. Any viewer can turn alt arts off for
  what **they** see.
- Alt arts are permission-gated. Each grant records who sent it, when it was sent, when it was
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

| Date       | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-11-25 | Everyone sees the owner's art; each viewer's **Show alternate art cards** setting (on by default) changes only what they see.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-11-25 | Delivery is both direct grants to accounts and generated codes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-25 | ~~Images come from a URL the admin gives (e.g. DigitalOcean Spaces). The server downloads the image once and serves it itself, like card images. No uploads.~~ Replaced 2026-12-11: admins upload the image.                                                                                                                                                                                                                                                                                                                               |
| 2026-11-25 | ~~Two permissions: `canManageAltArts` and `canSendAltArts`.~~ Replaced 2026-12-11: one permission, `canManageAltArts` (see [Permissions](#permissions)).                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-11-25 | An art is for **exactly one card code**. Redesigns and reprints with other codes need their own art. Faction cards (`stark`), agendas and plots are codes like any other. ~~Titles too.~~ Replaced 2026-12-03: no titles for now.                                                                                                                                                                                                                                                                                                          |
| 2026-11-25 | ~~Arts are grouped into campaigns.~~ Replaced 2026-11-26: no campaigns. Each art has a **For** field: a TiT event (a row in `events`, shown by its name) or free text.                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-11-25 | ~~Global choice plus a per-deck override.~~ Replaced 2026-11-26: global choice only. Per-deck is under Not in this version.                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-11-25 | Admins can revoke, with a required reason. Unclaimed grants and codes can expire. A code can be locked to one account. Codes are single-use.                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-11-26 | ~~The feature is called **Vault** in the UI, for players and admins.~~ Replaced 2026-12-11: it is called **Alt Arts**.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-11-26 | The Alt Arts page (was Vault) is a grid of owned arts in card-code order, without showing codes. Redeeming is a pop-up shown only when something is waiting.                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-11-26 | The hover preview shows a gold star in the corner for alt arts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-26 | A revoked art, or a change of art, applies from the player's next game.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-11-26 | Retiring an art stops new sends; owners keep it and can still use it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-26 | ~~Only `canManageAltArts` can revoke. `canSendAltArts` can send and view tracking.~~ Replaced 2026-12-11: there is no separate send permission.                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-30 | Two new tables only: `alt_arts` and `alt_art_grants`. Codes are grant rows with a `code_hash`. The art in use is an `in_use` flag on the grant. No audit log table: the history is in the grant and art rows.                                                                                                                                                                                                                                                                                                                              |
| 2026-11-30 | Failed code attempts are rate-limited, and written to the server log (user, IP, reason, never the code). They are not stored in the database, and not in `abuse_events`, which is for ban evasion.                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-03 | ~~No allowed-hosts list for image URLs. The admin form shows a preview of the image as soon as a URL is entered, or an error if it can't be found, reached or read. The server still refuses internal addresses.~~ Replaced 2026-12-11: no URLs; the preview shows the chosen file.                                                                                                                                                                                                                                                        |
| 2026-12-03 | The image field (was Image URL) is disabled until a card is chosen. The preview is landscape for plots and portrait for everything else.                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-03 | Title cards can't have alt art in this version (see Not in this version).                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-03 | Arts that aren't activated yet show a **Draft** chip wherever arts are listed in admin, and can't be picked in Send.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-03 | Redeeming a code for an art the player was also sent directly redeems the direct grant, and leaves the code unused for someone else.                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-03 | Codes locked to an account don't appear in that player's redeem pop-up or badge count. Otherwise the code would be pointless; they redeem it by typing it.                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-03 | Every redeem failure is "Code not valid", except a valid code for an art the player already owns, which says so. The code stays unused.                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-03 | Arts go draft → active → retired, one way only. An art can't be deleted once it has grants (`ON DELETE RESTRICT`). Since 2026-12-11, drafts (which never have grants) can be deleted.                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-03 | ~~Only PNG and JPEG images: the image library on the server can't read WebP.~~ Replaced 2026-12-11: WebP too, decoded with `@jsquash/webp`.                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-03 | ~~Changing an art's image or card downloads it again under a new file name, so browsers never show a cached old image. Old files are left for games already running.~~ Replaced 2026-12-11: a new image still gets a new name, and the old files are deleted, as only drafts can change and drafts are in no game.                                                                                                                                                                                                                         |
| 2026-12-03 | ~~Images are stored at 304×419 (419×304 for plots), cropped from the centre, the same size as card images.~~ Replaced 2026-12-11: a full image up to three times card size, and a card-size copy.                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-03 | ~~All IPv4-mapped IPv6 addresses are refused, along with private, loopback and link-local ones.~~ Replaced 2026-12-11: the server no longer downloads images.                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-03 | The badge and pop-up read the player's alt arts from the server, not a count in the login token, which would go stale. The lobby tells a connected player to reload it when an art is sent.                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-03 | The redeem pop-up never opens during a game; the badge shows instead. "Later" hides it until a new art arrives or the next visit.                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-03 | Grant emails are sent in the background after the grant is saved, so sending to many players doesn't hold up the admin.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-03 | A game gets only the arts for the deck's own cards and faction, looked up when the deck is chosen.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-03 | Cards that are face up but facedown-placed (such as a facedown attachment seen by its owner) carry no art; the board shows a card back for them anyway.                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-04 | No art name. The **Occasion** (was For) names an art to players, with an optional description under it. Folded into the one Vault migration, so a live site runs a single migration.                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-04 | Choosing an art in the Vault picker needs Save; Cancel leaves the art in use unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-04 | Retired arts are the archive: the Arts list hides them unless the Retired filter is chosen. There is no separate archive step.                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-05 | Sending to accounts, and looking up usernames, needs `canManageUsers` on top of `canManageAltArts`, in the API as well as the page. Without it, an admin can still generate codes. Confirmed 2026-12-11.                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-05 | `/alt-arts?mock=1` (was `/vault?mock=1`) stays for design review, but only in development builds (`import.meta.env.DEV`).                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-05 | One pull request for the whole `feature/vault` branch. It is not opened until the end-to-end check below has been run by hand. Helm templates are listed in it as unchecked.                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-03 | Grants keep an explicit `status` column (`pending`, `redeemed`, `expired`, `revoked`), so unique rules and the Tracking filters can use it.                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-03 | The art for a game is worked out when the player selects their deck and travels with the deck to the game node. The map of a player's arts is **never** sent to other players, as it would reveal what is in the deck.                                                                                                                                                                                                                                                                                                                     |
| 2026-12-11 | The feature is **Alt Arts** everywhere: the player's page is Alt Arts (no "My") at `/alt-arts`, the admin page is Alt Arts at `/admin/alt-arts`, and code, files and the migration say alt art, not vault.                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-11 | One permission, `canManageAltArts`, to see, create, send, track and revoke alt arts. `canSendAltArts` is gone.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-11 | ~~Admins upload the image: PNG, JPEG or WebP, up to 15 MB and 6,000 pixels a side, at least card size, and within 3% of the card's shape.~~ Replaced 2026-12-11: only the type, 15 MB and 6,000 pixels refuse an image; shape and size warn.                                                                                                                                                                                                                                                                                               |
| 2026-12-11 | Nothing is stored until Save. The details and the image go in one multipart request (`multer`), so a draft never exists without its image.                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-11 | Two PNG files per art, in `public/img/cards/alts`: `<publicId>-full.png`, cropped to the exact card shape and at most three times card size (912×1257), for the zoomed card; and `<publicId>-small.png`, at card size, everywhere else. PNG for consistency with card images.                                                                                                                                                                                                                                                              |
| 2026-12-11 | The full image is also uploaded to an S3 bucket (DigitalOcean Spaces), as `alts/<publicId>-full.png`, readable by anyone with the link. The `alts` folder is fixed in code, not a setting. The admin's art dialog has a Copy image link button, for drafts and released arts.                                                                                                                                                                                                                                                              |
| 2026-12-11 | The S3 settings (`altArts.s3`) are blank by default. With any of them blank, images are kept on the site only.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-11 | Drafts can be deleted, from both places. Replacing a draft's image deletes the old one from both places. Retired arts keep their image.                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-11 | `npm run fetch-alt-arts` is gone. The card fetch (`server/scripts/fetchdata.js`) also restores missing alt-art images, for the arts in the database only, from S3, so deploys need nothing new.                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-11 | The migration was changed (no `source_url`, one permission), so it was renamed `1796295621174_alt-arts.sql`. It isn't merged, so it is edited in place.                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-11 | An image is refused only when it can't be used: not PNG, JPEG or WebP, over 15 MB, over 6,000 pixels a side, or unreadable. An image of another shape (more than 3% off) or smaller than the card can still be saved, with a warning on the page that it may look distorted or blurred.                                                                                                                                                                                                                                                    |
| 2026-12-11 | Images are stretched to the card's exact shape, not cropped, so nothing on the art is cut off. Smaller images are enlarged to card size.                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-11 | Image messages are short and formal, starting "Image …" (such as "Image is too large. The limit is 15 MB."), from `ImageMessages` in `shared/altArts.js`.                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-11 | The art editor is a page, not a modal, built like the event editor: `/admin/alt-arts/add` and `/admin/alt-arts/:id`, with All alt arts in the page actions and Cancel and Save in the footer. It shows a processing state while a file is read and an uploading state while it saves.                                                                                                                                                                                                                                                      |
| 2026-12-14 | ~~Sends to accounts run on the server in batches of 250, as a send saved in `alt_art_sends`. The request returns at once; the admin can leave the page and come back to its progress bars. A send can't be stopped; a failed one can be retried from where it stopped. A restart carries on with running sends and unsent emails.~~ Replaced 2026-12-16, below.                                                                                                                                                                            |
| 2026-12-14 | Sending asks first, saying how many accounts get the art and that the send can't be stopped once started.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-14 | ~~Up to 20,000 accounts a send. Bulk add has All verified accounts: every verified, enabled account without the art, added to the list for review.~~ Replaced 2026-12-16, below. Lists over 50 accounts get a search, filters and a page of 100 rows.                                                                                                                                                                                                                                                                                      |
| 2026-12-14 | Emails go through one queue at 10 a second for every send. Failed emails are recorded (`email_failed_at`) and can be retried.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-14 | An optional message to players (500 characters), for sends and codes, saved on each grant. Shown in the redeem pop-up and in the email. The note is now the Admin note.                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-14 | ~~Send has a Preview: the pop-up as players see it, and the email from the server, in two tabs.~~ Replaced: only Preview Receiving, below.                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-14 | Players online wait a random 0–20 seconds before reloading after a send, so a large send doesn't bring every page to the server at once.                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-14 | These changes are a new migration (`1797205177669_alt-art-sends.sql`), not an edit of the first: the maintainers prefer more migrations to edited ones.                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-14 | `/admin/alt-arts?mock=1` in development opens Send with a mock art, 3,214 mock accounts for All verified accounts, and mock sends that progress on their own.                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-14 | No email preview. Send has Preview Receiving: the real redeem pop-up, where Later and Redeem both just close it.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-14 | The email subject is "You have received an alternate art card", without the card name.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-14 | Filter chips start with none chosen, which shows everything. The first chip pressed filters to that one alone; turning the last off shows everything again.                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-14 | The Arts, Send and Tracking tabs set `?tab=` in the address, so a reload keeps the tab.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-16 | From the #3867 review: sending to every account is a one-off script, not a lobby job, as old and new lobby pods overlap during a deploy. The script resolves recipients on the server, is a dry run unless given `--apply`, and paces emails with `--per-second`, like `server/scripts/wrapped.js`. The admin page sends to at most 1,000 usernames, checked in the page and the API, with the grants added in one statement during the request. No `alt_art_sends`, no progress view, no resume on restart, and no All verified accounts. |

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
    public_id text NOT NULL UNIQUE,              -- random, URL-safe; starts the image file names
    card_code text NOT NULL,                     -- checked against cards / faction codes in code
    description text,                            -- optional line shown under the occasion
    artist text,
    occasion_event_id bigint REFERENCES events (id) ON DELETE SET NULL,
    occasion_text text,                          -- free text, or a copy of the event's name
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'retired')),
    width integer NOT NULL, height integer NOT NULL, -- the full image's size
    image_uploaded_at timestamptz NOT NULL,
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
- Only `draft` arts can be deleted. Drafts are never sent, so nobody owns one and no game shows it.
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
- Pending grants past `expires_at` become `expired` (`MaintenanceService.runCleanup`, plus a check
  at redeem time).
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

- **Upload:** the admin chooses or drops a file in the art dialog. Nothing is stored until Save,
  which sends the details and the image as one `multipart/form-data` request (`multer`, held in
  memory, 15 MB limit).
- **Checks, in the browser and again on the server:** an image is refused only if it can't be
  used: not PNG, JPEG or WebP, over 15 MB, over 6,000 pixels a side, or unreadable
  (`artImageError`). An image more than 3% off the card's shape, or smaller than card size
  (304×419, or 419×304 for plots), can be saved; the editor shows a warning that it will be
  stretched or enlarged (`artImageWarnings`). The limits, rules and messages
  (`ImageMessages`) are in [shared/altArts.js](../shared/altArts.js), used by both sides. The browser reads the
  file's size once (`readArtImage` in
  [altArtFormat.js](../client/Components/AltArts/altArtFormat.js)) and checks it against the card
  chosen, so changing the card doesn't decode it again. The server reads the size with
  `readImageInfo` in [server/imageInfo.js](../server/imageInfo.js) before decoding, in
  `prepareArtImage` in [server/altArtImages.js](../server/altArtImages.js). The card and the
  occasion are checked before any image work. Messages are short and formal, such as "Image is
  too large. The limit is 15 MB."
- **Re-encoding:** Jimp decodes PNG and JPEG; WebP is decoded with `@jsquash/webp`, whose
  WebAssembly is loaded from its file (it would otherwise try to fetch it by URL, which Node can't
  do). The image is stretched to the card's exact shape (not cropped, so no edge is lost) and
  re-encoded as PNG, which
  drops anything else the file carried.
- **Two files**, in `public/img/cards/alts` (fixed in code), named by a new `public_id` each time the
  image changes, so browsers never show an old copy:
    - `<public_id>-full.png`: up to three times card size (912×1257, or 1257×912 for plots), never
      scaled up. Used by the card hover and zoom, where the art's small text needs to be readable.
    - `<public_id>-small.png`: card size, scaled with Hermite resampling. Used everywhere else (the
      board, lists, the Alt Arts grid, dialogs and email), so a board full of alt arts costs no more
      memory than one of original cards.
- **S3 storage:** the full image is uploaded to the bucket in `altArts.s3` as
  `alts/<public_id>-full.png` (the `alts` folder is fixed in code), with `public-read`, a PNG content
  type and a one-year immutable cache header.
  [AltArtStorageService.js](../server/services/AltArtStorageService.js) owns both copies: `save`
  writes them at the same time and, if either fails, deletes both and saves nothing; `delete`
  removes both, logging a failure in either; `restore` brings back missing files. If the database
  save fails after the images are stored, the route deletes them again. It also gives the art's link (`https://<bucket>.<endpoint host>/alts/<public_id>-full.png`) as `imageUrl` in the
  admin API. With any S3 setting blank, images are kept on the site only, and the lobby logs a
  warning at start.
- **Changing and deleting:** only drafts change. A new image deletes the draft's old files from
  both places once the save succeeds. Moving a draft to a card of the other shape (plot or not)
  needs a new image. Deleting a draft deletes both files in both places. Retired arts keep theirs.
- **Serving:** Express serves `public/` in development. In production the lobby writes to the
  `throneteki-card-images` volume (mounted with `subPath: alts`), and nginx serves it under
  `/img/cards/alts/`, cached for good.
- **Fresh environments:** `server/scripts/fetchdata.js` (the card fetch, already part of each deploy)
  also runs [AltArtImport.js](../server/scripts/fetchdata/AltArtImport.js), unless given
  `--no-images`: for each art in the database whose files are missing, the storage service
  downloads the full image from S3 and makes the small one again. It never lists the bucket.
- **Follow-up:** decoding and re-encoding run on the lobby's main thread, as the URL import did.
  An upload of a large image can hold up the lobby for a few seconds. Uploads are rare,
  admin-only and rate-limited, but moving the work to a worker thread would remove it.

### S3 settings

In `config/default.json5`, blank by default. Production takes them from GitHub, through the
`nodeConfig` block in [deploy-lobby.yml](../.github/workflows/deploy-lobby.yml):

| Setting                      | GitHub                                 | Example                               |
| ---------------------------- | -------------------------------------- | ------------------------------------- |
| `altArts.s3.endpoint`        | variable `ALT_ARTS_S3_ENDPOINT`        | `https://syd1.digitaloceanspaces.com` |
| `altArts.s3.region`          | variable `ALT_ARTS_S3_REGION`          | `syd1`                                |
| `altArts.s3.bucket`          | variable `ALT_ARTS_S3_BUCKET`          |                                       |
| `altArts.s3.accessKeyId`     | secret `ALT_ARTS_S3_ACCESS_KEY_ID`     |                                       |
| `altArts.s3.secretAccessKey` | secret `ALT_ARTS_S3_SECRET_ACCESS_KEY` |                                       |

For development, put them in `config/local.json5`, which git ignores.

## Permissions

| Action                                        | `canManageAltArts`         | Player      |
| --------------------------------------------- | -------------------------- | ----------- |
| Create, edit, delete drafts, activate, retire | ✓                          |             |
| Generate codes                                | ✓                          |             |
| Send to accounts, look up usernames           | needs `canManageUsers` too |             |
| View tracking                                 | ✓                          |             |
| Revoke, or delete an unused code              | ✓                          |             |
| Redeem, choose arts                           |                            | own account |

Checked on every route with middleware like `requireBannerManager` in
[banners.js](../server/api/banners.js). The client hides what the user can't do, but the server is
the gate.

## API

New `server/api/altArts.js`, registered in `server/api/index.js`. Handlers use `wrapAsync`, and
reply `{ success, data | message }`. "manage" is `canManageAltArts`.

| Method and path                                    | Who                       | Does                                                               |
| -------------------------------------------------- | ------------------------- | ------------------------------------------------------------------ |
| `GET /api/alt-arts`                                | manage                    | A page of arts with counts and S3 links; filters and search        |
| `GET /api/alt-arts/options`                        | manage                    | Every art (or only active ones), for the art pickers               |
| `GET /api/alt-arts/:id`                            | manage                    | One art with its counts and S3 link                                |
| `POST /api/alt-arts`                               | manage                    | Multipart: card, image, occasion, description, artist              |
| `PUT /api/alt-arts/:id`                            | manage                    | Multipart: edit a draft; the image only if it is replaced          |
| `DELETE /api/alt-arts/:id`                         | manage                    | Delete a draft and its images                                      |
| `POST /api/alt-arts/:id/activate` / `retire`       | manage                    | Change status                                                      |
| `POST /api/alt-arts/:id/grants/preview`            | manage + `canManageUsers` | Sort usernames into found, not found, already has it               |
| `POST /api/alt-arts/:id/grants`                    | manage + `canManageUsers` | Send to up to 1,000 usernames at once: expiry, admin note, message |
| `POST /api/alt-arts/:id/codes`                     | manage                    | Generate codes; returns them once                                  |
| `GET /api/alt-arts/:id/grants`                     | manage                    | Tracking list with status and method filters                       |
| `POST /api/alt-art-grants/:id/revoke`              | manage                    | Revoke with a reason                                               |
| `DELETE /api/alt-art-grants/:id`                   | manage                    | Delete a code nobody has used                                      |
| `GET /api/account/:username/alt-arts`              | owner                     | The player's owned and waiting arts                                |
| `POST /api/account/:username/alt-arts/:id/redeem`  | owner                     | Redeem a direct grant                                              |
| `POST /api/account/:username/alt-arts/redeem-code` | owner                     | Redeem a code (rate-limited)                                       |
| `PUT /api/account/:username/alt-arts/in-use`       | owner                     | `{ cardCode, grantId \| null }`; null means the original           |

A send names at most 1,000 accounts (`MaxRecipientsPerSend` in `shared/altArts.js`), checked in
the page and when the names are looked up. Its grants are added in one statement during the
request, so there is nothing left running afterwards, and the body stays within the default
limit. Sending to every account is the script's job (below).

Saving an art is rate-limited by `altArtImageLimiter` (120 an hour per admin), as each save decodes
and re-encodes an image.

Owner routes check that the logged-in user is the one in the path. Redeeming also needs a verified
email.

## Notifications

- The badge and pop-up read the player's alt arts (`GET /api/account/:username/alt-arts`).
- When arts are sent, `AltArtService` emits `altArtsSent`, and the lobby sends `altartspending` to
  those players' sockets, so the client reloads their alt arts and the badge and pop-up appear.
  Each page waits a random 0–20 seconds first, so a large send spreads its reloads out.
- **Grant changes:** redeeming, revoking, expiring, and generating or deleting codes emit
  `altArtGrantsChanged`; the lobby sends `altartgrantschanged` to admins with `canManageAltArts`,
  at most once a second, and Tracking and the Arts counts reload.
- **Email:** a new `AltArtEmailService` with text and HTML bodies in the style of
  [WrappedEmailService.js](../server/services/WrappedEmailService.js), sent with `EmailService`.
  "You've received an alternate art for <card>, from <occasion>", then the description and the card-size image, linking to `/alt-arts`. Sent
  only to verified emails; it's transactional, so it ignores `email_updates`. Success sets `email_sent_at`.
  A failed send is logged and doesn't stop the grant.
  Emails for a send from the page go through one queue in `AltArtEmailService` at 10 a second.
  Before each email the grant is claimed (`email_claimed_at`), so two lobbies, or a lobby and the
  script, never email the same grant. A failure sets `email_failed_at` and releases the claim; a
  claim never marked sent or failed, as when a lobby stops mid-queue, can be claimed again after 15
  minutes. Nothing is resumed on restart: the script sends whatever is still waiting. The optional
  message shows as a quoted block.
- Codes are never emailed by the site. Admins hand them out.

## Sending to every account

`npm run alt-arts` ([server/scripts/altArts.js](../server/scripts/altArts.js)) runs outside the
lobby, like `npm run wrapped`. It changes nothing unless given `--apply`.

```sh
# Every verified, enabled account without art 12: how many, and a few of them
npm run alt-arts -- --everyone --art 12 --by <admin username>
# Send it, with the same options as the page
npm run alt-arts -- --everyone --art 12 --by <admin username> --expires 2027-01-31 \
    --message "Thank you for playing" --note "Launch" --apply
# Email every grant still waiting for one (of art 12 only, with --art), 10 a second
npm run alt-arts -- --emails --art 12 --per-second 10 --apply
```

- `--by` is the account recorded as the sender, and must have `canManageAltArts`. `--expires` is
  a date; the art expires at the end of that day (UTC).
- `--everyone` adds every grant in one statement and emails no one. Players online aren't told;
  they see the art on their next page load. Run `--emails` afterwards.
- `--emails` sends every waiting grant's email: pending, not expired, to a verified address, and
  not sent or claimed in the last 15 minutes. It also picks up failed emails and any a lobby
  left unsent. It ends with a non-zero exit code if any failed, so it can simply be run again.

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

- `cardImageSrc(code, art, { full })` in [cardImageSrc.js](../client/cardImageSrc.js) returns
  `/img/cards/alts/<art>-small.png` when `art` is set and the viewer's `showAltArts` isn't off, or
  `-full.png` with `full`. Otherwise it returns the original path. `altArtImageSrc` is the same for
  an art alone.
- **Size:** every card box sizes its image to fill it, so the larger full image shows at the same
  size as other cards. Only `CardHover` (the hover and the phone zoom) passes `full` through
  `CardImage` and `CardFace`; the board, fans, overlays, prompts and lists use the small image.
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

### Alt Arts page (`/alt-arts`)

- **Opening it:** "Alt Arts" in `ProfileMenu` ([menus.js](../client/menus.js)), with a gold count badge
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
    - "Redeem a code" on the Alt Arts page opens the same pop-up with one code field.
- **Empty state:** "No alt arts yet", with a line on how arts are given out.

### Admin (`/admin/alt-arts`)

The Admin menu entry, and the page, need `canManageAltArts`. The page has three tabs, and every field has
its own input.

- **Arts**:
    - A table, newest first, with the art, a status chip (**Draft**, Active or Retired), counts,
      the created date and Edit (View once locked), Activate, Delete (drafts), Send and Retire. Delete
      asks first, and removes the draft and its images here and in storage. Send opens the Send tab with the art
      chosen. Phones get one card per art, as the deck list does. 10, 25 or 50 to a page. Above it, one row: a search across card names and occasions, and Draft, Active and
      Retired checkboxes, with Draft and Active ticked. Retired arts are archived: hidden until
      Retired is ticked. New art is in the page's actions, beside the title, on this tab.
    - New art and Edit open the editor page (`/admin/alt-arts/add`, `/admin/alt-arts/:id`), built
      like the event editor: All alt arts in the page actions, and Cancel and Save draft (Save
      changes when editing) in the footer, with the reason Save is disabled beside them. The form
      has these fields:
        - Card (a search picker, without title cards). It lists the first 50 cards whose name
          contains the typed text, once two letters are typed, from the card data the client
          already caches. Cards show ThronesDB's label: the pack code only when a name repeats.
        - Image, a file picker that also takes a dropped file, disabled until a card is chosen. It
          says the types, the 15 MB limit and the card's size, then the chosen file's name and size.
          While a file is read it shows a spinner and "Processing <file>…".
        - Occasion (required): a TiT event / something else toggle, with an event picker or a
          text field
        - Description (optional, up to 140 characters)
        - Artist (optional)
    - **How players see it:** under the image previews, the card name, occasion, description and
      artist, laid out as in the redeem pop-up.
    - The form's heading shows the same status chip, so a draft is obvious while editing.
    - **Preview:** once a file is read, it shows beside the original card, at the same size and
      stretched as it will be saved. Both are landscape for plots and portrait otherwise. An image
      that can't be used shows its message under the field, and Save is disabled. One that will be
      stretched or enlarged shows a short warning line under the field instead, such as "Image is not
      card-shaped (608 × 838) and will be stretched.", and can still be saved.
      Changing the card checks the same file again without reading it again; for a saved draft,
      a card of the other orientation needs a new image. While saving a new image, the preview dims
      under "Uploading image…" and Save reads "Uploading image…".
    - **Copy image link:** for a saved art, draft or released, a button under the previews copies
      its S3 link. The icon turns to a check for two seconds and a toast confirms it. Without S3
      settings, a line says there is no link.
- **Send**:
    - Pick the art from a search picker (active arts only; drafts and retired arts aren't listed), then a method toggle: Add to accounts or Generate codes.
    - Once an art is chosen, its card and how players see it show on the right (under the picker
      on phones).
    - **Accounts:**
        - Add one username, or Bulk add a list, each checked and reviewed before joining the list.
          At most 1,000 accounts: names past that are skipped with the reason. Over 50 accounts,
          the list has a search, a filter for emails not verified, and shows 100 rows at a time.
        - Send to N accounts asks first, then sends at once; a toast says how many got the art.
    - **Message to players** (optional, 500 characters), Expires and Admin note, for both methods.
    - **Preview Receiving** opens the real redeem pop-up with the art, message and expiry; Later
      and Redeem both close it, and nothing is saved.
    - After a send to accounts, the page moves to Tracking, filtered to that art.
    - **Codes:**
        - Fields: How many, Expires, and Lock to username (only when How many is 1).
        - A result screen shows the codes once, with Copy and Download CSV, and a warning that they
          can't be shown again.
- **Tracking**:
    - Grant rows show the admin note under the dates.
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

The work is on the `feature/vault` branch, as one pull request. Phases 1 to 5 are kept as they
were built; Phase 6 (2026-12-11) replaced parts of them, as noted.

### Phase 1: Foundations

- [x] Migration for both tables, indexes and the new permissions; `db:schema:dump`
      (`1796295621174_vault-alt-arts.sql`, renamed `1796295621174_alt-arts.sql` in Phase 6;
      applied, reverted and applied again)
- [x] `canManageAltArts` and ~~`canSendAltArts`~~ (removed in Phase 6) in `Permissions` and `UserAdmin.jsx` (shown as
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

- [x] ~~Image import~~ (replaced by uploads in Phase 6) (internal addresses refused, redirects checked, size cap, timeout, re-encode,
      write to `altArts.imageDir`) and the `altArts.imageDir` config key in `config/default.json5`
- [x] ~~Image preview endpoint and its error messages~~ (removed in Phase 6) (`server/altArtImages.js`)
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

- [x] ~~`/img/alt-arts/`~~ (`/img/cards/alts/` since Phase 6) in nginx (cached for good, as names change with the image), image
      directory on a new `throneteki-alt-arts` volume, written by the lobby and read by nginx. The
      ingress already sends `/img/` to nginx. **Not checked:** Helm isn't installed here, so the
      templates weren't rendered.
- [x] ~~`fetchdata --alt-arts`~~ ~~`npm run fetch-alt-arts`~~ (folded into `fetchdata` in Phase 6) (`server/scripts/fetchAltArts.js`), its
      own script, as it reads the database rather than the card data
- [x] Production config: `altArts.imageDir` defaults to `public/img/alt-arts`, where the volume
      is mounted, so production needs nothing new

### Phase 6: Alt Arts, uploads and S3 (2026-12-11)

- [x] Renamed Vault to Alt Arts: UI text, routes (`/alt-arts`, `/admin/alt-arts`), the email,
      files (`Components/AltArts/`, `pages/AltArts.jsx`, `pages/AltArtAdmin/`), hooks, RTK
      endpoints, mock data, CSS, docs and the migration. "My" dropped from the player's page.
- [x] One permission: `canSendAltArts` removed from `Permissions`, the migration, `UserAdmin.jsx`,
      menus, routes and the API; `hasPermission` back to a single permission. Sending to accounts
      still needs `canManageUsers`.
- [x] Migration: no `source_url`; `image_uploaded_at`, `width` and `height` required;
      `schema.sql` regenerated from the migrated test database and matching. Reverted and applied
      again.
- [x] Uploads: multipart create and edit, browser and server checks, WebP, two PNG files,
      `DELETE` for drafts, old images removed when a draft's image is replaced, clean-up when a
      save fails
- [x] S3: `AltArtStorageService`, `altArts.s3` settings with their GitHub names, the deploy
      workflow, `imageUrl` in the admin API, Copy image link with a check icon and a toast
- [x] Display: `cardImageSrc(code, art, { full })`; hover and zoom use the full image, everything
      else the small one
- [x] `fetchdata` restores missing images for the arts in the database; `fetch-alt-arts` removed
- [x] Ops: images on the `throneteki-card-images` volume (`subPath: alts`), the
      `throneteki-alt-arts` volume removed, nginx at `/img/cards/alts/`
- [x] Specs: image preparing and storing (`test/server/altArtImages.spec.js`), the create, edit
      and delete routes with storage failures (`test/server/api/altArtsRoutes.spec.js`), the single
      permission (`test/server/api/altArts.spec.js`), image paths
      (`test/client/altArtImages.spec.js`), and replacing and deleting drafts (DB spec). The unit
      suite, the DB suite and a production build pass.
- [x] Cleanup round: shared limits and checks (`shared/altArts.js`); both image copies handled by
      `AltArtStorageService` (with `test/server/services/AltArtStorage.spec.js`); card and occasion
      checked before image work; the browser reads an image's size once; the small image for
      admin previews; `writeAtomically` shared with the card image fetch
      (`server/util.js`); alt-art restore no longer tied to the card image source.
- **Not checked:**
    - Uploading to a real bucket: no Spaces details are configured here. The S3 calls are covered
      by route specs with a stand-in.
    - Helm isn't installed here, so the templates weren't rendered.
    - The end-to-end check below, by hand.

### Phase 7: Large sends, messages and preview (2026-12-14)

- [x] Migration `1797205177669_alt-art-sends.sql`: `alt_art_sends`, and `message`, `send_id` and
      `email_failed_at` on grants; applied, reverted and applied again on the test database;
      `schema.sql` regenerated
- [x] Server sends: `createSend`, `runSend` in batches with `FOR UPDATE SKIP LOCKED`, retry,
      resume on start (`lobby.resumeAltArtSends`), the eligible-accounts list
- [x] Email queue at 10 a second, failures recorded and retried, unsent emails resumed
- [x] Progress pushed to admins (throttled) and polled; players' reloads spread out
- [x] Message on grants and codes, in the pop-up and the email; Admin note
- [x] Send tab: confirm with the count, Sends panel with progress bars and retries, Preview with
      two tabs, large account lists, All verified accounts
- [x] Mock page: `/admin/alt-arts?mock=1`
- [x] Specs: sends in batches, failure and retry, eligible accounts, email bookkeeping and
      messages (DB); the email queue and the progress relay; the send, retry and preview routes;
      the send options; the large list and Sends panel rendered to HTML
- **Not checked:** the Send tab and the mock page in a browser, and a real send of thousands of
  accounts with emails going out.

### Phase 8: Review of #3867 (2026-12-16)

- [x] Sending to every account is `server/scripts/altArts.js`; admin sends are capped at 1,000 and
      added in one statement during the request
- [x] Migration `1797383285570_alt-art-emails-without-sends.sql`: drops `alt_art_sends` and
      `send_id`, adds `email_claimed_at`; applied, reverted and applied again on the test
      database; `schema.sql` regenerated
- [x] Emails claimed before sending; no resume on restart; the 1 MB body limit is gone
- [x] Removed: the send runner, the eligible-accounts route, the sends routes, the Sends panel,
      Send history, All verified accounts and the mock sends
- [x] Codes are added in one statement; the expiry sweep runs in `MaintenanceService`
- [x] Comments that only said what code is or does are gone
- [x] Specs: sends within the request and the 1,000 cap, sending to everyone, email claims (DB);
      the claimed email queue and the script's email run; the send route and its body size
- **Not checked:** the script with `--apply` against a real mail server, and the Send tab in a
  browser.

## Checking it end to end

Run on a dev stack:

1. As an admin, with the S3 settings in `config/local.json5`, create an art: the image field is
   locked until a card is picked; a wrongly shaped, too small or non-image file shows an error; a
   WebP works; a plot shows a landscape preview. Save it as a draft (Draft chip, not in Send). The
   files are in `public/img/cards/alts` and the bucket's `alts/` folder, and Copy image link opens
   the image. Replace the image: the old files go from both places. Delete another draft: its files
   go too. Then activate the first art.
2. Send it to user B. Check the email log, B's badge, and the pop-up appearing live.
3. B redeems it. The art is in use, and B starts a game with C.
4. C sees B's art and the hover star. C turns alt arts off and sees the original.
5. Generate a code locked to C. B can't redeem it; C can.
6. Revoke B's grant. B's next game shows the original.
7. Tracking shows each row with the right chips and dates.

8. Hover over B's card on the board: the zoomed card uses the full image and stays sharp; the board
   card uses the small one. Delete the local `alts` folder and run `node server/scripts/fetchdata.js`
   (card images already there are skipped): the alt-art images come back from S3.

9. In Send, Bulk add 1,001 names: the last is skipped as over the limit. Send to the rest: it
   finishes before the toast, and the emails go out at 10 a second. Run
   `npm run alt-arts -- --everyone --art <id> --by <admin>` without and then with `--apply`, then
   `--emails --apply`. Preview shows the message in the pop-up.

## Open questions

- None right now. Add new ones here, and move each answer into Decisions.

## Review notes

Add review concerns as V1, V2, …, each marked **fix now** or given a phase.

- **V14** (fixed, Phase 6): `npm run test:db` on a machine whose `config/local.json5` names the dev
  database runs against it, because `local.json5` loads after `test.json5`, and the specs truncate
  every table. Run it with `NODE_CONFIG={"db":{"database":"throneteki_test"}}`, or put that
  database in a `config/local-test.json5`. Not a code change; noted here so it isn't hit again.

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

| Date       | Note                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | Plan written from the shared page. No code yet.                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-03 | Image URLs from any host, with a live preview; titles out; Draft chip.                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-03 | Phase 2 done: image import and preview, admin API, Vault admin page.                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-03 | Phase 3 done: player API, redeem limiters, email, live notice, expiry timer, Vault page, redeem pop-up, badges.                                                                                                                                                                                                                                                                                                                           |
| 2026-12-03 | Phase 4 done: arts reach games and every card view; Appearance setting; client and engine specs.                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-03 | Phase 5 done: volume, nginx, fetch script, docs. A real image downloaded from DigitalOcean Spaces came through at card size. **Still to do:** the end-to-end check on a running dev stack.                                                                                                                                                                                                                                                |
| 2026-12-03 | Phase 1 done on `feature/vault`: migration, permissions, `AltArtService`, code helpers. 22 DB specs and 5 unit specs pass; the full DB suite (158) passes.                                                                                                                                                                                                                                                                                |
| 2026-12-04 | Review V1–V3: faster card picker, required For fields, paged Tracking, phone layouts.                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-04 | Review V4–V5: picker saves on Save; art name replaced by an optional description; For renamed Occasion.                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-04 | Review V6: paged Arts list and Vault grid, retired arts archived behind a filter, search pickers for arts.                                                                                                                                                                                                                                                                                                                                |
| 2026-12-04 | Review V7: checkbox filters on one row, New art in the page actions, faction icons on the Vault page.                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-04 | Review V8: User-Agent on image downloads, clearer download errors, relaxed limits.                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-04 | Review V9: Tracking across all arts, tables with phone cards, newest first, Send from the Arts list, Send preview. Local alt-art data cleared.                                                                                                                                                                                                                                                                                            |
| 2026-12-04 | Review V13: art editor as a modal (a page since 2026-12-11) (View for locked arts); accounts added one at a time and checked; Add to accounts needs `canManageUsers` (the page only, the API still lets senders look up names); codes dialog restyled and opens Tracking on the art; unused codes are deleted, everything else revoked; revoking tells the player's open page; no "next game" wording; `/vault?mock=1` for design review. |
| 2026-12-11 | Phase 6: renamed to Alt Arts, one permission, image uploads (PNG, JPEG, WebP) with full and small copies, S3 storage with a copy link, draft deletion, alt-art restore in `fetchdata`, images on the card-images volume. Unit, DB and route specs pass; not yet tried against a real bucket.                                                                                                                                              |
| 2026-12-11 | Editor page instead of the modal; images refused only when unusable, otherwise stretched or enlarged with a warning; formal "Image …" messages; processing and uploading states. Unit specs and the build pass.                                                                                                                                                                                                                           |
| 2026-12-14 | Phase 7: server-run sends in batches with progress, All verified accounts, large lists, message to players, preview with email, mock page. Unit and DB specs pass.                                                                                                                                                                                                                                                                        |
| 2026-12-14 | A send leaves out names with no account or whose account already has the art when it is created, so a send only counts the accounts it gives the art to; there is no "already had it" count.                                                                                                                                                                                                                                              |
| 2026-12-14 | ~~Send has a Preview with two tabs.~~ Replaced the same day: Preview pop-up (the real pop-up) and Preview email are separate buttons.                                                                                                                                                                                                                                                                                                     |
| 2026-12-14 | Sends show in Tracking, not on Send: only those still running, emailing or failed, plus any already shown on that visit. Send history lists them all. Sending moves the page to Tracking.                                                                                                                                                                                                                                                 |
| 2026-12-14 | Arts are never sent to unverified accounts: they are skipped when names are checked ("Email not verified"), when a send is created and when each batch runs. A code can still be locked to one.                                                                                                                                                                                                                                           |
| 2026-12-14 | Account lists page 100 at a time, with a search and filters past 50.                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-14 | A grant redeemed before its email went out is left out of the send's email count, so a send can't stay Emailing for good.                                                                                                                                                                                                                                                                                                                 |
| 2026-12-14 | Sends moved to Tracking with Send history; verified accounts only; paged account lists; admin note shown; email count fix. Unit and DB specs pass.                                                                                                                                                                                                                                                                                        |
| 2026-12-14 | Tracking updates live: every change to grants (redeemed, revoked, expired, codes generated or deleted) tells admins on the page, at most once a second, and the grant list and counts reload.                                                                                                                                                                                                                                             |
| 2026-12-14 | A finished send leaves Tracking once no email is still to go, even if some failed; Retry failed emails stays on Send history. A send started on the visit always shows there first.                                                                                                                                                                                                                                                       |
| 2026-12-14 | Live grant updates for admins; finished sends with failed emails leave Tracking; fixed the keep parameter in the active sends query. Unit and DB specs pass.                                                                                                                                                                                                                                                                              |
| 2026-12-14 | One rule for who can be sent an art, everywhere: verified and not disabled (`CanReceiveSql`). Disabled names are skipped with "Account disabled".                                                                                                                                                                                                                                                                                         |
| 2026-12-14 | The send counters for "already had it" and "not found" are gone from `alt_art_sends`, as sends leave those names out when created. The migration was edited before merging.                                                                                                                                                                                                                                                               |
| 2026-12-14 | Review: one eligibility rule, cheaper send queries, sends refresh only sends, shared helpers (counts, dates, send phase, sleep, startSend, limits), comment and design fixes. Unit and DB specs pass.                                                                                                                                                                                                                                     |
| 2026-12-16 | Phase 8, from the #3867 review: the send runner, progress view and All verified accounts replaced by a script and a 1,000-account cap; emails claimed; expiry in `MaintenanceService`; codes in one insert. Unit and DB specs pass.                                                                                                                                                                                                       |
