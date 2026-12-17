import { toast } from "sonner";
import { strings } from "@/strings";

/** Copies a card ID such as JJK-12 and says so (RIZ-108). */
export async function copyCardId(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    toast.success(strings.card.idCopied, { description: id });
  } catch {
    toast.error(strings.card.copyFailed);
  }
}
