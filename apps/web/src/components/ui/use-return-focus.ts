import { useRef } from "react";

type AutoFocusHandler = ((event: Event) => void) | undefined;

/**
 * Focus return for dialogs opened from state rather than a Radix Trigger (Ctrl+K, a button that
 * sets state, a route). Radix's modal content always cancels the default close focus and focuses
 * its trigger; without one, focus fell to <body> and keyboard users lost their place.
 *
 * Remembers what had focus when the content opened and gives focus back to it on close, unless the
 * caller's own onCloseAutoFocus already chose a target (event.defaultPrevented), that element is
 * gone (for example after navigating away), or another dialog has taken focus in the meantime.
 */
export function useReturnFocus(
  onOpenAutoFocus: AutoFocusHandler,
  onCloseAutoFocus: AutoFocusHandler,
) {
  const opener = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus: (event: Event) => {
      // Radix fires this before it moves focus, so activeElement is still the opener.
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      const target = opener.current;
      opener.current = null;
      if (event.defaultPrevented || !target?.isConnected) return;
      // Something else already holds focus, e.g. the commit dialog opened from the palette.
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      event.preventDefault();
      target.focus();
    },
  };
}
