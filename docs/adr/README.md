# Architecture decision records

One file per decision: context, decision, consequences. A record is never rewritten after it is
accepted; a later record supersedes it. Smaller implementation choices live in `DECISIONS.md`.

| ADR                                       | Decision                                                   | Status   |
| ----------------------------------------- | ---------------------------------------------------------- | -------- |
| [0001](0001-typescript-on-cloudflare.md)  | TypeScript full stack on Cloudflare (Workers, D1, R2)      | Accepted |
| [0002](0002-react-frontend.md)            | React + Vite for the frontend                              | Accepted |
| [0003](0003-better-auth.md)               | Better Auth for authentication                             | Accepted |
| [0004](0004-tiptap-markdown-documents.md) | TipTap editor, documents stored as markdown                | Proposed |
| [0005](0005-fractional-indexing.md)       | Fractional indexing for card and column order              | Accepted |
| [0006](0006-no-rust-in-mvp.md)            | No Rust in the MVP; WebAssembly later for heavy processing | Accepted |
| [0007](0007-card-id-format.md)            | Card ID is `KEY-N`, parsed ignoring case                   | Accepted |
