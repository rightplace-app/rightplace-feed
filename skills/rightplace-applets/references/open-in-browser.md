# Open in browser

A person can open an Applet in an ordinary web browser on the same computer, from the Applet's menu in RightPlace
("Open in default browser", "Copy browser URL"). RightPlace Core keeps running: it serves the page and answers every call.
This reference says what is the same there, what differs, what is refused, and how to write an Applet that works in both.

Read it before you use files, programs, accounts, dialogs, drag and drop, schedules or network addresses in an Applet.

Availability: macOS. The person turns it on once in Settings, Browser, "Open in default browser", and approves each browser.

## The short version

1. **Declare nothing.** There is no manifest key, switch or second build for the browser. One fixed rule set in Core
   applies to every Applet.
2. **Write one page.** The same `ctx` and `ctx.sdk` are there. Core runs the same commands behind them.
3. **A refused call is normal.** It fails with an ordinary error. Keep the rest of the page and the rest of the method
   working when an optional call fails.
4. **Never reach around the SDK.** No `fetch` to the web, no `window.open`, no `localStorage`.
5. **Test both.** Open the Applet in RightPlace and in a browser before you release it.

## Which Applets open

Every Applet opens, except one that declares a scope starting with `local_folder:`, `terminal:` or `agents:` (in `scopes`
or in a method's `permission`). Those scopes are the computer itself: any folder, a terminal, or coding agents that run
programs. Such an Applet is listed in the
browser but not opened, and the page says to use RightPlace Core. Declaring one of these scopes only to call another
Applet's methods closes your Applet too.

If a new version declares a scope the person has not granted yet, opening it in the browser asks them in RightPlace.

A Resource must already exist. Adding an Applet to a project is done in RightPlace.

## What is the same

| Feature | In the browser |
| --- | --- |
| `ctx.sdk.workspaces.setSidebar` | drawn in the left sidebar beside Projects, with its menus and actions |
| `ctx.sdk.workspaces.setFooter` | drawn under the page |
| `ctx.methods[...]` | your own backend methods run in Core, for this page's Resource |
| `projectDb`, `resourceDb`, `storage`, `contentCache`, `tableViews` | the same data |
| `useAppletQuery` and your Applet's own events | the page updates when a method or RightPlace changes the data |
| `fileUrls.base`, `remoteMedia`, `avatars.gravatar` | files of the Resource and remote images load |
| `ws`, `http.stream`, `ephemeral` | work in a page opened for a Resource |
| `resourceSync.status`, `fileStates`, `requestSync` | reading sync state and asking for a sync |
| Theme, `@rightplace/ui`, host styles | the same look, with RightPlace's theme at the time the page is loaded |

Use the SDK's sidebar and footer instead of drawing your own: you get the right place in both hosts with one call.

## What differs

| Call or feature | In RightPlace | In the browser |
| --- | --- | --- |
| `openResource`, `openTab`, `openAppletTool` | a tab in RightPlace | the same browser tab moves to that page |
| `openProject` | the project's page | the browser's Home |
| `ctx.openExternal`, `browser.open` | the default browser | a new browser tab; http, https and mailto only |
| `rag` | the Applet's search store | refused |
| `models` | the AI models on this computer | refused |
| `clipboard` | RightPlace reads and writes it | the browser's clipboard, which may ask the person |
| `focus`, `listOpenTabs` | what is open in the window | only this page |
| `project.*` files from a page (`ctx.sdk.projectFs`) | the whole project | only this Resource's own folder |
| `http.*` and `ws.*` | the addresses your Applet may reach | the same, and public addresses only: this computer and the local network are refused, also after a redirect or through a name that leads there |
| Events the page itself sends (`ctx.sdk.events.emit`) | heard by other open pages | stay in this page. To tell others, change the data in a method |
| Applet State (`appletState.get` and `set`) | kept as your key says, also per tab | one copy per approved browser and Resource, separate from RightPlace. Account-wide rows (`snapshot`, `compareAndSet`) and `viewState` are shared |
| `viewActivity`, `commands.claim` | the window asks before it closes a view | never asked: a browser tab can close at any time |
| Settings sections, the Applet's tab strip, widget panels, the Add view, Applet dialogs over the page | shown | not offered; only the page itself |
| A page opened without a Resource | hears events | hears none, so `ws` and `http.stream` fail |

## What is refused

The same list for every Applet. There is no way to ask for an exception, and no approval prompt.

| Group | Examples | Why |
| --- | --- | --- |
| Programs and code | `git.*`, `process.*`, terminals, log files, `db.invoke` | runs something on the computer |
| The computer's desktop | file and folder dialogs, opening or revealing a file, dropped files, copying files, `drag.start`, notifications, `browserView` | needs RightPlace's window |
| Accounts and settings | `oauth.*`, saving, changing or deleting a secret, `resource.setConfig`, `resources.create`, `resources.update`, adding or changing a mail account | changes what the Applet is connected to |
| Sharing and sync controls | `publish.createSite`, `deleteSite`, `setAcl`; `resourceSync.enable`, `disable`, `repair`, merge and delete decisions | changes who can see the data |
| Work that outlives the page | `cron.*`, `callbacks.*`, `browserMessages.*` | keeps running after the person leaves |
| Secrets in the page | `credentials.*`, `appSecrets.get` | hands a secret to the browser |
| Page plumbing | `hooks.*`, `methodTarget.*`, `openAppletModal`, `openAppletContentOverlay` | belongs to RightPlace's window |

A **backend method** may still *use* a stored secret for the Applet's own request (`http.requestWithSecret`,
`credentials.getSecret`). Reading mail or calling your vendor therefore works. Never return the secret to the page.

