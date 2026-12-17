import { createContext, useContext } from "react";

/** Dialogs owned by the app layout that any screen can open (palette, dashboard, empty states). */
export interface AppActions {
  openCreateProject: () => void;
  openShortcuts: () => void;
  openPalette: () => void;
}

const noop = () => undefined;

export const AppActionsContext = createContext<AppActions>({
  openCreateProject: noop,
  openShortcuts: noop,
  openPalette: noop,
});

export function useAppActions(): AppActions {
  return useContext(AppActionsContext);
}
