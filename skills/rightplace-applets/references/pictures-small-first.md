# Pictures: a small one at once, the original when enlarged

A picture that a person adds, or an agent hands over, lies as a file on **one** computer. The row that names it syncs; the file does
not. An Applet that shows the file itself shows a broken picture on every other computer, and loads megabytes where a tile is enough.
So wherever an Applet shows pictures of its Resource (a list, a card, a comment, a question, a gallery), it works in two steps:

| Step | What | Where it is |
|---|---|---|
| 1. The row is shown | A **small picture**, in the row | On every computer, with the row, also offline |
| 2. Somebody enlarges it | The **original**, only then | Read from the folder, or fetched from the stored copy |

Built this way in the Task Applet (decisions, messages) **(seen between two computers: the tile with the row, a 2 MB original in 1.3 s,
with the first computer off)**.

## 1. Make the small picture when the picture is added

A JPEG, longest edge 640 px, at most about 46 KB as a `data:image/jpeg;base64,…` string. Try 640 px at quality 75, then 640 at 55, 420 at
55, 280 at 50, until it fits. Paint on white first: a JPEG has no see-through places. Keep the original's `width` and `height` beside it,
so the page can hold the place before anything loads.

Make it where the file arrives:

- **In the page** (a drop, a paste, a file dialog): draw the image on a `<canvas>`, `canvas.toDataURL("image/jpeg", 0.75)`.
- **In the backend** (an agent calls a method; no page is open): decode and shrink with the `image` library.

```toml
# backend/Cargo.toml
image = { version = "0.25", default-features = false, features = ["gif", "jpeg", "png", "webp"] }
```

```rust
use image::{codecs::png::PngDecoder, imageops, DynamicImage, ImageDecoder};

let decoder = PngDecoder::new(std::io::Cursor::new(&bytes)).ok()?;
// Look at the size before you decode: a method has 128 MiB for everything.
if decoder.total_bytes() > 48 * 1024 * 1024 { return None; }
let image = DynamicImage::from_decoder(decoder).ok()?.into_rgba8();
let small = imageops::thumbnail(&image, to_width, to_height);
```

- Name the decoders you need (`PngDecoder`, `JpegDecoder`, `WebPDecoder`, `GifDecoder`) by the file's first bytes. `ImageReader` links
  every format the library knows, and the backend takes much longer to build; a build is stopped after 60 seconds.
- `image` is in crate set 1.93.0-4 and later. A `backend/rightplace-crates.lock` made before you added it refuses the build ("is not in
  rightplace-crates.lock").
- No small picture (too large, a format you cannot read) is not an error: store the row without it, and let the tile say so.

## 2. Keep it in the row, and keep it out of the way

- In a synced database: a text field of the row, or of a row beside it. Not a file: it would stay on one computer again.
- Never read it where nobody looks: leave it out of counts, searches and long lists that show no pictures.
- **Leave it out of what an agent gets**, it would read 46 KB of letters: `caller()` with `kind` "agent" gets the row without it. A page
  that an agent works in is also "agent", with `via` "ui": that one needs it.
- Drop it when the row no longer shows a picture (an answered question, an archived card).

## 3. Store the original for the other computers

With the `attachments.*` operations (SDK `API.md`; scopes `attachments:write` to store, `attachments:read` to fetch): `prepare`, write
the reference to a synced row, `upload`, and mark it uploaded. When nothing names the file any more, `remove` it.

- The reference is a secret: never in an answer, a log or an error.
- **A computer uploads only what was added on it.** Keep that list in a device-only table. In a Resource shared with others anybody who
  may write can put a path into a row; a path in a row alone must never make somebody's computer send a file.
- Sync off, or nobody else there: nothing is stored, and the picture is shown from the folder as before.

## 4. Enlarge: the small one large, then the original

```tsx
// `fetch` calls your method; it answers { state: "here" | "coming" | "waiting" | "failed", reason?, bytesDone?, bytesTotal? }.
const { url, note } = useOriginalFile(row.file, () => ctx.methods["@acme/photos.getOriginal"]({ id: row.id }), true);

<img src={url ?? row.picture} alt={row.name} style={{ width: row.width, maxWidth: "100%", maxHeight: "75vh", objectFit: "contain" }} />
{note && <div role="status">{note}</div>}
```

1. Show the small picture at the original's size at once. No spinner, no empty window.
2. Read the original from the folder. It is there: done.
3. It is not: ask the backend for it (`attachments.status`, then `attachments.download`), again every 1.5 seconds while it comes and
   every 10 while the other computer has not stored it yet. Stop when the window closes, and when it failed.
4. Swap the picture in place, and take the note away.

What the note says: "Getting the original, 40%"; "The original is still on the other computer. It comes by itself."; or the reason it
does not come ("Sync is off for this board on this computer."). Never an error in place of the small picture.

**Do not fetch originals for a list, a hover or in advance.** The person pays for the storage and waits for the line; only what they
enlarge comes. A button that says what it does ("Enlarge") belongs on the tile when a click on the tile means something else.

## Check it

- On a second computer (or two simulated devices with one account): the tile shows with the row; no original is in the folder before
  you enlarge; it is there after, byte for byte.
- The same with the first computer off, and with sync off.
- On the first computer: the tile reads no file (no call of your read method in the log).
- A tall, a wide and a tiny picture, one with see-through places, and a file that is no picture.