The rules follow the call. A method the browser starts, the methods and jobs it starts, and another Applet it calls from
the backend all keep the same limits. A job that was started goes on after the tab closes, with the same limits. A schedule
registered in RightPlace keeps running normally.

A page calls its own Applet's methods and those of its family: the head Applet and its members in one package, as in
RightPlace. The method runs with the grants of the Applet that owns it. A page cannot call any other Applet's methods. Call
them from your own backend method.

## Files

For files a page or a browser-started method reaches:

- **Folder.** Only inside the Resource's project. A Resource whose folder is elsewhere on the computer is refused. If the
  Resource's folder is the project folder itself, a method may read it but not change it, and a page's `projectFs` is refused.
- **Never readable or writable:** `.git`, `.env` and names starting with `.env.`.
- **Never created, changed, moved or deleted:** names that start with `.`, and files a computer runs when they are opened,
  such as `.command`, `.app`, `.sh`, `.exe`, `.bat`, `.pkg`, `.dmg`, `.url` and `.webloc`.

Each part of a path is checked, and both ends of a move. `.js`, `.html` and documents are fine.

If your Applet keeps a marker or settings file whose name starts with `.`, create it when the Resource is created or first
opened in RightPlace. The browser cannot create it.

### Saving a file safely

Two windows can have one file open. A method that replaces a file of the Resource with `localFs.resourceRoot.writeText` must be
called from the browser with the hash of the text the page last read, beside `path` and `content`:

```ts
await ctx.methods["@acme/notes.saveNote"]({
  path: "plan.md",
  content: text,
  expectedSha256: hashOfLastRead, // 64 lower-case hex characters of the text as it was read
});
```

- Use exactly these three top-level names. The browser and Core look for them.
- In the method, call `localFs.resourceRoot.writeText` with the same `path`, `overwrite: true` and `expectedSha256`.
- If the file changed meanwhile, nothing is written and the call fails with "File changed on disk". Show the conflict and let
  the person choose. Do not retry with a new hash by yourself.
- If the answer was lost but the file was saved, the call returns `null`. Accept `null` as success.
- A new file needs no hash: write it with `overwrite: false`, which fails if the file exists.
- Without the hash, replacing a file is refused in the browser.

## Errors

A refused call rejects with this text:

```text
This isn't available in the browser. Use RightPlace Core.
```

After a click on something that needs the desktop (a file dialog, reveal, open, drag), the browser also shows that line to the
person, so do not add your own message for those. For any other failure show `error.message`.

The usual mistake is one optional call that takes the whole screen down:

```ts
// Wrong: in the browser the Git call is refused and the file list never appears.
const [files, ignored] = await Promise.all([listFiles(), ignoredByGit()]);

// Right: the list does not depend on it.
const files = await listFiles();
const ignored = await ignoredByGit().catch(() => []);
```

