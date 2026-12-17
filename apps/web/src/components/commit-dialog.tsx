import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { progressCommitInputSchema } from "@vaaleant/shared";
import type { ProgressCommit } from "@vaaleant/shared";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, SyntheticEvent } from "react";
import { toast } from "sonner";
import { api, ApiRequestError, unwrap } from "@/lib/api";
import { apiFieldErrors, isSubmitShortcut, zodFieldErrors } from "@/lib/form-errors";
import type { FieldErrors } from "@/lib/form-errors";
import { boardQuery } from "@/lib/queries";
import { readStored, writeStored } from "@/lib/storage";
import { strings } from "@/strings";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Field } from "./ui/field";
import { Kbd } from "./ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";

/** Any screen can ask the project layout to open the dialog (palette, empty states). */
export const OPEN_COMMIT_EVENT = "jejak:open-commit";
export function requestCommitDialog() {
  window.dispatchEvent(new Event(OPEN_COMMIT_EVENT));
}

const NO_CARD = "none";

interface Draft {
  done: string;
  lastPosition: string;
  nextStep: string;
  blocker: string;
  cardId: string;
}

const emptyDraft: Draft = {
  done: "",
  lastPosition: "",
  nextStep: "",
  blocker: "",
  cardId: NO_CARD,
};

const draftKey = (projectKey: string) => `jejak-commit-draft:${projectKey}`;

function readDraft(projectKey: string): Draft | null {
  const raw = readStored(draftKey(projectKey));
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Draft>;
    const draft = { ...emptyDraft, ...parsed };
    const hasText = [draft.done, draft.lastPosition, draft.nextStep, draft.blocker].some(
      (value) => typeof value === "string" && value.trim() !== "",
    );
    return hasText ? draft : null;
  } catch {
    return null;
  }
}

function fromCommit(commit: ProgressCommit): Draft {
  return {
    done: commit.done,
    lastPosition: commit.lastPosition,
    nextStep: commit.nextStep,
    blocker: commit.blocker ?? "",
    cardId: commit.card?.id ?? NO_CARD,
  };
}

/**
 * Commit progress (RIZ-122): what is done, where you stopped, what comes next. New commits keep a
 * local draft per project until saved, so closing the dialog or the tab loses nothing.
 */
