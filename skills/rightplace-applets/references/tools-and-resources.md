# Opening an Applet: for a Resource, as a tool, or for neither

An Applet's page can be opened in three ways. `applet.json` says which ones the Applet offers;
`ctx.openedAs` tells the page which one happened.

| Opened | Declared in `applet.json` | The user gets there by | `ctx.openedAs` | `ctx.resourceId` |
| --- | --- | --- | --- | --- |
| For a Resource | `resourceTypes` (with `addForm` for the Add view) | adding the Applet to a project, then opening that Resource | `"resource"` | the Resource's id |
| As a tool of a project | `availableAsUtil` | the tool list under the Home search field, or search | `"tool"` | an id of the tab's own: `tool:<appletId>:<session>` |
| For neither | `globalRoutes` | a dashboard or a global route | `"global"` | none |

The keys are independent. An Applet may declare `resourceTypes` and `availableAsUtil` together;
its page then has to work both ways.

## Declaring a tool

```json
"availableAsUtil": {
  "pathSegment": "notes",
  "label": "Notes",
  "noSession": false
}
```

- `pathSegment` (required): the URL segment of the tool's tab. It must be one RightPlace itself
  does not use (`terminal`, `files`, `editor`, `agentgo`): RightPlace's own tab wins and the
  Applet's page never opens.
- `label` (optional): the name in the tool list. Default: the Applet's name.
- `noSession` (optional, default `false`): `false` opens a new tab at every click, each with
  its own id; `true` keeps one tab per project.

The icon and color in the tool list are the Applet's `icon` and `color`.

## What a tool tab has and does not have

- `ctx.projectId` is the project the tool was opened in.
- `ctx.resourceId` is the tab's own id. It is stable for that tab, so it is a good key for what
  the tab should remember. **No Resource exists under it**: `ctx.sdk.resource.getConfig`, the
  Resource's folder (`ctx.resourceFolderPath`) and anything else that reads a Resource has
  nothing to answer. Do not call them in a tool tab.
- The page starts with nothing chosen. Show an empty or first-use state the user can act on
  (a field to type in, a picker), not an error about a missing Resource.

## Save as resource

An Applet with both `resourceTypes` and `availableAsUtil` lets a person keep what they have open in a tool: "Save as
resource" in the tab's menu opens the Add window for the Applet's first type, and the tab becomes that Resource. RightPlace
does this; the page only says what is open, as the seed its own Resource page already reads with `takeSeed()`:

```ts
if (openedAs === "tool") {
  // Again on each change; null when there is nothing to keep. JSON up to 64 KiB. An older RightPlace rejects.
  void ctx.sdk.workspaces?.keepSession?.({ urls: tabs.map((tab) => tab.url), active }).catch(() => {});
}
```

- Where something needs a Resource (notes, sharing, sync), say so in one sentence and offer a button **Save as resource**
  that calls `ctx.sdk.workspaces.saveAsResource?.()` in its click. Show the button only once a `keepSession` was accepted.
- Hand over what the person sees (open pages, the folder, the filter), never a password or a token.

## In the page

```ts
import { appletOpenedAs } from "@rightplace/applet-sdk/v2";

// `ctx.openedAs` is absent on a RightPlace older than the field; the id tells the same.
const openedAs = ctx.openedAs ?? appletOpenedAs(ctx.resourceId);
if (openedAs === "tool") {
  // no Resource: start empty
} else if (openedAs === "resource") {
  const config = await ctx.sdk.resource.getConfig(ctx.resourceId!);
}
```

Do not test the id's prefix yourself; `appletOpenedAs` is the one place that knows it.
