# Applet Settings sections

When an Applet needs its own entry in the Applet Settings sidebar, put its ID and label in `applet.json`. Core renders the shared modal and sidebar. The Applet renders the selected section and owns its settings data.

## Rule

An applet settings section MUST be registered by the applet in `applet.json` `tabs[]` as `{ "id": "<id>", "label": "<Label>", "mountApplet": true }`. Store its values with `ctx.sdk.appletState` (per applet / per resource) or, when shared across applets, `ctx.sdk.appcache`; never `localStorage` (rule 14). To choose between them, see [Applet State](applet-state.md). NEVER hardcode a specific applet's settings section, page or control in Core UI (`apps/rightplace-core/src/components/layout/ResourceSettingsModal.tsx`, `apps/rightplace-core/src/lib/builtinRegistrations.ts`).

Reference implementation: the People "Sync" section. Its `applet.json` `tabs[]` entry and `src/mount.tsx` branching on `ctx.tabPath` live in the sibling repository `../RightPlace-core-applet` (commit f51d133); the host sidebar renderer is commit a2446eaa6 in this repository.

## Declare the menu entry

Keep the existing standard tabs if the Applet already has a `tabs` array. This example adds one section:

```json
{
  "tabs": [
    { "id": "content", "label": "Browse" },
    { "id": "agent" },
    { "id": "settings" },
    { "id": "portal", "label": "Portal", "mountApplet": true }
  ]
}
```

Choose a unique, stable kebab-case ID per section. The visible label can change independently. The host reserves `browse`, `content`, `settings`, `agent`, `debug`, and `devtools`. Custom entries appear in declaration order after the common Settings item.

A `settings` entry with `mountApplet: true` requests an inline view inside the common Settings body. Use it when you need that placement or an inline fallback on an older host. When the modal recognizes custom sections for the Applet, it hides the inline view to avoid duplicates. A separately opened module with a different Applet ID currently supports the inline view. The sidebar reads declarations from the Applet that owns the Resource.

## Render the selected section

Branch on `tabPath` in the existing mount. The host supplies the same `ctx.resourceId` and `ctx.projectId` as the current Resource. For a `defineApplet` renderer, add the custom branch alongside the Applet's normal Browse rendering:

```ts
render: ({ ctx, tabPath }) => {
  if (tabPath === "portal") return createElement(PortalSettings, { ctx });
  if (tabPath === "settings" || tabPath === "agent" || tabPath === "automate") {
    return null;
  }
  return createElement(App, { ctx });
},
```

For a handwritten `mount(container, ctx)`, read `ctx.tabPath`. If the manifest opts into inline Settings, render the fallback for `"settings"` too. Use the Applet SDK and existing data owner for reads and writes. Keep menu labels in the manifest and settings components inside the Applet. For state that should survive closing the modal, choose a stable scope with [Applet State](applet-state.md).

## Verify the installed flow

With the intended Core UI and Applet package, open Applet Settings from the Resource. Select each custom item and confirm that the right panel renders the correct section for that Resource. Return to Settings and confirm that the common controls are present. Where the Applet has an inline fallback, check its availability on an older supported host and verify that it appears only once on the new host. If the intended Core package predates this support, the manifest declaration alone cannot populate its sidebar.

In the RightPlace source, see `apps/rightplace-applet-sdk/schemas/applet.schema.json`, `apps/rightplace-core/src/components/layout/ResourceSettingsModal.tsx`, and `apps/rightplace-bundles/rightplace-core-applets/applets/docs/` for the schema, host contract, and an Applet example.
