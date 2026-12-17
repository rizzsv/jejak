import {
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  updateProjectInputSchema,
} from "@vaaleant/shared";
import type { Project, TagColor } from "@vaaleant/shared";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { zodFieldErrors } from "@/lib/form-errors";
import type { FieldErrors } from "@/lib/form-errors";
import { useDeleteProject, useSetProjectStatus, useUpdateProject } from "@/lib/project-actions";
import { strings } from "@/strings";
import { errorMessage } from "./error-state";
import { ProjectColorPicker } from "./project-color-picker";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Field } from "./ui/field";
import { Icon } from "./ui/icon";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

/*
 * Project management from the UI (RIZ-94): the "…" menu on sidebar rows, dashboard rows and the
 * project header, and the dialogs it opens. Forms use the API's own Zod schema.
 */

export type ProjectDialog = "edit" | "delete" | null;

/** "…" menu: edit and archive for an active project; restore and delete for an archived one. */
export function ProjectActionsMenu({
  project,
  className,
  tabIndex,
  onOpenDialog,
}: {
  project: Project;
  className?: string;
  /** Lets a list with a roving tabindex take the button out of the tab order. */
  tabIndex?: number | undefined;
  onOpenDialog: (dialog: Exclude<ProjectDialog, null>) => void;
}) {
  const setStatus = useSetProjectStatus();
  const archived = project.status === "archived";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={className}
          tabIndex={tabIndex}
          aria-label={strings.projectActions.menu(project.name)}
        >
          <Icon icon={MoreHorizontal} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {archived ? (
          <>
            <DropdownMenuItem
              onSelect={() => {
                setStatus.mutate({ project, status: "active" });
              }}
            >
              <Icon icon={ArchiveRestore} />
              {strings.projectActions.restore}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onSelect={() => {
                onOpenDialog("delete");
              }}
            >
              <Icon icon={Trash2} />
              {strings.projectActions.deleteOpen}
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem
              onSelect={() => {
                onOpenDialog("edit");
              }}
            >
              <Icon icon={Pencil} />
              {strings.projectActions.edit}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setStatus.mutate({ project, status: "archived" });
              }}
            >
              <Icon icon={Archive} />
              {strings.projectActions.archive}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The dialog the menu asked for, for one project. */
export function ProjectDialogs({
  project,
  dialog,
  onClose,
}: {
  project: Project;
  dialog: ProjectDialog;
  onClose: () => void;
}) {
  return (
    <>
      {dialog === "edit" ? <EditProjectDialog project={project} onClose={onClose} /> : null}
      {dialog === "delete" ? <DeleteProjectDialog project={project} onClose={onClose} /> : null}
    </>
  );
}

/**
 * Name, description and color. Saves optimistically: the dialog closes at once and the change
 * shows everywhere; if the server refuses, it is rolled back with a toast.
 */
function EditProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const update = useUpdateProject(project.key);
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [color, setColor] = useState<TagColor>(project.color);
  const [errors, setErrors] = useState<FieldErrors>({});

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const parsed = updateProjectInputSchema.safeParse({ name, description, color });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    update.mutate(parsed.data, {
      onError: (error) => {
        toast.error(errorMessage(error, strings.projectActions.saveFailed));
      },
    });
    onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>{strings.projectActions.editTitle}</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{project.key}</span>.{" "}
            {strings.projectActions.editDescription}
          </DialogDescription>
        </div>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={strings.createProject.name} error={errors.name}>
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={PROJECT_NAME_MAX}
                autoComplete="off"
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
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
                }}
              />
            )}
          </Field>
          <ProjectColorPicker
            name={`edit-color-${project.key}`}
            value={color}
            onChange={setColor}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {strings.common.cancel}
            </Button>
            <Button type="submit">{strings.common.save}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Permanent delete of an archived project: the project name must be typed out first. */
function DeleteProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const remove = useDeleteProject();
  const [typed, setTyped] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const matches = typed.trim() === project.name.trim();

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!matches) return;
    setFailure(null);
    remove.mutate(project, {
      onSuccess: onClose,
      onError: (error) => {
        setFailure(errorMessage(error, strings.projectActions.deleteFailed));
      },
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !remove.isPending) onClose();
      }}
    >
      <DialogContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>{strings.projectActions.deleteTitle}</DialogTitle>
          <DialogDescription>{strings.projectActions.deleteBody(project.name)}</DialogDescription>
        </div>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={strings.projectActions.deleteConfirmLabel(project.name)}>
            {(control) => (
              <Input
                {...control}
                value={typed}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            )}
          </Field>
          {failure ? (
            <Alert variant="destructive" role="alert">
              <p>{failure}</p>
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={remove.isPending}>
              {strings.common.cancel}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              loading={remove.isPending}
              disabled={!matches}
            >
              {strings.projectActions.deleteConfirm}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Menu plus its dialogs, for places that show one project (sidebar row, dashboard row). */
export function ProjectActions({
  project,
  className,
  tabIndex,
}: {
  project: Project;
  className?: string;
  tabIndex?: number | undefined;
}) {
  const [dialog, setDialog] = useState<ProjectDialog>(null);
  return (
    <>
      <ProjectActionsMenu
        project={project}
        className={cn(className)}
        tabIndex={tabIndex}
        onOpenDialog={setDialog}
      />
      <ProjectDialogs
        project={project}
        dialog={dialog}
        onClose={() => {
          setDialog(null);
        }}
      />
    </>
  );
}
