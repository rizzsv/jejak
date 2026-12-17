import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  createProjectInputSchema,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  suggestProjectKey,
} from "@vaaleant/shared";
import type { TagColor } from "@vaaleant/shared";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { api, unwrap } from "@/lib/api";
import { apiFieldErrors, zodFieldErrors } from "@/lib/form-errors";
import type { FieldErrors } from "@/lib/form-errors";
import { strings } from "@/strings";
import { errorMessage } from "./error-state";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Field } from "./ui/field";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { ProjectColorPicker } from "./project-color-picker";

/**
 * New project (RIZ-92, RIZ-94): name, key (suggested from the name until edited), description and
 * color, validated with the same schema as the API. The API adds the five default columns; the
 * user lands on the new board.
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
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<TagColor>("slate");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setKey("");
    setKeyEdited(false);
    setDescription("");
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
      description,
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
                maxLength={PROJECT_NAME_MAX}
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
                maxLength={5}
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
          <Field
            label={strings.createProject.projectDescription}
            optional={strings.common.optional}
            error={errors.description}
          >
            {(control) => (
              <Textarea
                {...control}
                value={description}
                rows={2}
                maxLength={PROJECT_DESCRIPTION_MAX}
                placeholder={strings.createProject.projectDescriptionPlaceholder}
                onChange={(event) => {
                  setDescription(event.target.value);
                  if (errors.description) {
                    setErrors((current) => ({ ...current, description: undefined }));
                  }
                }}
              />
            )}
          </Field>
          <ProjectColorPicker name="create-project-color" value={color} onChange={setColor} />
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
