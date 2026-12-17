# Diagnostics and fixes (DRAFT)

Contract: contracts.md C1 and C2. Each diagnostic has `part`, `severity`, `code`, `file`, `line`, `column`, `message`, `hint`. At most 50 per build; the last says "N more". `asc` codes (`AS200`, `TS2304`, ...) are passed through unchanged: read the message and fix the line.

## Page

| Code | Meaning | Fix |
| --- | --- | --- |
| `page_syntax` | The page does not parse | Fix the syntax at `file:line` |
| `page_unknown_import` | A bare import that is neither a host external nor installed | `rprp app add <name>` or remove the import |
| `page_missing_entry` | No `page/index.tsx` or no `mount` export | Restore the file and `export function mount(container, ctx)` |
| `page_macro_forbidden` | The source uses a Bun macro; build-time code is refused | Remove the macro import and compute the value at run time |
| `page_host_package_unavailable` | A host package that an in-app page cannot load | Use only `react`, `react-dom` and `@rightplace/ui` from the host |

## Backend

| Code | Meaning | Fix |
| --- | --- | --- |
| `backend_missing_method` | `applet.json` declares a method with no `backend/methods/<verb>.ts` | Add the file or remove the method |
| `backend_undeclared_method` | A method file with no declaration in `applet.json` | Declare it (with schemas) or delete the file |
| `backend_forbidden_import` | An import outside `@rightplace/as-guest` and your files | Remove it |
| `backend_npm_not_allowed` | An npm package in `backend/` | Remove it; npm is for the page only |
| `schema_dynamic` (warning) | A schema shape outside the supported subset became `JSON.Value` | Simplify the schema, or accept the dynamic type |
| `kernel_not_declared` | Code uses a kernel the manifest does not declare | Add it to `portable.kernels` |
| `plugin_not_declared` | Code calls a plugin the manifest does not declare | Add `portable.plugins: [{ id, version }]` (exact version) |
| `plugin_scope_missing` | The plugin needs a scope the app does not declare | Declare the scope in `applet.json` |

## Manifest

| Code | Meaning | Fix |
| --- | --- | --- |
| `manifest_invalid` | The packager rejected `applet.json`; the message is the packager's | Fix the field it names |
| `local_target_not_declared` | A local target is used but not whitelisted in the manifest | Declare the target explicitly |

## Dependencies

| Code | Meaning | Fix |
| --- | --- | --- |
| `dep_source_not_allowed` | A git, tarball or path dependency | Use a registry package |
| `deps_out_of_date` | `page/package.json` and `bun.lock` disagree | `rprp app add` or `remove` to refresh the lockfile |
| `deps_too_large` | Installed size over the limit | Drop a large package |
| `deps_timeout` | Install took too long | Retry; drop a heavy package |

## Process and module checks

| Code | Meaning | Fix |
| --- | --- | --- |
| `builder_unavailable` | The Builder could not start | Run `rprp app status`; report it to the user |
| `superseded` | A newer build replaced this queued one | Not an error; build again |
| `build_timeout` | A build ran too long | Look for an infinite loop or huge input |
| `module_import_forbidden` | The backend module imports something outside the `rp` interface | Remove `Date.now`, `Math.random`, `console.*`, `trace`; use the `as-guest` replacements |
| `module_verbs_mismatch` | The exported `rp_method_*` set differs from the declared verbs | Make the method files match `applet.json` |
| `module_too_large` | Module over 8 MiB | Remove dependencies or data from the backend |