export function CommitDialog({
  projectKey,
  open,
  onOpenChange,
  editing = null,
}: {
  projectKey: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Commit to edit (within 24 hours); null for a new commit. */
  editing?: ProgressCommit | null;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [restored, setRestored] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const board = useQuery({ ...boardQuery(projectKey), enabled: open });
  const firstField = useRef<HTMLTextAreaElement>(null);

  // Each opening starts from the commit being edited, or from the saved draft.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFailure(null);
    if (editing) {
      setDraft(fromCommit(editing));
      setRestored(false);
      return;
    }
    const saved = readDraft(projectKey);
    setDraft(saved ?? emptyDraft);
    setRestored(saved !== null);
  }, [open, editing, projectKey]);

  const update = (field: keyof Draft, value: string) => {
    setDraft((current) => {
      const next = { ...current, [field]: value };
      if (!editing) writeStored(draftKey(projectKey), JSON.stringify(next));
      return next;
    });
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const save = useMutation({
    mutationFn: async (input: ReturnType<typeof progressCommitInputSchema.parse>) => {
      const commits = api.api.v1.projects[":key"].commits;
      if (editing) {
        return unwrap(
          commits[":id"].$patch({ param: { key: projectKey, id: editing.id }, json: input }),
        );
      }
      return unwrap(commits.$post({ param: { key: projectKey }, json: input }));
    },
    onSuccess: async () => {
      if (!editing) writeStored(draftKey(projectKey), null);
      onOpenChange(false);
      toast.success(editing ? strings.progress.updated : strings.progress.saved);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project", projectKey], exact: true }),
        queryClient.invalidateQueries({ queryKey: ["project", projectKey, "commits"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
    onError: (error) => {
      const fields = apiFieldErrors(error);
      setErrors(fields);
      if (Object.keys(fields).length > 0) return;
      if (error instanceof ApiRequestError && error.status === 409) {
        setFailure(editing ? strings.progress.locked : strings.progress.archived);
      } else {
        setFailure(strings.progress.failed);
      }
    },
  });

  const submit = (event?: SyntheticEvent) => {
    event?.preventDefault();
    if (save.isPending) return;
    setFailure(null);
    const parsed = progressCommitInputSchema.safeParse({
      ...draft,
      cardId: draft.cardId === NO_CARD ? null : draft.cardId,
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    save.mutate(parsed.data);
  };

  const submitOnShortcut = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSubmitShortcut(event)) {
      event.preventDefault();
      submit();
    }
  };

  const cards = [...(board.data?.cards ?? [])].sort((a, b) => b.number - a.number);
  const linkedMissing =
    draft.cardId !== NO_CARD && board.isSuccess && !cards.some((c) => c.id === draft.cardId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-4 flex max-h-dialog flex-col gap-4 overflow-y-auto md:top-12"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          firstField.current?.focus();
        }}
      >
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>
            {editing ? strings.progress.titleEdit : strings.progress.titleNew}
          </DialogTitle>
          <DialogDescription>{strings.progress.description}</DialogDescription>
        </div>

        {restored ? (
          <Alert>
            <p>{strings.progress.draftRestored}</p>
            <div>
              <Button
                variant="ghost"
                size="sm"
                className="-ml-3"
                onClick={() => {
                  writeStored(draftKey(projectKey), null);
                  setDraft(emptyDraft);
                  setRestored(false);
                  firstField.current?.focus();
                }}
              >
                {strings.progress.discardDraft}
              </Button>
            </div>
          </Alert>
        ) : null}

        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={strings.progress.done} error={errors.done}>
            {(control) => (
              <Textarea
                {...control}
                ref={firstField}
                rows={2}
                onKeyDown={submitOnShortcut}
                value={draft.done}
                placeholder={strings.progress.donePlaceholder}
                onChange={(event) => {
                  update("done", event.target.value);
                }}
              />
            )}
          </Field>
          <Field label={strings.progress.lastPosition} error={errors.lastPosition}>
            {(control) => (
              <Textarea
                {...control}
                rows={2}
                onKeyDown={submitOnShortcut}
                value={draft.lastPosition}
                placeholder={strings.progress.lastPositionPlaceholder}
                onChange={(event) => {
                  update("lastPosition", event.target.value);
                }}
              />
            )}
          </Field>
          <Field label={strings.progress.nextStep} error={errors.nextStep}>
            {(control) => (
              <Textarea
                {...control}
                rows={2}
                onKeyDown={submitOnShortcut}
                value={draft.nextStep}
                placeholder={strings.progress.nextStepPlaceholder}
                onChange={(event) => {
                  update("nextStep", event.target.value);
                }}
              />
            )}
          </Field>
          <Field
            label={strings.progress.blocker}
            optional={strings.common.optional}
            error={errors.blocker}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={1}
                onKeyDown={submitOnShortcut}
                value={draft.blocker}
                placeholder={strings.progress.blockerPlaceholder}
                onChange={(event) => {
                  update("blocker", event.target.value);
                }}
              />
            )}
          </Field>
          <Field
            label={strings.progress.card}
            optional={strings.common.optional}
            error={errors.cardId}
          >
            {(control) => (
              <Select
                value={linkedMissing ? NO_CARD : draft.cardId}
                onValueChange={(value) => {
                  update("cardId", value);
                }}
                disabled={!board.isSuccess}
              >
                <SelectTrigger {...control}>
                  <SelectValue placeholder={strings.progress.noCard} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CARD}>{strings.progress.noCard}</SelectItem>
                  {cards.map((card) => (
                    <SelectItem key={card.id} value={card.id}>
                      <span className="font-mono text-xs text-muted-foreground">
                        {projectKey}-{card.number}
                      </span>{" "}
                      {card.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>

          {failure ? (
            <Alert variant="destructive" role="alert">
              <p>{failure}</p>
            </Alert>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <p className="hidden text-sm text-muted-foreground sm:mr-auto sm:block">
              <Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd> {strings.progress.submitHint}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              {strings.common.cancel}
            </Button>
            <Button type="submit" loading={save.isPending}>
              {strings.progress.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
