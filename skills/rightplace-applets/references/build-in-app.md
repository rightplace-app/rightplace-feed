# Build an in-app Applet

You are working inside an app folder created and opened by the user in RightPlace. Edit the authored files and save them while its Workshop is open; the Workshop builds changes and updates the open Applet. Creating the app, approving its folder and keeping the app are user actions in the RightPlace window.

## Folder layout

```text
<folder>/
  applet.json                 manifest: methods, schemas and scopes
  page/index.tsx              exports mount(container, ctx); page/** is the React page
  page/package.json, bun.lock  page npm packages when added
  backend/lib.rs              shared Rust code, if using the Rust backend template
  backend/methods/<verb>.rs   Rust method files, if present
  AGENTS.md                   folder-specific author instructions
  .gitignore                  generated output exclusions
  .rightplace/sdk/            generated type declarations when available
```

The From scratch starter is page-only. Backend files are not required until the app needs them. Read `.rightplace/sdk/` for available `ctx` types before guessing an API. Commit at working checkpoints; RightPlace does not commit for you after the first commit.

## The loop

1. Open the Applet in its Workshop and edit `page/index.tsx` or other authored files.
2. Save the changes. The open Workshop builds them and updates the Applet; inspect its diagnostics if a build fails.
3. Fix the reported cause and save again. A failed build preserves the last working generation. After Stop, reopen the Applet to build and show saved changes.

Diagnostics identify the code, file, line, message and hint when available. Bun strips page types, so a page typo may appear as a bundle or runtime error. On macOS arm64 and Linux x86_64, RightPlace manages the Rust toolchain for the shipped backend template; manual installation, PATH configuration and compiler selection are not required.

The `rprp app build`, `rprp app status`, `rprp app list`, `rprp app add <pkg>[@version]` and `rprp app remove <pkg>` operator commands remain available where supported. A manual build is not the normal save-driven Workshop loop.

## Page rules

See [page-rules](build-in-app/page-rules.md) for the full list. Short form:

- Entry: `page/index.tsx` exports `mount(container, ctx)`.
- Imports: host packages (`react`, `react-dom`, `@rightplace/ui`, and the other host externals) always come from the host. Any other bare import must be an installed npm package (`rprp app add`); otherwise `page_unknown_import`. Packages with install scripts are not supported.
- Styling: `@rightplace/ui`, theme variables and your own imported CSS. Utility classes are not guaranteed.
- Use `ctx.sdk.*` directly from the page. Heavy table, numeric and text work: `ctx.sdk.compute` (`await ctx.sdk.compute.open("rp.table")`, then synchronous calls).
- Tag every list row, card or record with `data-rp-id`, `data-rp-type`, `data-rp-label` (rule 32).
- Right-click: RightPlace shows its text menu on selected text by itself. A page with its own menu calls `preventDefault()` and puts `ctx.textMenu?.items(e.nativeEvent) ?? []` first ([page rules](build-in-app/page-rules.md#right-click-menus)). `frontend.textMenu: false` in `applet.json` turns the automatic menu off.
- UI rules: components from `@rightplace/ui`; no native `<select>`; no hardcoded text sizes; no transitions on hover; no monospace; opacity at least 0.7 on text; every input has `autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}`.

## Widgets

A folder made with Create Global Widget (Settings → Global widgets) is a widget:
`applet.json` has `"kind": "widget"` and one `widgetPanels` entry with `"global": true`.

- It shows in the right panel on every tab; Settings → Global widgets turns it on or off.
- In the panel `ctx.tabPath` is `panel/<panel id>`. The panel is 180 to 450 pixels wide.
- An Applet with a page of its own can have a widget as well, without `kind`: one `widgetPanels` entry. That, picking a Resource,
  following changes, menus and windows: [Global widget](global-widget.md).
- Keep `kind` and the global panel. To know what the user has open, declare `focus:read` and read
  `ctx.sdk.focus` (ids only).

## Open in browser

The same page also opens in a web browser. Nothing to declare. Calls that need the computer's desktop, run programs, change
accounts or sharing, or outlive the page are refused there; let the rest of the page work without them. Read
[Open in browser](open-in-browser.md) before using files, dialogs, accounts or schedules, and look at the
Applet in both places before you finish.

## Backend methods

Use a backend when a caller needs an Applet method, such as an agent tool, schedule, automation or another Applet. A page can also call a declared method using `ctx.methods`. For page-only work, use the SDK directly where it provides the needed operation.

The Builder kit ships a Rust starter under `templates/backend`. In an app using that template, put shared code in `backend/lib.rs` and each method in `backend/methods/<verb>.rs`, exporting `pub fn call`. Declare matching method names, scopes and schemas in `applet.json`; it is the source of those declarations. Use the canonical `@<author>/<slug>.<verb>` name in the manifest and expose it in `tools[]` only when it should be an agent tool. On the matching `methods[]` entry, use the optional `description` for a short, plain-language sentence of up to 256 characters. Applet Tools displays it in the list and details.

For example, the Rust value fixture declares `@fixture/rust-value.value` with an empty object parameter and integer return schema. For this resource-independent method, declare `scope: "global"` on the method; resource-scoped methods retain their resource checks. Its page calls `ctx.methods.value({})`; `backend/methods/value.rs` returns `crate::shared::VALUE`, defined in `backend/lib.rs`. Edit that value and save while the Workshop is open to rebuild the method along with the page. Follow the shipped template's `Ctx`, `Value` and `MethodError` signature rather than inventing a method interface.

Existing AssemblyScript backends remain supported. Follow their existing source layout and manifest declarations when maintaining them.

## AssemblyScript rules

See [assemblyscript-rules](build-in-app/assemblyscript-rules.md). It is not TypeScript. Short form: no `any`, no unions, no closures that capture variables, no `try`/`catch`, no untyped object literals, no npm imports (only `@rightplace/as-guest` and your own files). Failure is a value: return `Result.err(code, message)`. For complex logic call a Rust plugin through `ctx` rather than writing it in AssemblyScript; if no plugin fits, stop and report a plugin request (what the function takes and returns) instead of improvising.

## Diagnostics

Every `code` and its fix is in [diagnostics](build-in-app/diagnostics.md).

## Never

- Edit generated files in `.rightplace/sdk/` or `dist/`.
- Add `core.invoke`, call another Applet's internals, or reach a path outside the folder.
- Try to approve a folder, enter a password, create a signing key or "keep" the app.
- Commit generated output.
