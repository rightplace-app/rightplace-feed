# AssemblyScript rules for backend methods (DRAFT)

AssemblyScript looks like TypeScript and is not. The compiler (`asc` 0.28.20, pinned by the kit) refuses what it cannot compile; the kit adds its own checks. Compiler flags are fixed by the kit and are not in your folder. **PENDING:** exact option names, from P0.

## Shape of a method

```ts
// backend/methods/summarize.ts
import { Ctx, Result } from "@rightplace/as-guest";
import { Input, Output } from "../generated/summarize";   // generated from applet.json, do not edit

export function run(input: Input, ctx: Ctx): Result<Output> {
  const out = new Output();
  out.total = input.a + input.b;
  return Result.ok(out);
}
```

One file per method, one exported `run`. The manifest's `paramsSchema` and `returnsSchema` define `Input` and `Output`; change the schema, not the generated file.

## Forbidden

| Do not | Instead |
| --- | --- |
| `any`, `unknown`, union types (`string \| number`) | A concrete type; for dynamic data `JSON.Value` from `@rightplace/as-guest` |
| Closures that capture variables | Top-level functions; pass values as arguments |
| `try` / `catch` / `throw` | Return `Result.err(code, message)` and check `.ok` at each call |
| Untyped object literals (`{ a: 1 }`) | A `class` and `new`, or a generated type |
| npm imports, `node:*` | Only `@rightplace/as-guest` and your own files (`backend_npm_not_allowed`, `backend_forbidden_import`) |
| `Date.now()`, `Math.random()`, `console.*`, `trace` | `nowMs()`, `randomFill()` / `uuidV4()`, `ctx.log(text)` from `as-guest` (otherwise `module_import_forbidden`) |
| `core.invoke` (there is no wrapper) | General SDK ops through `ctx.op(...)` |

An `abort` (failed assertion, out-of-range access) is a trap, not an error value: avoid it with explicit bounds checks.

## Errors

`Result.err(code, message)` becomes `{ "err": { "code", "message" } }` for the caller. Choose short snake_case codes and a one-line message.

## Complex logic

Do not hand-write sorting engines, parsers, crypto or heavy numeric code in AssemblyScript. Call a Rust plugin (`portable.plugins` in `applet.json`, called through `rp.module_call`) or a kernel (`portable.kernels`) when one exists. If none fits, **stop and report a plugin request**: the function name, its input and output, and why the page or a method needs it. Do not work around it.

## Worked examples

**PENDING** (from the P0 measurement).
