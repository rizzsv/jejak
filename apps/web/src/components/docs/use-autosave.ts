import { useQueryClient } from "@tanstack/react-query";
import { updateDocumentInputSchema } from "@vaaleant/shared";
import type { DocumentDetail } from "@vaaleant/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiRequestError, unwrap } from "@/lib/api";

export const AUTOSAVE_DELAY_MS = 1000;

export type SaveStatus = "saved" | "dirty" | "saving" | "failed" | "conflict" | "too_large";

interface Snapshot {
  title: string;
  content: string;
}

/**
 * Autosave for one open document (RIZ-110). Saves a second after the last keystroke, one request
 * at a time, sending only the fields that changed and the `updatedAt` it last saw. A stale base
 * answers 409 and nothing is overwritten: the editor then asks which text to keep. Leaving the
 * page with unsaved text sends it once more (and the browser asks before closing the tab).
 */
export function useDocumentAutosave(projectKey: string, initial: DocumentDetail) {
  const queryClient = useQueryClient();
  const [title, setTitleState] = useState(initial.title);
  const [content, setContentState] = useState(initial.content);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [titleError, setTitleError] = useState<string | null>(null);

  const local = useRef<Snapshot>({ title: initial.title, content: initial.content });
  const saved = useRef<Snapshot>({ title: initial.title, content: initial.content });
  const base = useRef(initial.updatedAt);
  const inFlight = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const blocked = useRef(false); // conflict: wait for the user to choose a text

  const documentKey = ["project", projectKey, "document", initial.id] as const;
  const endpoint = api.api.v1.projects[":key"].documents[":id"];

  const patchFor = useCallback(() => {
    const patch: { title?: string; content?: string } = {};
    if (local.current.title.trim() !== saved.current.title) patch.title = local.current.title;
    if (local.current.content !== saved.current.content) patch.content = local.current.content;
    return patch;
  }, []);

  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (inFlight.current || blocked.current) return;
    const patch = patchFor();
    if (patch.title === undefined && patch.content === undefined) {
      setStatus("saved");
      return;
    }
    const parsed = updateDocumentInputSchema.safeParse({ ...patch, baseUpdatedAt: base.current });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      if (field === "content") {
        setStatus("too_large");
      } else {
        setTitleError(parsed.error.issues[0]?.message ?? null);
        setStatus("dirty");
      }
      return;
    }
    setTitleError(null);
    inFlight.current = true;
    setStatus("saving");
    try {
      const next = await unwrap(
        endpoint.$patch({ param: { key: projectKey, id: initial.id }, json: parsed.data }),
      );
      base.current = next.updatedAt;
      saved.current = { title: next.title, content: next.content };
      queryClient.setQueryData(documentKey, next);
      void queryClient.invalidateQueries({ queryKey: ["project", projectKey, "documents"] });
      inFlight.current = false;
      const more = patchFor();
      if (more.title !== undefined || more.content !== undefined) {
        setStatus("dirty");
        timer.current = window.setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
      } else {
        setStatus("saved");
      }
    } catch (error) {
      inFlight.current = false;
      if (error instanceof ApiRequestError && error.status === 409) {
        blocked.current = true;
        setStatus("conflict");
      } else {
        setStatus("failed");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs only; stable per document
  }, [projectKey, initial.id]);

  const schedule = useCallback(() => {
    setStatus((current) => (current === "conflict" ? current : "dirty"));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
  }, [save]);

  const setTitle = (value: string) => {
    local.current = { ...local.current, title: value };
    setTitleState(value);
    schedule();
  };
  const setContent = (value: string) => {
    local.current = { ...local.current, content: value };
    setContentState(value);
    schedule();
  };

  /** Conflict: take the server's text and drop ours. */
  const takeTheirs = useCallback(async () => {
    const current = await queryClient.query({
      queryKey: documentKey,
      queryFn: () => unwrap(endpoint.$get({ param: { key: projectKey, id: initial.id } })),
      staleTime: 0,
    });
    base.current = current.updatedAt;
    saved.current = { title: current.title, content: current.content };
    local.current = { title: current.title, content: current.content };
    setTitleState(current.title);
    setContentState(current.content);
    blocked.current = false;
    setStatus("saved");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs only
  }, [projectKey, initial.id]);

  /** Conflict: keep our text and save it over the newer version (which becomes a version). */
  const keepMine = useCallback(async () => {
    const current = await queryClient.query({
      queryKey: documentKey,
      queryFn: () => unwrap(endpoint.$get({ param: { key: projectKey, id: initial.id } })),
      staleTime: 0,
    });
    base.current = current.updatedAt;
    saved.current = { title: current.title, content: current.content };
    blocked.current = false;
    await save();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs only
  }, [projectKey, initial.id, save]);

  /** After a restore the server text is the truth; start over from it. */
  const replace = useCallback((next: DocumentDetail) => {
    window.clearTimeout(timer.current);
    base.current = next.updatedAt;
    saved.current = { title: next.title, content: next.content };
    local.current = { title: next.title, content: next.content };
    setTitleState(next.title);
    setContentState(next.content);
    blocked.current = false;
    setStatus("saved");
  }, []);

  // Warn before closing the tab with unsaved text; send it when leaving the route.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const patch = patchFor();
      if (patch.title !== undefined || patch.content !== undefined) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.clearTimeout(timer.current);
      const patch = patchFor();
      if (!blocked.current && (patch.title !== undefined || patch.content !== undefined)) {
        const parsed = updateDocumentInputSchema.safeParse({
          ...patch,
          baseUpdatedAt: base.current,
        });
        if (parsed.success) {
          void unwrap(
            endpoint.$patch({ param: { key: projectKey, id: initial.id }, json: parsed.data }),
          )
            .then((next) => {
              queryClient.setQueryData(documentKey, next);
              return queryClient.invalidateQueries({
                queryKey: ["project", projectKey, "documents"],
              });
            })
            .catch(() => undefined);
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per document
  }, [projectKey, initial.id]);

  return {
    title,
    content,
    status,
    titleError,
    setTitle,
    setContent,
    retry: () => void save(),
    flush: save,
    takeTheirs,
    keepMine,
    replace,
  };
}
