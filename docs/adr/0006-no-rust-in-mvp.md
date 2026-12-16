# 0006. No Rust in the MVP; WebAssembly later for heavy processing

- Status: Accepted
- Source: PRD ("Rust: tidak dipakai di MVP. Opsi untuk nanti … sebagai WebAssembly"); Linear
  RIZ-70 scope item 6

## Context

The MVP is CRUD, a kanban and a markdown editor. None of it is CPU-bound. A second language would
add a toolchain, a build step and a skill requirement for one developer.

## Decision

No Rust in the MVP. If a later feature is CPU-heavy (for example parsing or generating from a
PRD), consider Rust compiled to WebAssembly, run in the browser or in a Worker.

## Consequences

- One language and one toolchain for the MVP (ADR 0001).
- Heavy work first goes to the browser in TypeScript; Rust/WASM is revisited only when a measured
  CPU limit is hit (Worker: 10 ms CPU per request on the free plan).
