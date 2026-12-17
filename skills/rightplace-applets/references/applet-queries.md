# Automatically refreshed Applet queries

Use `useAppletQuery` for read-only lists, counts, and details rendered from
Applet data. The Applet declares the read and its input. Core supplies a
notification scoped to the mounted Applet and Resource. The SDK re-runs the
read after a successful backend Applet method with a `:write` or `:delete`
permission, including calls from MCP, automation, or the Applet UI.

```tsx
import { useCallback } from "react";
import { useAppletQuery, type AppletCtx } from "@rightplace/applet-sdk/v2";

function ItemList({ ctx, categoryId }: { ctx: AppletCtx; categoryId: string }) {
  const readItems = useCallback(
    () => ctx.methods["@acme/items.listItems"]({ categoryId }) as Promise<{ id: string; name: string }[]>,
    [ctx, categoryId],
  );
  const { data, error, isLoading } = useAppletQuery(ctx, readItems, { enabled: !!categoryId });
  if (!categoryId) return null;
  if (isLoading) return <p>Loading items…</p>;
  if (error && !data) return <p>Items could not be loaded.</p>;
  return <ul>{data?.map((item) => <li key={item.id}>{item.name}</li>)}</ul>;
}
```

- Keep the read callback stable and include every query parameter in its
  dependencies. Use `enabled` while a required selection or filter is restoring.
  If an action depends on the current selection, check the returned identity
  before acting. The last successful result remains visible during a new read.
- An edit handler calls its normal write method. Keep selection, pending edit
  text, scroll, and focus in their usual UI owners. Declare the detail read
  separately when a list filter can temporarily exclude the open detail.
- A view reads on activation. The SDK coalesces changes, discards obsolete
  reads, and retains the last successful data when a background read fails.
  Use `error` for read failure and `isLoading` for the initial read.
- Automatic refresh uses `ctx.sdk.dataChanges`. Older hosts without that
  capability still execute the initial and input-dependent reads. The signal
  covers successful qualifying Applet methods in one Core instance. Direct
  database writes, files changed outside those methods, and changes from
  another device need their owning data notification contracts.
- Authenticated browser views need a Core build and browser shell that both
  support query notifications. Browser notifications are scoped to the mounted
  Applet and Resource. A fresh or reconnected event socket causes the view to
  reread authoritative data in case a notification was missed.

Verify in the target desktop host with the Applet open and repeat in browser
mode if the Applet supports it. Make one change using the public MCP tool for
the same Resource and check that the visible data updates with current
selection and form edits intact. A second Resource should get only its own
updates. Use a disposable fixture and restore it after the test.
