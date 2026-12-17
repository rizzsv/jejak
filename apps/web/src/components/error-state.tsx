import { RotateCw, TriangleAlert } from "lucide-react";
import { ApiRequestError } from "@/lib/api";
import { strings } from "@/strings";
import { Button } from "./ui/button";
import { Icon } from "@/components/ui/icon";

export function errorMessage(error: unknown, fallback: string = strings.errors.generic): string {
  if (error instanceof ApiRequestError && error.code === "network") return strings.errors.network;
  return fallback;
}

/** Inline error with a retry. Says what failed, never shows raw server text or stack traces. */
export function ErrorState({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-4">
      <p className="flex items-center gap-2 text-base text-destructive">
        <Icon icon={TriangleAlert} />
        {message}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
        {retrying ? null : <Icon icon={RotateCw} />}
        {strings.common.retry}
      </Button>
    </div>
  );
}
