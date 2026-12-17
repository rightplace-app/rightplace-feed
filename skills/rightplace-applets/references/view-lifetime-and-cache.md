# View lifetime and cache cooperation

Updated against RightPlace workspace source on 2026-11-14. This guide is
portable author guidance for the current source contract. It distinguishes
workspace implementation from an Admin-built Core and live-app acceptance.

## Availability and ownership

| Surface/behavior | Workspace source status | Author contract |
| --- | --- | --- |
| Applet State | `flush()` rejects failed writes; persisters expose revision/acknowledgement status. UI state exposes hydration and write status, avoids saving untouched defaults, and preserves edits across late hydration. | Require acknowledged state before view dormancy; failures keep the view mounted and retryable. |
| Applet Data Cache | Actual mount owns one lease; data hooks subscribe without acquiring per render. Optional `canEvict`, size estimate and async cleanup are supported. Session/bundle invalidation retires leased entries safely. | Keep resource data out of Applet State and shared engine; guard unsafe models from idle eviction. |
| View activity | Optional `ctx.viewActivity`; SDK exports `useAppletVisibility`. Trusted built-in mounts receive visibility, exit guards and host cleanup registration. | Treat absent capability as visible; report state changes and guard every active subview. |
| Dormant view | Core source gates Code, Docs and Spreadsheet with a 30-minute hidden TTL, per-type live-view cap and global metadata cap. Safe cleanup releases the mounted root; eligible model and prepared engine have independent lifetimes. | Never remove dirty, pending, unknown or unacknowledged state. Reopen creates a fresh root. |

Persistent scroll/selection/tabs belong in [Applet State](applet-state.md).
Working records belong in a resource model/cache. Editor/grid DOM belongs to
the view. Shared services belong to the engine. Dirty text, undo and pending
business writes need their document owner; neither Applet State nor a common
engine is a document recovery store.

## Optional view activity API

The SDK source exports this mount-scoped optional contract. The notification
and cleanup methods are optional for compatibility with older host SDKs:

```ts
interface AppletViewActivityV1 {
  version: 1;
  getSnapshot(): "visible" | "hidden";
  subscribe(listener: () => void): () => void;
  notifyExitStateChanged?(): void;
  registerExitGuard(guard: (request: {
    reason: "idle" | "budget";
    signal: AbortSignal;
  }) => Promise<{
    safe: boolean;
    reason?: "dirty" | "pending-write" | "state-write" | "unknown";
  }>): () => void;
  registerExitCleanup?(cleanup: (request: {
    reason: "idle" | "budget";
    signal: AbortSignal;
  }) => Promise<void>): () => void;
  registerCloseFlush?(flush: (request: {
    signal: AbortSignal;
  }) => Promise<void>): () => void;
}
```

Core source provides optional `ctx.viewActivity` only for supported trusted
mounts. `useAppletVisibility()` defaults to visible when absent; it does not
infer visibility from global focus or another Applet's tab. The host policy
targets the same three built-ins as engine warmup. Other Applets retain their
installed host behavior; this interface does not grant host admission.

On hidden, pause view-specific polling, animation, focus shortcuts and unnecessary
layout. Continue saves already in progress and model/resource updates. Do not
dispose the root, editor, model, common engine or state persister merely because
visibility is hidden. On visible, resume after the host has attached a positive
size viewport; avoid focus-only refetch or overwriting restored scroll with zero.

Register the principal safe-exit guard in a committed effect and unregister on
cleanup. Read current refs rather than a stale dirty-state closure. The guard
must cover every active subview and return unsafe while any of these hold:

- Dirty current or buffered documents, unsaved cells/styles, or unknown status.
- Live view-owned undo/redo that recreation cannot restore, even if the file is
  saved. Missing history-safety reporting is unknown; do not clear history to
  obtain a safe result.
- A pending business write, import, save or other operation that removal would
  interrupt. Do not auto-save/discard to satisfy the guard.
- Failed/unacknowledged Applet State writes or a new state revision during flush.

For clean idle exit, check cancellation, flush UI state, check its acknowledgement,
then recheck dirty/pending work and cancellation before returning safe. Core
requires all registered guards to agree, rejects missing/changed guards, and
times out after two seconds. A new claim makes an unfinished result stale.
These callbacks request permission to release a **view**, not to delete a resource
or discard edits. No guard is a global always-safe escape hatch.

For window close, supported built-ins also register an optional flush-only
callback in a committed effect. It flushes every state owner and checks its
acknowledgement and cancellation; it must not perform view-dormancy cleanup.
Core joins the current mounted owners to its Workspace close flow. For older
bundles it checks their existing exit guards without running their cleanup;
missing or unsafe guards cannot establish an acknowledged close. The S1
actual-Dev failure, retry and restart checks remain open.

Safe dormancy genuinely unmounts the view. Reopening creates a fresh root/editor
and restores state with the same useful engine; it does not restore destroyed
DOM or undo automatically. A claim arriving after cleanup has committed queues
a fresh mount after cleanup rather than resurrecting the old root. Failed cleanup
remains observable and must not trigger concurrent replacement into an unknown
owner. Automatic policy protects dirty/unknown views and may exceed soft limits.

