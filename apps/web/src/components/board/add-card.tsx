import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createCardInputSchema } from "@vaaleant/shared";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, unwrap } from "@/lib/api";
import { errorMessage } from "../error-state";
import { strings } from "@/strings";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Icon } from "@/components/ui/icon";

/**
 * Inline "Tambah card" at the bottom of a column (RIZ-100). Enter saves and keeps the field open
 * for the next card, Esc or leaving an empty field closes it. Input is kept when saving fails.
 */
export function AddCard({
  projectKey,
  columnId,
  columnName,
  open,
  onOpenChange,
}: {
  projectKey: string;
  columnId: string;
  columnName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const create = useMutation({
    mutationFn: (value: string) =>
      unwrap(
        api.api.v1.projects[":key"].cards.$post({
          param: { key: projectKey },
          json: { columnId, title: value },
        }),
      ),
    onSuccess: async () => {
      setTitle("");
      await queryClient.invalidateQueries({ queryKey: ["project", projectKey, "board"] });
      input.current?.focus();
    },
    onError: (failure) => {
      setError(errorMessage(failure, strings.board.addCardFailed));
    },
  });

  const close = () => {
    onOpenChange(false);
    setError(null);
    requestAnimationFrame(() => opener.current?.focus());
  };

  if (!open) {
    return (
      <Button
        ref={opener}
        variant="ghost"
        size="sm"
        className="justify-start text-muted-foreground"
        aria-label={strings.board.addCardTo(columnName)}
        onClick={() => {
          onOpenChange(true);
        }}
      >
        <Icon icon={Plus} />
        {strings.board.addCard}
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = createCardInputSchema.shape.title.safeParse(title);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? strings.board.addCardFailed);
          return;
        }
        setError(null);
        create.mutate(parsed.data);
      }}
    >
      <Input
        ref={input}
        value={title}
        maxLength={200}
        aria-label={strings.board.addCardTo(columnName)}
        placeholder={strings.board.addCardPlaceholder}
        aria-invalid={error ? true : undefined}
        disabled={create.isPending}
        onChange={(event) => {
          setTitle(event.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setTitle("");
            close();
          }
        }}
        onBlur={() => {
          if (title.trim() === "" && !create.isPending) close();
        }}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