The same in a backend method: ignore the error of an operation the result does not need, such as registering a schedule.

```rust
// The schedule is registered in RightPlace; a browser call is refused here and may go on.
let _ = ctx.op("cron.registerMethod", json!({ "id": "refresh" }));
```

Do not guess the host from the address, the user agent or the error text, and do not hide half of the page in advance. There is no
"is this a browser" flag on purpose. Offer the action and handle its failure.

## The page's frame

Your page runs in its own sandboxed frame, as in RightPlace.

- **Network:** the frame can load only its own files. Use `ctx.sdk.http` for requests and `ctx.sdk.remoteMedia` for images from
  the web. An `<img>` with a web address stays empty.
- **`alert`, `confirm`, `prompt`:** show nothing; `confirm` answers `false`. Use `Modal` or `useConfirm` from `@rightplace/ui`.
- **`window.open` and links with `target="_blank"`:** do nothing. Use `ctx.openExternal(url)`.
- **`localStorage`, `sessionStorage`, IndexedDB, cookies:** do not use them. In the browser each opening starts with an empty
  storage, and in RightPlace they throw. Use Applet State.
- **Forms:** handle `onSubmit` and call `preventDefault()`. A form is never sent anywhere. Older RightPlace versions do
  not fire `submit` in the browser; to support them, handle the button's click instead of the form.
- **Camera, microphone, location, full screen, autoplay:** off.
- **Workers:** start them from a `blob:` URL or one of the page's own files.

## Addresses and leaving the page

- A page opened for a Resource is at `/app/<resource id>/<tab path>`; one opened without a Resource is at
  `/global/<Applet id>`. What follows the id is `ctx.tabPath`.
- A family member's page for the head's Resource is at `/app/<resource id>/<member Applet id>/<tab path>`. Open it as in
  RightPlace, with `openResource({ resourceId, tabPath: "/tab/applet/<member Applet id>/<resource id>/<tab path>" })`.
- To give a place in your Applet its own address, open it with
  `ctx.sdk.workspaces.openResource({ resourceId, tabPath })` (scope `places:write`) and draw that place from `ctx.tabPath`. Reload, Back and a copied
  address then return to it. Keep smaller things, such as a filter or the scroll position, in Applet State.
- Never write the server's address into your Applet. It differs per computer and can be changed.
- Report unsaved work with `ctx.sdk.workspaces.updateTab({ dirty: true })`, and `{ dirty: false }` after the save. The browser
  then asks before the person leaves the page. `title` in the same call sets the browser tab's title.
- Save early. Nothing asks the page to finish when a tab closes: state changed in the last seconds can be lost. Use a short
  `debounceMs`, or call `flush()` after a change that matters.

## Limits

Per open page: 16 `ctx.sdk` calls at a time (more wait), 64 open `ws` and `ephemeral` connections together, 64 event subscriptions, and
120 seconds for one such call. Connections close within about half a minute after the tab is gone. A browser
that was approved can be removed in Settings at any time; its next call then fails.

## What this protects, and what it does not

Code that controls the person's browser, such as an extension, can send every call your page can send. The rules therefore
limit what a browser can reach, whoever sends the call. They do not stop such code from reading or changing the data of the
Resource that is open, or from using the Applet's own connection, as with any web application. So:

- Check every argument in the backend method. The page's own checks can be skipped.
- Keep paths inside the folder your Applet owns, also when the caller passes the path.
- Do not put a secret in a method's answer, in Applet State or in an event.

## Check before you release

Open a Resource in RightPlace and in a browser, side by side.

1. The page opens, its tree is in the left sidebar, and its footer shows.
2. The main action works in the browser: create, edit, save, reload.
3. A change made in RightPlace appears in the browser, and the other way round.
4. Change the same file in both: the second save reports the conflict and loses nothing.
5. Press every button that needs the desktop. Each says it is not available and the page keeps working.
6. Reload and Back return to the page, and unsaved work is not lost without a question.
7. Light and dark theme, and images from the web.
8. The browser's console has no uncaught error.

For embedded documents, theming inside an iframe and remote media, see [Browser optimization](browser-optimization.md).
