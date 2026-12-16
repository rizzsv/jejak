import { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { DialogOverlay } from "./dialog";
import { useReturnFocus } from "./use-return-focus";

/** Left drawer built on Dialog: focus trap, Esc to close, scroll lock come from Radix. */
export const Sheet = DialogPrimitive.Root;
export const SheetTitle = DialogPrimitive.Title;
export const SheetDescription = DialogPrimitive.Description;

export function SheetContent({
  className,
  children,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  const returnFocus = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-drawer max-w-full flex-col border-r border-border bg-surface shadow-md data-[state=closed]:animate-slide-out-left data-[state=open]:animate-slide-in-left",
          className,
        )}
        {...props}
        {...returnFocus}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/**
 * Right-hand panel (card detail): side panel of 480px from 1024px up, full screen below.
 * Focus trap and Esc come from Radix Dialog; focus return from useReturnFocus.
 */
export function SidePanelContent({
  className,
  children,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  const returnFocus = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay className="hidden lg:block" />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-background data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in lg:left-auto lg:w-panel lg:border-l lg:border-border lg:shadow-md lg:data-[state=closed]:animate-slide-out-right lg:data-[state=open]:animate-slide-in-right",
          className,
        )}
        {...props}
        {...returnFocus}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
