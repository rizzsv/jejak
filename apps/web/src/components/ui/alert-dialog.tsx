import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { strings } from "@/strings";
import { Button } from "./button";
import { DialogOverlay } from "./dialog";

/**
 * Confirmation for destructive actions. Names the object, the destructive button comes last and
 * focus starts on Cancel (Radix default for AlertDialog.Cancel).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  onConfirm,
  pending = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <DialogOverlay />
        <AlertDialogPrimitive.Content className="fixed top-12 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col gap-4 rounded-lg border border-border bg-background p-6 shadow-md data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in">
          <AlertDialogPrimitive.Title className="text-lg font-semibold">
            {title}
          </AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description className="text-base text-muted-foreground">
            {body}
          </AlertDialogPrimitive.Description>
          <div className="flex justify-end gap-2">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary">{strings.common.cancel}</Button>
            </AlertDialogPrimitive.Cancel>
            <Button
              variant="destructive"
              loading={pending}
              onClick={(event) => {
                event.preventDefault();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
