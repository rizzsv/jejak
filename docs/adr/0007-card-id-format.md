# 0007. Card ID format: project key and number

- Status: Accepted
- Source: DECISIONS.md #2, #92, #97, #102; Linear RIZ-108; `packages/shared/src/board.ts`

## Context

Cards need an ID people can say, type and paste: into a commit message, a chat, a link or the
command palette. The database id (ULID-style) is unique but long and meaningless. Each card already
has a per-project number, and each project a short key that never changes (DECISIONS #80).

## Decision

A card's ID is `KEY-N`: the project key in upper case, a hyphen and the card number without
padding, for example `JJK-12`.

- `formatCardRef(key, number)` writes it; `parseCardRef(text)` reads it. Parsing ignores case and
  surrounding spaces, accepts a key of 2 to 5 letters and digits starting with a letter (the
  project key rule) and a number from 1 to 999,999,999. Anything else is not a card ID.
- Numbers come from a counter on the project and are never reused, also after a card is archived
  or deleted, so an ID never points at a different card later.
- The board URL uses it (`?card=JJK-12`, normalised to upper case). A bare number (`?card=12`) from
  older links still opens the card.
- `GET /api/v1/cards/by-number/:ref` resolves an ID to its project and title, only among the
  signed-in user's projects and only live cards; the palette uses it when the search looks like
  an ID.
- The ID is copied from the card, the panel or with Ctrl/Cmd+. ("ID disalin").

## Consequences

- IDs are short and stable, and they carry the project, so a pasted ID is enough to find the card.
- The key cannot change, or every written ID would break. Renaming a key would need redirects and
  is out of scope.
- IDs are only unique per user: two users can both have `JJK-12`. The lookup is always scoped to
  the signed-in user, so this never leaks or mixes cards.
