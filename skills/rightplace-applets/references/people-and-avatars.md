# People and their pictures

**The rule.** Wherever an Applet shows a person, it shows their RightPlace profile picture. The person at this
computer looks the same in your Applet as in the rest of RightPlace. Somebody they invited is shown with *that* person's picture,
never with the picture of whoever is looking, and never with a generic icon. Think of both from the first avatar you draw: a board,
a chat or a document can be shared later, and the records you write today will be read by other people then.

An avatar is a comment's author, a message's sender, an assignee, a "last edited by", a member list, a mention, and the empty
composer where the person is about to write.

## Store who, not how they look

Keep the account id beside the name in every record that names a person. Without it a shared copy cannot tell whose picture belongs
there.

- In a backend method take the person from RightPlace, never from a parameter: `rp_applet_guest::caller()` gives `kind`, `name`,
  `account_id`.
- Store `{ kind: "user", accountId, name }`. The name is what they were called then; it is the fallback, not the identity.
- Never store a picture, and never the word "You": on another computer it means somebody else. Write "You" on the screen when the
  account id is the one at this computer.

## Show it

```tsx
import { PersonAvatar } from "../lib/people";   // from `@rightplace/ui`, see "On an older RightPlace"

<PersonAvatar ctx={ctx} person={message.sender} size={28} />   {/* { accountId, name } as stored */}
<PersonAvatar ctx={ctx} person="me" size={28} />               {/* beside the empty field */}
```

**Always this component, never a drawing of your own.** It is the same one RightPlace draws people with, so it looks the same
everywhere: a square with round corners, the picture, or the first letters of the name. It is given to the Applet when it runs: when
RightPlace changes it, your Applet changes too, without a new build.

- `size` is a number of pixels. The corners and the letters follow it. Do not set width, height or corners in your own CSS, and do not
  make it a circle.
- **It hears of changes by itself.** Somebody sets a new picture in the settings, comes, leaves or changes their name: every avatar on
  the page follows. Do not read a picture once and keep it; that is how an old picture stays on the screen.
- `person.accountId` decides whose picture it is. The name is the fallback, for somebody who left or has no picture. A record without
  an account id shows letters: whose it was is not known.
- However many you draw, the page asks once.
- The name stands beside it, so it says nothing to a screen reader. Where it stands alone, give it `label={name}`.
- It needs the scope `media:read`.

For the names and roles, and for a list to choose from, the hook beside it, kept current in the same way:

```ts
import { usePeople } from "../lib/people";
const { people, me, known } = usePeople(ctx);
// people: everybody who can use this Resource: [{ accountId, name, picture, role, me }]
```

**On an older RightPlace.** The Core UI up to 0.85 does not have these names. `minHostVersion` is the version of the desktop app and says
nothing about the Core UI, and a page that imports a name that is not there does not load at all. So take both from the whole module,
once, in one file of your Applet, and import them from there:

```tsx
// page/lib/people.tsx
import * as RightPlaceUI from "@rightplace/ui";

type UI = Partial<Pick<typeof RightPlaceUI, "PersonAvatar" | "usePeople">>;
const ui = RightPlaceUI as UI;

/** Letters, for a RightPlace that has no avatars to give. */
const Letters: typeof RightPlaceUI.PersonAvatar = ({ person, size = 24, className }) => (
  <span aria-hidden className={className} style={{
    display: "inline-flex", flex: "none", alignItems: "center", justifyContent: "center", width: size, height: size,
    borderRadius: Math.min(10, Math.round(size * 0.22)), fontSize: Math.round(size * 0.38), fontWeight: 700, lineHeight: 1,
    background: "color-mix(in srgb, var(--foreground) 10%, transparent)",
  }}>{(person === "me" ? "" : person.name ?? "").trim().charAt(0).toUpperCase() || "?"}</span>
);

export const PersonAvatar = ui.PersonAvatar ?? Letters;
export const usePeople: typeof RightPlaceUI.usePeople = ui.usePeople ?? (() => ({ people: [], me: null, known: false }));
```

With an empty list fall back to the people your own records name.

Do not fill a gap yourself: no Gravatar lookup by a guessed address, no picture copied into your data, no picture of the person who is
looking.

**A name is a button.** Where a person's name stands by itself (an author, a sender), a click on it opens RightPlace's window about them:
`ctx.sdk.participants?.open({ accountId })`. How: [Agents](agents-and-avatars.md#a-name-opens-the-window-of-whoever-it-is).

**Agents** are not people. An agent shows the name and picture its person gave it, else its conversation's title and its program's
icon, also when it acts for a person: [Agents: their names and pictures](agents-and-avatars.md).

## Check

- Signed in with a picture, without one, and not signed in.
- A record of another account id (write one in a test): their letter, not your picture.
- An old record without an account id.
- The Applet open in one tab, a new picture set in Settings: it changes without a reload.
