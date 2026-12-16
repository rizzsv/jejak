# 0004. TipTap editor, documents stored as markdown

- Status: Proposed. Confirm or replace when the Documents milestone starts.
- Source: PRD ("editor markdown (misalnya Milkdown atau TipTap) plus renderer Mermaid");
  Linear RIZ-70 scope item 4

## Context

The Documents tab holds PRDs and ERDs. The PRD asks for a markdown editor with preview, Mermaid
and DBML rendering for ERDs, version history, and (Phase 1.5) export of a project to markdown. The
PRD names Milkdown or TipTap; Linear RIZ-70 lists TipTap. No editor code exists yet.

## Decision

Use TipTap (ProseMirror) as the editor and store document content as **markdown text** in
`document.content`, with `document.format` telling markdown, Mermaid, DBML or image apart (the
schema already has both columns). Mermaid and DBML blocks render in the browser.

## Consequences

- Markdown in the database keeps export trivial and versions diffable as plain text.
- TipTap's native format is JSON, so the markdown round trip must be tested (headings, lists,
  tables, code fences, Mermaid blocks) before this record is accepted.
- Rendering happens client-side, which respects the 10 ms Worker CPU limit (ADR 0001).
- If the round trip loses content, Milkdown (markdown-native) is the fallback named in the PRD.
