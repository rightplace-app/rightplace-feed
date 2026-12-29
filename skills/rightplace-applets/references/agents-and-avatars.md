# Agents: their names and pictures

**The rule.** Wherever an Applet names an agent, it shows what the person calls it: the nickname and picture they gave it under
Connections. Without a nickname it shows the title of the conversation ("Fix the login page"), without a picture the mark of its
program. Never only the program's name: a person works with twenty conversations that are all "Claude Code", and then nobody can tell
who wrote what.

This is about a comment's author, a message's sender or receiver, an assignee, a log line, a reaction, a list to choose from.
People are another matter: [People and their pictures](people-and-avatars.md).

## Store which agent, from RightPlace

An agent is one conversation. What identifies it is its connection id.

```rust
let who = rp_applet_guest::caller();       // kind == "agent"
// who.name                                   the title of its conversation, as it is now
// who.agent: product, conversation, connection_id
```

Store `{ kind: "agent", name, agent: { product, conversation, connectionId } }` with the record.

- **Take the name from `caller()`, never from a parameter.** An agent that is asked who it is answers "Claude Code". So have no
  `author` parameter, or use it only where `caller()` is `None`, and do not tell agents in your skills to pass one.
- `connection_id` can be missing (an agent that is not connected). The stored name then stays what is shown.
- Tell two agents apart by the connection id, else by the conversation, never by the name: two can have one name, and it changes.
- **Never store a nickname or a picture**, and never write a nickname into a text or a field that others read. They belong to the
  person at this computer. On a shared Resource everybody else sees the agent's own name.
- Every method that answers with a record gives the connection id too. A list that leaves it out cannot show the right agent.

## Show it

```tsx
import { AgentAvatar, useAgents } from "../lib/agents";   // from `@rightplace/ui`, see "On an older RightPlace"

const agent = useAgents(ctx);
const { name, agent: { connectionId, product } } = comment.actor;

<AgentAvatar ctx={ctx} agent={{ connectionId, name }} mark={<ProgramMark product={product} />} size={28} />
<span>{agent(connectionId)?.name ?? name}</span>
```

- `useAgents(ctx)` gives a function: connection id in, `{ connectionId, name, ownName, picture, product }` out. `name` is what to
  show (the nickname, else its own name). It is `undefined` until the answer is there, for an agent this account does not know, and
  for somebody else's agent: then show the stored name.
- Call it while drawing, as often as you like. The page asks once for all of them and hears of changes by itself: a new nickname, picture
  or title shows without a reload.
- What you work out from it with `useMemo` or `useCallback` depends on the function: it is another one after every change.
- `AgentAvatar` is round, so that an agent never passes as a person, who is a square with round corners. `size` is in pixels; do not
  set width, height or corners in your own CSS. `mark` is your icon of the program, for an agent without a picture; without `mark`
  the first letters show.
- A search or a filter over agents looks at the name that is shown, and at the stored one.
- It needs the scope `media:read`.

Without React: `ctx.sdk.agentProfiles?.list(connectionIds)` and `.onChanged(listener)`. You ask for the agents your records name;
there is no list of the person's conversations.

**On an older RightPlace.** An older Core UI has none of this, and a page that imports a name that is not there does not load at all.
Take both from the whole module, once, in one file of your Applet:

```tsx
// page/lib/agents.tsx
import * as RightPlaceUI from "@rightplace/ui";

type UI = Partial<Pick<typeof RightPlaceUI, "AgentAvatar" | "useAgents">>;
const ui = RightPlaceUI as UI;

const unknown: RightPlaceUI.FindAgent = () => undefined;
export const useAgents: typeof RightPlaceUI.useAgents = ui.useAgents ?? (() => unknown);

/** The program's mark or a letter, for a RightPlace that has no pictures of agents. */
const Plain: typeof RightPlaceUI.AgentAvatar = ({ agent, mark, size = 24, className }) => (
  <span aria-hidden className={className} style={{ display: "inline-flex", flex: "none", alignItems: "center", justifyContent: "center",
    width: size, height: size, borderRadius: "50%" }}>{mark ?? (agent.name ?? "?").trim().charAt(0).toUpperCase()}</span>
);
export const AgentAvatar = ui.AgentAvatar ?? Plain;
```

## On which computer it runs

An agent works on one computer, and an answer or a file goes there. Beside its name an Applet says which, in one way everywhere:

| The agent runs on | Shown beside its name |
|---|---|
| This computer | Nothing |
| Another computer of the person who is looking | A cloud, and the computer's name: ☁ Studio Mac |
| A computer of somebody else | That person's picture, and "Helen's computer". No cloud, and never the computer's name |

- Decide it by ids, not by names: the record's `deviceId` against this computer's (`caller().device_id` of the call that reads), then
  the record's `accountId` against the person's. Answer "here" from the backend, so that a page never compares device ids itself.
- Store the computer's name with the record when it is written (`agentConnections.device` answers `{ name }`), next to `deviceId` and
  `accountId`. Without a name: a cloud and "Another computer".
- Not known (an old record without a device): show nothing. Do not guess.
- The words are never "on this machine", "on another machine (…)" or a computer's name in brackets.
- The person's picture is `PersonAvatar` at 16 px, the name the one they have now ([People and their pictures](people-and-avatars.md)).
- The same goes for where a person did something, when it is worth saying: "Answered ☁ Studio Mac".

```tsx
import { Cloud } from "lucide-react";

function OtherComputer({ here, accountId, deviceName }: { here?: boolean | null; accountId?: string; deviceName?: string }) {
  const { people, me } = usePeople(ctx);
  if (here !== false) return null;
  const other = accountId && me && accountId !== me.accountId ? people.find((p) => p.accountId === accountId) ?? { accountId, name: "Somebody" } : null;
  return other
    ? <span className="invoice-computer"><PersonAvatar ctx={ctx} person={other} size={16} /> {other.name}'s computer</span>
    : <span className="invoice-computer"><Cloud size={13} aria-label="On another computer" /> {deviceName || "Another computer"}</span>;
}
```

## A name opens the window of whoever it is

A name in a header, an author line or a log line is a button that opens RightPlace's window about that person or agent:

```tsx
const open = ctx.sdk.participants?.open;        // absent on an older RightPlace: then the name is plain text
{open && agent(connectionId)
  ? <button type="button" onClick={(event) => { event.stopPropagation(); void open({ connectionId }); }}>{name}</button>
  : <span>{name}</span>}
```

People the same way with `{ accountId }`. RightPlace decides which list it shows: the participants of your Applet, or everybody when they
take no part in it any more. Leave out an agent this account does not know: there is nothing to show. Where the whole row is a button
already, the name in it stays text.

## Check

- Two conversations of one program write something: two names, not "Claude Code" twice.
- Give one a nickname and a picture under Connections while your page is open: both change without a reload, in old records too.
- Take them away: the title of the conversation and the program's mark are back.
- A record without a connection id, and one with an id this account does not know: the stored name, no error.
