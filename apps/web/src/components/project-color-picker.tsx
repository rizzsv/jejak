import { tagColorSchema } from "@vaaleant/shared";
import type { TagColor } from "@vaaleant/shared";
import { cn } from "@/lib/cn";
import { strings } from "@/strings";
import { ColorDot } from "./ui/misc";

/** Project color as a radio group of the tag color tokens (never a raw hex). */
export function ProjectColorPicker({
  name,
  value,
  onChange,
}: {
  /** Radio group name, unique per form on the page. */
  name: string;
  value: TagColor;
  onChange: (color: TagColor) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{strings.createProject.color}</legend>
      <div className="flex flex-wrap gap-1">
        {tagColorSchema.options.map((option) => (
          <label
            key={option}
            className={cn(
              "inline-flex size-control-sm tap-target cursor-pointer items-center justify-center rounded-md border transition-fast has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
              value === option ? "border-foreground" : "border-transparent hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => {
                onChange(option);
              }}
              className="sr-only"
              aria-label={strings.colors[option]}
            />
            <ColorDot color={option} className="size-4" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