## Acknowledged state persistence

`AppletStateApi` exposes `getPersistenceStatus()` and
`subscribePersistence(listener)`, with snapshots containing revision,
acknowledgedRevision, pending, writing and optional fixed errorCode. `flush()`
resolves only after storage acknowledges the requested revision. A failure
retains the latest pending snapshot and rejects; another flush can retry.
Missing storage is a failure, not a successful no-op.

An old API lacking acknowledgement cannot prove safe removal. Use ordinary
visible/retained behavior and report that capability as unavailable. Do not
permanently dispose the state API on hide or React StrictMode cleanup. Keep all
existing keys and small JSON values. View-state errors must have a retryable
surface; copied diagnostics never include values, paths, credentials or raw keys.

`useAppletUiState` uses a separate controller; flushing a defineAppletState
instance does not cover its writes. It keeps the `ui:` keys, does not save an
untouched default during cleanup, and does not let late hydration overwrite an
explicit user edit. Context/key replacement invalidates obsolete reads.
Explicit pending writes remain retryable on failure.

`flushAppletUiState(ctx)`, `getAppletUiPersistenceStatus(ctx)` and
`subscribeAppletUiPersistence(ctx, listener)` cover context-scoped hook/direct
helper controllers. Status fields are revision, hydrating, pending, writing and
optional fixed errorCode. Flush waits for captured pending targets; newer
changes remain visible for a final recheck. Hydration wait is bounded and keeps
pending edits retryable. Built-in exit guards flush both state paths and reject
hydrating, pending, writing or failed status; a missing capability or an
uncovered legacy writer is unknown, so automatic removal is unsafe.

## Cache declaration and cleanup

The current declaration supports `dataCache: { mode, load, onEvict, canEvict,
estimateSizeBytes }`. Always inspect the target SDK before using optional fields:

```ts
dataCache: {
  mode: "resource",
  load: async ({ appletCtx, resourceId, signal }) => {
    // Model construction is authored here. signal belongs to the cache,
    // independently of the originating view's cancellation signal.
    return loadResourceModel({ appletCtx, resourceId, signal });
  },
  canEvict: (model) => model.isSafeToEvict(),
  estimateSizeBytes: (model) => model.estimateRetainedBytes(),
  onEvict: async (model) => { await model.dispose(); },
}
```

The model helpers above are author-defined examples. canEvict must be a current,
side-effect-free decision; false, missing or throwing means automatic idle
removal is unsafe/unknown. Size must be finite/nonnegative or null for unknown;
do not invent zero for a class. An estimate is not a process-memory measurement.
onEvict cleans only this model and may be async. It must not dispose a model
that still has a mounted consumer or another cache lease.

The host supplies session/bundle-generation scope. Authors do not key a cache
by a display title or substitute a module-global map. A real bundle mount owns
one cache lease through all data-hook consumers; rerender and Suspense do not
acquire another reference. View unmount releases it after root cleanup. The host
disposes the value after retirement/final release, including late orphan loads.
Do not manually call release from each hook or dispose a shared model on hide.
A custom mount needs the SDK's matching declaration/lease provider helper;
AppletCtxProvider alone does not register a cache.

In the implemented lease contract, invalidating a ready entry marks it stale for the
next mount while existing leases keep the live model. Existing model/native
events update visible records. A sticky error Retry replaces the failed mount
binding. Do not rely on invalidation to hot-replace dirty data or auto-retry on
every render. Older Core/SDK combinations have different invalidation and pin
behavior; safe dormant policy requires the matching contract.

Current Core source retains up to 24 unleased entries, up to 8 unknown-size
entries and 128 MiB of estimated known data, with the existing 30-minute
resource TTL. These are configurable idle-retention limits, not a total-memory ceiling.
Pinned or unsafe values are protected; pressure with no safe candidate is
reported as blocked rather than silently losing edits.

## Debug the joined flow

1. Observe actual mount/root, model lease and engine identities separately.
   Repeated renders must not grow pins; real disposal must release them.
2. Use two resources with distinct nonzero state. Exercise hidden return and
   genuine safe dormancy; verify state restoration after a fresh root.
3. Add dirty edits/undo and pending saves in disposable fixtures. Idle/cap
   pressure must not remove their view or perform a business save/discard.
   Include saved-but-live undo/redo: a clean file alone is not a safe exit.
4. Fail a state write, then retry. The pending revision must remain visible;
   automatic exit stays blocked until the write is acknowledged.
   Close before hydration, edit before a late read, and repeat StrictMode cleanup:
   no untouched default write or overwritten newer edit is allowed. Include
   UI-hook writes, not only a defineAppletState instance.
5. Race a new claim with an exit check and with committed cleanup. No stale
   result may remove the current view or its replacement.
6. Check same-version bundle replacement, resource deletion, session change,
   late load and async cleanup failure. Current model updates must still work;
   old-session values must never become new-session results.
7. Record idle work, retained root count, unknown sizes and usable-paint cost.
   A unit check, estimate counter or retained-view return does not prove dormant
   flow, worker reuse, durable document recovery or measured speed improvement.
