import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { deleteAccountInputSchema, updateAccountInputSchema } from "@vaaleant/shared";
import { LogOut } from "lucide-react";
import { useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/components/error-state";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/misc";
import { ApiRequestError, api, send, unwrap } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { apiFieldErrors, zodFieldErrors } from "@/lib/form-errors";
import type { FieldErrors } from "@/lib/form-errors";
import { sessionQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { THEMES, useTheme } from "@/theme";
import { THEME_ICONS } from "@/components/command-menu";
import { cn } from "@/lib/cn";

/*
 * Account settings (RIZ-91): display name, theme, sign out here or everywhere, delete account.
 * Every change goes through the API with the session; nothing here sends a user id.
 */
export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const session = useQuery(sessionQuery);
  const user = session.data?.user;
  if (!user) return null;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6">
      <h1 className="text-xl font-semibold">{strings.settings.title}</h1>
      <Section title={strings.settings.profile} description={strings.settings.profileDescription}>
        <ProfileForm name={user.name} email={user.email} image={user.image ?? null} />
      </Section>
      <Section title={strings.settings.theme} description={strings.settings.themeDescription}>
        <ThemeChoice />
      </Section>
      <Section title={strings.settings.sessions} description={strings.settings.sessionsDescription}>
        <SessionActions />
      </Section>
      <Section
        title={strings.settings.deleteTitle}
        description={strings.settings.deleteDescription}
        danger
      >
        <DeleteAccount email={user.email} />
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  danger = false,
  children,
}: {
  title: string;
  description: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-4 rounded-lg border p-4",
        danger ? "border-destructive/30" : "border-border",
      )}
      aria-label={title}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function ProfileForm({
  name,
  email,
  image,
}: {
  name: string;
  email: string;
  image: string | null;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(name);
  const [errors, setErrors] = useState<FieldErrors>({});

  const save = useMutation({
    mutationFn: (input: { name: string }) => unwrap(api.api.v1.account.$patch({ json: input })),
    onSuccess: async (account) => {
      setValue(account.name);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      toast.success(strings.settings.saved);
    },
    onError: (error) => {
      const fields = apiFieldErrors(error);
      setErrors(fields);
      if (Object.keys(fields).length === 0) {
        toast.error(errorMessage(error, strings.settings.saveFailed));
      }
    },
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const parsed = updateAccountInputSchema.safeParse({ name: value });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    save.mutate(parsed.data);
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
      <div className="flex items-center gap-3">
        <Avatar src={image} name={value || email} />
        <span className="truncate text-sm text-muted-foreground">{email}</span>
      </div>
      <Field label={strings.settings.name} error={errors.name}>
        {(control) => (
          <Input
            {...control}
            value={value}
            maxLength={80}
            autoComplete="name"
            onChange={(event) => {
              setValue(event.target.value);
              if (errors.name) setErrors({});
            }}
          />
        )}
      </Field>
      <Field label={strings.settings.email} hint={strings.settings.emailHint}>
        {(control) => <Input {...control} value={email} readOnly disabled />}
      </Field>
      <div>
        <Button type="submit" loading={save.isPending} disabled={value.trim() === name}>
          {strings.settings.save}
        </Button>
      </div>
    </form>
  );
}

function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="sr-only">{strings.settings.theme}</legend>
      {THEMES.map((item) => (
        <label
          key={item}
          className={cn(
            "inline-flex h-control cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-fast has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
            theme === item ? "border-foreground" : "border-border hover:bg-muted",
          )}
        >
          <input
            type="radio"
            name="theme"
            value={item}
            checked={theme === item}
            onChange={() => {
              setTheme(item);
            }}
            className="sr-only"
          />
          <Icon icon={THEME_ICONS[item]} />
          {strings.theme[item]}
        </label>
      ))}
    </fieldset>
  );
}

function SessionActions() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<"here" | "everywhere" | null>(null);

  const leave = async () => {
    queryClient.clear();
    await navigate({ to: "/login" });
  };

  const signOutHere = async () => {
    setPending("here");
    await authClient.signOut();
    await leave();
  };

  const signOutEverywhere = async () => {
    setPending("everywhere");
    const { error } = await authClient.revokeSessions();
    if (error) {
      setPending(null);
      setConfirming(false);
      toast.error(strings.settings.signOutEverywhereFailed);
      return;
    }
    await leave();
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        loading={pending === "here"}
        disabled={pending !== null}
        onClick={() => void signOutHere()}
      >
        <Icon icon={LogOut} />
        {strings.user.signOut}
      </Button>
      <Button
        variant="secondary"
        disabled={pending !== null}
        onClick={() => {
          setConfirming(true);
        }}
      >
        {strings.settings.signOutEverywhere}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={strings.settings.signOutEverywhereTitle}
        body={strings.settings.signOutEverywhereBody}
        confirmLabel={strings.settings.signOutEverywhere}
        pending={pending === "everywhere"}
        onConfirm={() => void signOutEverywhere()}
      />
    </div>
  );
}

function DeleteAccount({ email }: { email: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [needsReauth, setNeedsReauth] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const reset = () => {
    setTyped("");
    setErrors({});
    setFailure(null);
    setNeedsReauth(false);
  };

  const remove = useMutation({
    mutationFn: (input: { email: string }) =>
      send(api.api.v1.account.delete.$post({ json: input })),
    onSuccess: async () => {
      queryClient.clear();
      await navigate({ to: "/login" });
    },
    onError: (error) => {
      if (error instanceof ApiRequestError && error.code === "reauthentication_required") {
        setNeedsReauth(true);
        return;
      }
      const fields = apiFieldErrors(error);
      setErrors(fields);
      if (Object.keys(fields).length === 0) {
        setFailure(errorMessage(error, strings.settings.deleteFailed));
      }
    },
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    setFailure(null);
    setNeedsReauth(false);
    const parsed = deleteAccountInputSchema.safeParse({ email: typed });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    remove.mutate(parsed.data);
  };

  const signInAgain = async () => {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/login", search: { next: "/settings" } });
  };

  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  return (
    <div>
      <Button
        variant="destructive"
        onClick={() => {
          setOpen(true);
        }}
      >
        {strings.settings.deleteOpen}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) reset();
          setOpen(next);
        }}
      >
        <DialogContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 pr-8">
            <DialogTitle>{strings.settings.deleteDialogTitle}</DialogTitle>
            <DialogDescription>{strings.settings.deleteDialogBody(email)}</DialogDescription>
          </div>
          <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
            <Field label={strings.settings.deleteConfirmLabel} error={errors.email}>
              {(control) => (
                <Input
                  {...control}
                  type="email"
                  value={typed}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={email}
                  onChange={(event) => {
                    setTyped(event.target.value);
                    if (errors.email) setErrors({});
                  }}
                />
              )}
            </Field>
            {needsReauth ? (
              <Alert variant="warning" role="alert">
                <p>{strings.settings.reauthRequired}</p>
                <div>
                  <Button variant="secondary" size="sm" onClick={() => void signInAgain()}>
                    {strings.settings.signInAgain}
                  </Button>
                </div>
              </Alert>
            ) : failure ? (
              <Alert variant="destructive" role="alert">
                {failure}
              </Alert>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
              >
                {strings.common.cancel}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                loading={remove.isPending}
                disabled={!matches}
              >
                {strings.settings.deleteConfirm}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
