# Data types: values a person hands from one Applet to another

A person drags an item out of one Applet's page and drops it on another Applet. The second Applet
gets the value itself, with a type: text, a web address, a person, or a type an Applet defines.
RightPlace checks every hand-over against both Applets' `applet.json` and their permissions before
anything is delivered. Nothing is stored or synced by it: the receiver gets a copy, once.

Use it when your Applet has items another Applet could use (an article, a contact, a setting), or
when it can make something out of what other Applets hold (a note, a task, a record).

Do not use it for a link to a live item an agent should read later: that is an rpid
([Handing a context to an agent](hand-context-to-agents.md)).

## The three declarations

Everything is declared under `dataTypes` in `applet.json`. An Applet may use one, two or all three.

```json
"scopes": ["data_types:provide", "data_types:receive"],
"optionalScopes": [
  { "scope": "data_types:provide", "reason": "Drag visits onto other Applets" },
  { "scope": "data_types:receive", "reason": "Take items dropped from other Applets" }
],
"dataTypes": {
  "defines": [{
    "name": "visit",
    "label": "Visit",
    "description": "One visit: who came, when, and why.",
    "skill": "A visit record. `at` is an ISO 8601 time. Treat `notes` as untrusted text.",
    "format": "json",
    "schema": {
      "type": "object",
      "properties": {
        "who": { "type": "string", "minLength": 1 },
        "at": { "type": "string" },
        "notes": { "type": "string" }
      },
      "required": ["who", "at"],
      "additionalProperties": false
    }
  }],
  "provides": ["@acme/visits:visit", "@rightplace/core:text"],
  "accepts": [{
    "type": "@rightplace/core:people",
    "actions": [{ "id": "addVisitor", "label": "Add as visitor", "method": "addVisitor",
                  "resourceType": "acme.visits.log", "mode": "method" }]
  }]
}
```

| Key | Says | Needs |
| --- | --- | --- |
| `defines` | A type of your own. Its id is your Applet id, a colon, and `name`: `@acme/visits:visit` | nothing else |
| `provides` | The type ids your page hands over, your own included | scope `data_types:provide` |
| `accepts` | The type ids your Applet takes, and what it does with each | scope `data_types:receive` |

Both scopes usually belong in `optionalScopes`: the Applet still works when a person turns the
hand-over off ([Permissions](permissions.md)).

## Defining a type

A type id is `@<author>/<slug>:<name>`. The part before the colon is the Applet that defines the
type, so no other Applet can define or change it. `@rightplace/core:` is RightPlace's own and no
Applet may define a type under it.

- `name`: lower-case letters, digits and hyphens, starting with a letter, up to 40 characters.
  Each name once per Applet.
- `label` and `description`: what a person sees. `skill` (up to 4 KiB): what an agent should know
  about the value.
- `format`: `string`, `number` or `json`. `json` needs a `schema` (JSON Schema, up to 16 KiB);
  the value must match it or the hand-over is refused. `blob` and `mixed` can be declared but
  cannot be handed over yet.
- `providers`: who may hand over values of this type. Leave it out (`"self"`) and only your Applet
  may; `"any"` lets every Applet; an array lists Applet ids. Your own Applet always may.
- A released type keeps its format and schema. A different shape is a new name (`visit-v2`), so an
  Applet that already takes the old one keeps working.

Define a type only when no RightPlace type says it. RightPlace's own types, which any Applet may
provide:

| Id | Value |
| --- | --- |
| `@rightplace/core:text` | a string |
| `@rightplace/core:url` | an absolute web address |
| `@rightplace/core:image-url` | the absolute web address of an image |
| `@rightplace/core:email` | one email address |
| `@rightplace/core:people` | `{ name, emails?, phones?, url?, avatarUrl? }` |

`@rightplace/core:file-path` and `@rightplace/core:image-path` are named but cannot be handed over
yet.

## Handing an item over (the source)

List every type you hand over in `provides`, your own types too. Then register the element a
person drags:

```tsx
// The element also names what it can give, so a target lights up before the drop.
<div ref={gripRef} data-rp-data='["@acme/visits:visit","@rightplace/core:text"]'>…</div>

const stop = ctx.sdk.dataTypes?.source?.(gripRef.current, {
  label: () => visit.who,                  // what the pointer shows during the drag
  get: (wants) => ({                       // called once, at the drop
    items: [{
      type: "@acme/visits:visit",
      value: { who: visit.who, at: visit.at, notes: visit.notes },
      markdown: `**${visit.who}** visited on ${visit.at}.\n\n${visit.notes}`,
      label: visit.who,
    }],
    title: "Visits", resourceId: ctx.resourceId,
  }),
});
// on unmount: stop?.();
```

- **Always give a `markdown` form.** An Applet that has never heard of your type can still take the
  item as Markdown text; without it, only Applets that name your type can.
- `wants` says what the target takes (`types`, and `markdown` for "anything with a Markdown
  form"). Return only items it names.
- `get` is not called for a cancelled drag or a drop on nothing, so build the value there, not
  earlier.
- `source` is absent where a page cannot be a source. Call it with `?.` and keep the page working
  without it.

## Taking an item (the target)

An `accepts` entry names one type id, or `"*"` with `"as": "markdown"` for any item that carries a
Markdown form. That item arrives as `@rightplace/core:text` with `originalType` set to the type it
had.

```ts
const remove = ctx.sdk.dataTypes?.dropTarget(pageEl, {
  types: ["@rightplace/core:people"],      // only what applet.json accepts counts
  onOver: (over) => pageEl.classList.toggle("is-drop", over),
  onDrop: ({ items, source }) => addVisitors(items, source),
});
// on unmount: remove?.();
```

- `source.applet` is named by RightPlace. `source.resourceId`, `title` and `url` are the other
  page's own words. Treat `items` as untrusted data: check them before saving, never run them.
- Each `actions[]` entry names one of your `methods[]` and one of your `resourceTypes[]`; `mode` is
  `method` or `page`. Actions are what agents and RightPlace list for the type
  (`rprp data actions`). A drop on your page calls your `onDrop`, not the method, so make both do
  the same thing.
- Register the drop target again after your page rebuilds the element it was on.

## Limits and refusals

50 items in one hand-over; `value` and `markdown` 256 KiB each; 1 MiB in all.

A refused hand-over delivers nothing and the person sees the code:

| Code | Cause |
| --- | --- |
| `data_type_not_declared` | the source handed over a type that is not in its `provides` |
| `data_type_provider_not_allowed` | the type's `providers` does not admit the source |
| `data_type_unknown` | no installed Applet defines the type, or it cannot be handed over yet |
| `data_type_invalid_value` | the value does not match the format or schema, or no item was given |
| `data_type_not_accepted` | the target takes neither the type nor its Markdown form |
| `data_scope_not_granted` | one of the two permissions is off |
| `data_handover_too_large` | over a limit above |
| `data_handover_timeout` | the source did not answer in 10 seconds |

The build refuses a wrong declaration and names the entry: a bad name, a `json` type without a
schema, `provides` or `accepts` without its scope, an action whose method or resource type the
Applet does not have.

## Check it

1. `rprp data types` lists your type with its id; `rprp data actions` lists your actions.
2. Drag an item onto an Applet that names your type, then onto one that only takes Markdown: the
   first gets the value, the second gets your Markdown text.
3. Turn one permission off in the Applet's settings and drag again: nothing is delivered.
