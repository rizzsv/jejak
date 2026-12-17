import { SHORTCUT_GROUP_ORDER, SHORTCUTS, shortcutKeys } from "@/lib/shortcuts";
import type { Shortcut, ShortcutId } from "@/lib/shortcuts";
import { strings } from "@/strings";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Kbd } from "./ui/misc";

const entries = Object.entries(SHORTCUTS) as [ShortcutId, Shortcut][];

/** "?" (RIZ-97): every shortcut, read from the same registry the key listener uses. */
export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-4 flex max-h-dialog flex-col gap-4 md:top-12">
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>{strings.shortcuts.title}</DialogTitle>
          <DialogDescription>{strings.shortcuts.description}</DialogDescription>
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          {SHORTCUT_GROUP_ORDER.map((group) => (
            <section key={group} aria-labelledby={`shortcuts-${group}`}>
              <h3
                id={`shortcuts-${group}`}
                className="pb-1 text-xs font-medium text-muted-foreground"
              >
                {strings.shortcuts.groups[group]}
              </h3>
              <dl className="flex flex-col divide-y divide-border">
                {entries
                  .filter(([, shortcut]) => shortcut.group === group)
                  .map(([id, shortcut]) => (
                    <div key={id} className="flex items-center gap-3 py-2">
                      <dt className="text-sm">{shortcut.label}</dt>
                      <dd className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                        {shortcutKeys(id).map((key, index) => (
                          <span key={key} className="flex items-center gap-1">
                            {index > 0 && shortcut.kind === "sequence" ? (
                              <span>{strings.shortcuts.then}</span>
                            ) : null}
                            <Kbd>{key}</Kbd>
                          </span>
                        ))}
                      </dd>
                    </div>
                  ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
