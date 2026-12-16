# Accessibility

Target: **WCAG 2.2 level AA** for every screen, in light and dark, with mouse, keyboard, touch and a
screen reader. The full audit before launch is RIZ-128 (milestone 8); this page sets the rules that
every screen follows from the start and says how each is checked.

## Automated checks (run in CI)

| Check                                                                       | Where                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------- |
| Contrast of every color token pair, light and dark (≥ 4.5:1 text, ≥ 3:1 UI) | `apps/web/src/styles/tokens.test.ts`                    |
| JSX accessibility lint (labels, alt, roles, interactive elements)           | `eslint-plugin-jsx-a11y` in `packages/config/eslint.js` |
| Reduced motion turns dialog animation off                                   | `apps/web/e2e/design-system.spec.ts`                    |
| Forms announce errors (`role="alert"`) and are labelled (`getByLabel`)      | `apps/web/e2e/auth-shell.spec.ts`, unit tests           |

Automated checks do not replace a manual pass with keyboard and a screen reader (NVDA on Windows,
VoiceOver on iOS/macOS) for each new screen.

## Rules

### Perceivable

- Text contrast ≥ 4.5:1; focus rings, input borders and icons that carry meaning ≥ 3:1. Values in
  [COLOR_TOKENS.md](COLOR_TOKENS.md).
- Color is never the only signal: labels show their name, priorities have an icon and a word,
  errors have text, the active tab is bold and underlined.
- Text resizes to 200% without loss; layouts reflow down to 320px wide (no horizontal scroll except
  the board, which scrolls by design).
- Images: decorative icons `aria-hidden="true"`; avatars `alt=""` because the name is next to them.
- Page language is `id` (`<html lang="id">`); code and IDs use `font-mono` but stay plain text.

### Operable

- Everything works with the keyboard, in a logical order. No keyboard traps except intentional focus
  traps in dialogs and sheets, which close with Esc.
- Visible focus: 2px `--ring` outline with 2px offset on `:focus-visible`, never removed.
- Skip link "Lewati ke konten" is the first tab stop and moves focus to `<main id="main">`.
- Single-key shortcuts (`[`, later `C`, `?`) are ignored while typing in inputs, textareas, selects
  and editors (`isTypingTarget`). A settings switch to turn them off comes with the shortcut system
  (RIZ-97), as WCAG 2.1.4 requires for single-character shortcuts.
- Touch targets are at least 44×44px on coarse pointers (`tap-target`, `coarse:` variant); 24px
  minimum spacing elsewhere (WCAG 2.5.8).
- Drag and drop always has a keyboard and a non-drag alternative (dnd-kit keyboard sensor plus a
  "Pindahkan ke…" menu on the card), WCAG 2.5.7.
- Motion: only 120–200ms open/close transitions; `prefers-reduced-motion: reduce` removes them.

### Understandable

- One language (Indonesian, "kamu"), plain sentences, the same word for the same thing everywhere
  (`strings.ts`).
- Every input has a visible `<label>`. Help and error text are linked with `aria-describedby`;
  invalid fields get `aria-invalid`.
- Errors say what happened and what to do, and never clear what the user typed.
- Destructive actions name the object and the consequence and need confirmation.

### Robust

- Native elements first (`<button>`, `<a>`, `<nav>`, `<main>`, `<h1>`…); Radix primitives for
  dialogs, menus, tooltips and popovers so roles and keyboard behavior are correct.
- One `<h1>` per page (the project name inside a project); headings do not skip levels.
- Status changes are announced: `role="alert"` for errors, a polite live region for toasts and
  "Tersimpan", `aria-busy` on loading regions and buttons.
- Icon-only buttons have `aria-label`; the tooltip is supplementary, never the only name.

## Manual checklist per screen (part of the PR template)

1. Tab through the whole screen: every action reachable, order logical, focus always visible.
2. Open and close every dialog, menu and panel with the keyboard; focus returns to the trigger.
3. Zoom to 200% and check a 320px-wide window.
4. Light and dark screenshots.
5. Screen reader pass for new components: name, role, state and announcements.
