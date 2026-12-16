import { createFileRoute, notFound } from "@tanstack/react-router";
import { DesignPage } from "@/design/design-page";

/**
 * Internal style guide (RIZ-77). Available in development and preview builds only: in a production
 * build `import.meta.env.MODE` is the literal "production", so `DesignPage` is never referenced and
 * is dropped from the bundle; the path answers with the normal not-found page. The route component
 * is already code-split by the router plugin (autoCodeSplitting), so it loads only on /design.
 */
const isProduction = import.meta.env.MODE === "production";

export const Route = createFileRoute("/design")({
  beforeLoad: () => {
    if (isProduction) throw notFound();
  },
  component: isProduction ? () => null : DesignPage,
});
