import { Mail } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { z } from "zod";
import type { ActionResult } from "@/lib/auth-actions";
import { strings } from "@/strings";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Icon } from "@/components/ui/icon";

export const RESEND_COOLDOWN_SECONDS = 30;
const emailSchema = z.email();

type State =
  { step: "form"; error: string | null } | { step: "sent"; email: string; error: string | null };

export function MagicLinkForm({ onSend }: { onSend: (email: string) => Promise<ActionResult> }) {
  const [state, setState] = useState<State>({ step: "form", error: null });
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputId = useId();
  const errorId = useId();
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => {
      setCooldown((value) => value - 1);
    }, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [cooldown]);

  useEffect(() => {
    if (state.step === "sent") sentHeadingRef.current?.focus();
  }, [state.step]);

  const send = async (address: string) => {
    setPending(true);
    const result = await onSend(address);
    setPending(false);
    if (result.ok) {
      setState({ step: "sent", email: address, error: null });
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } else {
      setState((previous) => ({ ...previous, error: result.message }));
    }
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (trimmed === "") {
      setState({ step: "form", error: strings.login.emailRequired });
      return;
    }
    if (!emailSchema.safeParse(trimmed).success) {
      setState({ step: "form", error: strings.login.emailInvalid });
      return;
    }
    void send(trimmed);
  };

  if (state.step === "sent") {
    return (
      <div className="flex flex-col gap-3" aria-live="polite">
        <h2
          ref={sentHeadingRef}
          tabIndex={-1}
          className="flex items-center gap-2 text-lg font-semibold outline-none"
        >
          <Icon icon={Mail} className="text-primary" />
          {strings.login.sentTitle}
        </h2>
        <p className="text-base text-muted-foreground">{strings.login.sentBody(state.email)}</p>
        {state.error ? (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={cooldown > 0}
            loading={pending}
            onClick={() => void send(state.email)}
          >
            {cooldown > 0 ? strings.login.resendIn(cooldown) : strings.login.resend}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setState({ step: "form", error: null });
            }}
          >
            {strings.login.useOtherEmail}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-2">
      <Label htmlFor={inputId}>{strings.login.emailLabel}</Label>
      <Input
        id={inputId}
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        placeholder={strings.login.emailPlaceholder}
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
        aria-invalid={state.error !== null || undefined}
        aria-describedby={state.error ? errorId : undefined}
      />
      {state.error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" loading={pending} className="mt-2 coarse:h-touch">
        {strings.login.emailSubmit}
      </Button>
    </form>
  );
}
