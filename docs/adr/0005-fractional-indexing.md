# 0005. Fractional indexing for card and column order

- Status: Accepted
- Source: DECISIONS.md #32; Linear RIZ-70 scope item 5; schema in `packages/db/src/schema`

## Context

Cards move between columns and inside a column by drag and drop. Integer positions would force a
renumbering of every card after the drop point, which means many D1 writes per move (the free plan
allows 100,000 row writes per day) and conflicts when two tabs reorder at once.

## Decision

`position` columns on columns and cards are text fractional-index keys (`a0`, `a1`, …). A move
writes one row: the moved item gets a key between its new neighbours. Indexes already exist on
`(project_id, position)` for columns and `(project_id, column_id, position)` for cards.

## Consequences

- One write per move, regardless of list length.
- Keys grow when the same gap is split many times; a rebalance (rewrite keys for one column) can be
  added later if keys get long. Not needed for MVP volumes.
- Two clients can produce the same key. Board queries (Kanban milestone) must sort by
  `(position, id)` so ties stay stable; the next move resolves them.
