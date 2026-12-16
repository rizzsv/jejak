import { Toaster as Sonner } from "sonner";

/**
 * Toasts only for results the user cannot see where they are (UX rule 5). Sonner renders a polite
 * live region; errors pass `duration: Infinity` so they stay until dismissed. Unstyled: colors
 * come from the theme tokens, so light and dark need nothing extra.
 */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      closeButton
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-lg border border-border bg-background p-3 text-base text-foreground shadow-md",
          title: "font-medium",
          description: "text-sm text-muted-foreground",
          actionButton:
            "ml-auto inline-flex h-control-sm shrink-0 cursor-pointer items-center rounded-md border border-input px-3 text-sm font-medium hover:bg-muted",
          closeButton:
            "order-last inline-flex size-control-sm shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
          icon: "shrink-0",
          error: "[&_[data-icon]]:text-destructive",
          success: "[&_[data-icon]]:text-success",
        },
      }}
    />
  );
}
