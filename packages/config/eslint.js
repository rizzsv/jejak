import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Class name patterns that break the PRD rule "no value outside the design tokens".
 * Each pattern is matched against string literals and template strings in web source.
 */
const forbiddenClassPatterns = [
  {
    // p-[13px], text-[#123], w-[--x]. Arbitrary variants such as has-[>svg]: are allowed.
    pattern: String.raw`(^|\s)[!a-z0-9:-]*-\[[^\]\s]+\](?=\s|$)`,
    message: "Tailwind arbitrary values are not allowed. Use a design token.",
  },
  {
    // [mask-type:luminance]
    pattern: String.raw`(^|\s)\[[a-z-]+:[^\]\s]+\](?=\s|$)`,
    message: "Tailwind arbitrary properties are not allowed. Use a design token.",
  },
  {
    pattern: String.raw`(^|\s)[!a-z0-9:-]*text-(4xl|5xl|6xl|7xl|8xl|9xl)(?=\s|$)`,
    message: "Font size outside the type scale (text-xs to text-3xl = 12 to 30px).",
  },
  {
    pattern: String.raw`(^|\s)[!a-z0-9:-]*font-(bold|extrabold|black)(?=\s|$)`,
    message: "Font weight above 600 is not allowed (PRD typography).",
  },
  {
    // Tailwind's palette is reset, so bg-red-500 or text-white emit no CSS and fail silently.
    pattern: String.raw`(^|\s)[!a-z0-9:-]*(bg|text|border|ring|outline|fill|stroke|divide|from|via|to|decoration|caret|placeholder|shadow)-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3})(\/[0-9]+)?(?=\s|$)`,
    message:
      "Tailwind palette colors are not available. Use a semantic token (bg-primary, text-muted-foreground, …).",
  },
  {
    // A raw color in a string (style props, chart configs): use var(--token) instead.
    pattern: String.raw`^\s*(#[0-9a-fA-F]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|color)\(.*\))\s*$`,
    message: "Hard-coded color. Use a semantic token, e.g. var(--primary).",
  },
  {
    // Anti AI slop rule 1: bg-gradient-to-r, bg-linear-*, bg-radial, bg-conic-*.
    pattern: String.raw`(^|\s)[!a-z0-9:-]*bg-(gradient|linear|radial|conic)(-[a-z0-9/.-]+)?(?=\s|$)`,
    message: "Gradients are not allowed (anti AI slop rule 1). Use a flat token color.",
  },
  {
    // Anti AI slop rule 2: glassmorphism and decorative blur. A bare "blur" is only matched with a
    // variant (hover:blur) so the word in UI copy is not flagged.
    pattern: String.raw`(^|\s)([!a-z0-9:-]*(backdrop-[a-z0-9-]+|blur-[a-z0-9]+)|[!a-z0-9-]*:blur)(?=\s|$)`,
    message: "Backdrop filters and blur are not allowed (anti AI slop rule 2).",
  },
  {
    // Anti AI slop rule 2: glow. Shadows exist only as shadow-sm/md on floating elements.
    pattern: String.raw`(^|\s)[!a-z0-9:-]*(drop-shadow|text-shadow|shadow-glow|shadow-(primary|accent|destructive|success|warning|info|ring|tag-[a-z]+|foreground))(-[a-z0-9.-]+)?(\/[0-9]+)?(?=\s|$)`,
    message: "Glow and colored shadows are not allowed (anti AI slop rule 2).",
  },
];

const forbiddenClassSelectors = forbiddenClassPatterns.flatMap(({ pattern, message }) => [
  { selector: `Literal[value=/${pattern}/]`, message },
  { selector: `TemplateElement[value.raw=/${pattern}/]`, message },
]);

/**
 * Shared flat config for the whole monorepo.
 * @param {{ tsconfigRootDir: string }} options
 */
export function createConfig({ tsconfigRootDir }) {
  return tseslint.config(
    {
      ignores: [
        "**/node_modules/**",
        "**/dist/**",
        "**/.turbo/**",
        "**/.wrangler/**",
        "**/coverage/**",
        "**/migrations/**",
        "apps/api/worker-configuration.d.ts",
        "apps/web/src/routeTree.gen.ts",
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    {
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir },
      },
      rules: {
        "no-console": "error",
        "@typescript-eslint/consistent-type-imports": "error",
        "@typescript-eslint/no-non-null-assertion": "error",
        "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      },
    },
    {
      files: ["**/*.{js,mjs,cjs}"],
      ...tseslint.configs.disableTypeChecked,
      languageOptions: {
        ...tseslint.configs.disableTypeChecked.languageOptions,
        globals: globals.node,
      },
    },
    {
      // Classic scripts served as-is from apps/web/public (e.g. the pre-paint theme script).
      files: ["apps/web/public/**/*.js"],
      languageOptions: {
        ...tseslint.configs.disableTypeChecked.languageOptions,
        sourceType: "script",
        globals: globals.browser,
      },
    },
    {
      files: ["apps/web/**/*.{ts,tsx}"],
      ...jsxA11y.flatConfigs.recommended,
      plugins: { ...jsxA11y.flatConfigs.recommended.plugins, "react-hooks": reactHooks },
      languageOptions: {
        ...jsxA11y.flatConfigs.recommended.languageOptions,
        globals: globals.browser,
      },
      rules: {
        ...jsxA11y.flatConfigs.recommended.rules,
        "react-hooks/rules-of-hooks": "error",
        "react-hooks/exhaustive-deps": "error",
        // TanStack Router control flow is `throw redirect()` / `throw notFound()`.
        "@typescript-eslint/only-throw-error": [
          "error",
          {
            allow: [
              {
                from: "package",
                package: "@tanstack/router-core",
                name: ["Redirect", "NotFoundError"],
              },
            ],
          },
        ],
        "no-restricted-syntax": ["error", ...forbiddenClassSelectors],
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: [
                  "@radix-ui/react-icons",
                  "react-icons",
                  "react-icons/*",
                  "@heroicons/*",
                  "@tabler/*",
                  "@phosphor-icons/*",
                  "phosphor-react",
                ],
                message: "Lucide (lucide-react) is the only icon set.",
              },
            ],
          },
        ],
      },
    },
    {
      // Data isolation (RIZ-88): routes go through the data layer, never the database directly.
      files: ["apps/api/src/routes/**/*.ts"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["@vaaleant/db", "@vaaleant/db/*", "drizzle-orm", "drizzle-orm/*"],
                message: "Routes must use functions from src/data, which always filter by user.",
              },
            ],
          },
        ],
      },
    },
    {
      // The logger and CLI scripts are the only places allowed to write to the console.
      files: [
        "apps/api/src/log.ts",
        "packages/db/scripts/**/*.ts",
        "apps/api/ops/r2-verify.ts",
        "apps/api/ops/preview-check.ts",
        "apps/api/ops/preview-smoke.ts",
      ],
      rules: { "no-console": "off" },
    },
  );
}
