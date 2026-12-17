import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { ShortcutId } from "./shortcuts";

/*
 * Command registry for the palette (RIZ-96). Screens register what they can do while they are
 * mounted; the palette lists whatever is registered. The project layout adds the active project's
 * commands, which the palette shows first.
 */

export type CommandGroup = "project" | "navigation" | "create" | "view";

export const COMMAND_GROUP_ORDER: CommandGroup[] = ["project", "navigation", "create", "view"];

/** Order while the user is typing: projects first, so a project is one letter and Enter away. */
export const SEARCH_GROUP_ORDER: CommandGroup[] = ["navigation", "project", "create", "view"];

export interface AppCommand {
  id: string;
  label: string;
  group: CommandGroup;
  icon: ReactNode;
  /** Extra words cmdk matches on, e.g. the project key. */
  keywords?: string;
  /** Right-aligned hint, e.g. a project key. */
  detail?: string;
  shortcut?: ShortcutId;
  run: () => void;
}

type SetCommands = (source: string, commands: AppCommand[] | null) => void;

// Two contexts: the setter never changes, so registering does not re-run every registration.
const CommandListContext = createContext<AppCommand[]>([]);
const SetCommandsContext = createContext<SetCommands | null>(null);

export function CommandProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<Map<string, AppCommand[]>>(() => new Map());
  const set = useCallback((source: string, commands: AppCommand[] | null) => {
    setSources((previous) => {
      const next = new Map(previous);
      if (commands === null) next.delete(source);
      else next.set(source, commands);
      return next;
    });
  }, []);
  const commands = useMemo(() => [...sources.values()].flat(), [sources]);
  return (
    <SetCommandsContext.Provider value={set}>
      <CommandListContext.Provider value={commands}>{children}</CommandListContext.Provider>
    </SetCommandsContext.Provider>
  );
}

/** Every registered command, in registration order. */
export function useCommands(): AppCommand[] {
  return useContext(CommandListContext);
}

/**
 * Registers `commands` under `source` while mounted. Re-registers only when a command's id, label
 * or detail changes; `run` always calls the latest closure.
 */
export function useRegisterCommands(source: string, commands: AppCommand[]) {
  const set = useContext(SetCommandsContext);
  const latest = useRef(commands);
  useEffect(() => {
    latest.current = commands;
  });
  const signature = commands
    .map((command) => `${command.id}\u0000${command.label}\u0000${command.detail ?? ""}`)
    .join("\u0001");

  useEffect(() => {
    if (set === null) return undefined;
    set(
      source,
      latest.current.map((command) => ({
        ...command,
        run: () => {
          latest.current.find((item) => item.id === command.id)?.run();
        },
      })),
    );
    return () => {
      set(source, null);
    };
    // signature stands for the commands' content; their closures are read through `latest`.
  }, [set, source, signature]);
}
