# Handing a context to an agent: Copy context

A person often wants to hand an agent (Claude Code, Codex or another) the thing they are looking at: a
task, a record, a document. An rpid does that in one short id. The person copies a line, pastes it
into the agent's conversation, and the agent runs `rprp context rpid:<id>`: it reads what the rpid
names and connects to RightPlace, where the person sees its work under Connections and can message it.

Offer **Copy context** wherever a person may want to hand an item to an agent: an item's context menu
(at the top, next to the other "get context" entries), a detail header, a selection toolbar. The
Context widget already offers it for the whole tab, so an Applet offers it for its own items.

## Make the rpid

```ts
const { rpid } = await ctx.sdk.contextIds.create({
  kind: "invoice.item",                    // your item's kind: lower-case letters, digits, . _ -
  title: invoice.title,                    // what the person and the agent see first
  refs: [{ type: "invoice", id: invoice.id, resourceId: ctx.resourceId, label: invoice.title }],
  text: "",                                // optional instructions; leave empty for "this item"
  ttlSeconds: 2_592_000,                   // 30 days, as Core's own Copy context
  reuse: true,                             // copying the same item twice gives the same rpid
});
await ctx.sdk.clipboard.write(`“${invoice.title}” (${rpid}, read it with \`rprp context ${rpid}\`)`);
```

- Declare the scope `context_ids:create` in `applet.json`.
- Use the label **Copy context**, the icon below and the line shape above, word for word. Core and the Task Applet copy
  the same shape, so every place reads alike and agents recognise it.
- Put ids in `refs`, not only names: the agent reads the item by its id with your tools, and a
  renamed item keeps its rpid.
- Put the Resource in `refs` (`resourceId`). RightPlace shows the agent among the participants of the
  Resources its rpids name.
- `text` is signed with your Applet's name ("Issued by @acme/invoice"). Write nothing there you would
  not sign, and no secret.
- If `create` fails, copy the same facts without an rpid (`“<title>” (invoice <id>)`), so the button
  still gives the person something. That line is only a fallback: say so with a warning that tells
  why ("Copied without an rpid"), never with the message for a copy that worked. `create` always
  fails with `context_id_shared_applet` in a Resource that another account shares with the person:
  only RightPlace's own "Copy context" on the tab points at such a Resource.

## The icon

"Copy context" has its own icon everywhere in RightPlace: brackets around a green target dot. Use it
on every Copy context item and button, and on nothing else. Never lucide's `Copy` or `Target`.

Keep it in your page's source, for example `page/CopyContextIcon.tsx`:

```tsx
import { forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

/** The "Copy context" icon: brackets around a target dot. */
export const CopyContextIcon: LucideIcon = forwardRef<SVGSVGElement, LucideProps>(
  function CopyContextIcon({ size = 24, color = "currentColor", strokeWidth = 2, absoluteStrokeWidth: _abs, ...rest }, ref) {
    return (
      <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
        fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
        aria-hidden="true" {...rest}>
        <path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" />
        <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
        <circle cx="12" cy="12" r="4" fill="#16a34a" stroke="none" />
      </svg>
    );
  },
);
CopyContextIcon.displayName = "CopyContext";
```

- It takes the same props as a lucide icon: `{ label: "Copy context", icon: CopyContextIcon, onAction }`
  in a `ContextMenu`, `<CopyContextIcon size={13} />` in a button.
- A menu of the left sidebar (`presentMenu`) sends an icon by name: `icon: "CopyContext"`.
  `useSidebarHost` reads that name from `displayName`, so keep that line. An older RightPlace that does
  not know the name shows the item without an icon.
- Do not import it from `@rightplace/ui`: an older RightPlace does not export it, and your page would
  not load there.

## What the agent does with it

You write nothing for this; it is here so you know what the person sees.

1. The agent runs `rprp context rpid:<id>`. The first time a conversation asks, RightPlace
   shows a request and the person approves or denies it once. The approval is kept for that
   conversation, also across restarts.
2. Once approved, `rprp` prints the context and the steps: `rprp agent task start`, `rprp agent update`,
   `rprp agent task done`, and `rprp agent wait` for the person's messages.
3. Connections lists the agent, and the Participants window of the Resource the rpid names shows it: its status ("Waiting for
   you", "Working", "Busy"), its activity, and a box for messages.

An rpid works only inside the account that made it: people the Resource is
shared with cannot read it. Never use an rpid to share an item with another person.

SDK surface: `sdk.contextIds` in the Applet SDK API.
