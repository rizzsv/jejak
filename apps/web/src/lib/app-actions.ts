import { createContext, useContext } from "react";

/** Dialogs owned by the app layout that any screen can open (palette, dashboard, empty states). */
export interface AppActions {
  openCreateProject: () => void;
  /** "Card baru" with a choice of project and column (RIZ-106). */
  openNewCard: () => void;
  openShortcuts: () => void;
  openPalette: () => void;
}

const noop = () => undefined;

export const AppActionsContext = createContext<AppActions>({
  openCreateProject: noop,
  openNewCard: noop,
  openShortcuts: noop,
  openPalette: noop,
});

export function useAppActions(): AppActions {
  return useContext(AppActionsContext);
}
