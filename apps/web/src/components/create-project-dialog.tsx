import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createProjectInputSchema, suggestProjectKey, tagColorSchema } from "@vaaleant/shared";
import type { TagColor } from "@vaaleant/shared";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { api, unwrap } from "@/lib/api";
import { apiFieldErrors, zodFieldErrors } from "@/lib/form-errors";
import type { FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/cn";
import { strings } from "@/strings";
import { errorMessage } from "./error-state";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Field } from "./ui/field";
import { Input } from "./ui/input";
import { ColorDot } from "./ui/misc";

/**
 * New project (RIZ-92): name, key (suggested from the name until edited) and color. The API adds
 * the five default columns; the user lands on the new board.
 */
export function CreateProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyEdited, setKeyEdited] = useState(false);
  const [color, setColor] = useState<TagColor>("slate");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setKey("");
    setKeyEdited(false);
    setColor("slate");
    setErrors({});
    setFailure(null);
  };

  const create = useMutation({
    mutationFn: (input: ReturnType<typeof createProjectInputSchema.parse>) =>
      unwrap(api.api.v1.projects.$post({ json: input })),
    onSuccess: async (project) => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      onOpenChange(false);
      reset();
      await navigate({ to: "/p/$projectKey/board", params: { projectKey: project.key } });
    },
    onError: (error) => {
      const fields = apiFieldErrors(error);
      setErrors(fields);
      if (Object.keys(fields).length === 0)
        setFailure(errorMessage(error, strings.createProject.failed));
    },
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    setFailure(null);
    const parsed = createProjectInputSchema.safeParse({
      name,
      color,
      ...(key.trim() ? { key: key.trim() } : {}),
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    create.mutate(parsed.data);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>{strings.createProject.title}</DialogTitle>
          <DialogDescription>{strings.createProject.description}</DialogDescription>
        </div>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={strings.createProject.name} error={errors.name}>
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={80}
                autoComplete="off"
                placeholder={strings.createProject.namePlaceholder}
                onChange={(event) => {
                  setName(event.target.value);
                  if (!keyEdited) setKey(suggestProjectKey(event.target.value) ?? "");
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                }}
              />
            )}
          </Field>
          <Field
            label={strings.createProject.key}
            hint={strings.createProject.keyHint}
            error={errors.key}
          >
            {(control) => (
              <Input
                {...control}
                value={key}
                maxLength={10}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="w-sidebar max-w-full font-mono uppercase"
                onChange={(event) => {
                  setKey(event.target.value.toUpperCase());
                  setKeyEdited(true);
                  if (errors.key) setErrors((current) => ({ ...current, key: undefined }));
                }}
              />
            )}
          </Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{strings.createProject.color}</legend>
            <div className="flex flex-wrap gap-1">
              {tagColorSchema.options.map((option) => (
                <label
                  key={option}
                  className={cn(
                    "inline-flex size-control-sm tap-target cursor-pointer items-center justify-center rounded-md border transition-fast has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                    color === option ? "border-foreground" : "border-transparent hover:bg-muted",
                  )}
                >
                  <input
                    type="radio"
                    name="project-color"
                    value={option}
                    checked={color === option}
                    onChange={() => {
                      setColor(option);
                    }}
                    className="sr-only"
                    aria-label={strings.colors[option]}
                  />
                  <ColorDot color={option} className="size-4" />
                </label>
              ))}
            </div>
          </fieldset>
          {failure ? (
            <Alert variant="destructive" role="alert">
              <p>{failure}</p>
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              {strings.common.cancel}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {strings.createProject.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
