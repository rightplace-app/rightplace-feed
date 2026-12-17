# Browser optimization

Browser mode serves the Applet through Core's web shell. The desktop webview
and the browser may run the same Applet bundle under different policies and
with different SDK capabilities. Inspect the capabilities on the installed
hosts. Keep Applet presentation and recovery in the Applet and shared
transport or sandbox policy in the host. What is available in the browser, what
differs and what is refused: [Open in browser](open-in-browser.md).

## Theme and scrolling in embedded documents

- An iframe has its own document, styles, and color scheme. Applet styles,
  theme classes, and custom properties from the parent do not cross into it.
  Apply the host's semantic styles to the embedded document. For a static
  article or message, use the shared `SafeIframe` with
  `appearance="host"` when the content should follow the Applet theme.
  The reader applies the computed text styles to the body and the computed
  `color-scheme` to the frame document root, including on theme changes.
- Check rendered contrast in both themes. RSS first showed black text on the
  desktop's dark background when only the outer Applet had text styles.
  After copying text styles, browser mode still showed light text on an
  opaque white frame. The outer frame had a computed dark scheme, while
  the inner root still used the default scheme. Synchronizing the root
  scheme kept the frame transparent and preserved the surrounding surface.
  Check the parent, iframe element, inner root and body, and the rendered
  result. Computed transparent backgrounds alone do not prove the painted
  canvas is transparent.
- Give the reading view one vertical scroll owner. For an existing outer
  reader panel, use `fitContent` so the iframe follows the article height
  and the panel owns scrolling. Check a long article and late image loads.
  A second scrollbar can come from the iframe viewport even if the article
  wrapper already expands.
- Keep script and navigation policies intact while changing presentation.
  Do not copy untrusted stylesheets or enable scripts to carry the theme.
  Use the existing host styling contract for interactive, isolated Applets.

## Article requests, media, and events

- Distinguish a request for article HTML from loading an image. A console
  error under `connect-src` concerns a network request such as
  `ctx.sdk.http.request`. Image rendering belongs to `img-src`.
  For example, the RSS reader needs HTML through the HTTP SDK and has the
  static frame render images through its media resolver.
- In browser mode, keep public article reads on the authenticated,
  same-origin Core bridge. Core owns session and Resource admission, Applet
  scopes, allowed destinations, redirects, and response limits. Avoid direct
  browser requests to publishers, new publisher exceptions in CSP, or a
  general-purpose proxy. A publisher can still refuse an admitted request.
- Resolve remote images through the host's media capability. Pass the
  returned cache address or accepted image bytes to the shared reader.
  Verify the browser host exposes a compatible resolver and that the
  returned URL is allowed by both policies. Keep original source URLs
  outside the live frame, deduplicate visible images, and discard pending
  work when switching articles. Verify the rendered image as well as the
  acquire response.
- Debug the event WebSocket separately from publisher HTTP. Check the
  actual upgrade response and reconnect on the target browser. Chromium
  can send the exact page `Origin` without `Sec-Fetch-Site` on a
  WebSocket handshake even when ordinary HTTP requests include it. The
  host keeps exact Origin, session and Resource checks. The Applet should
  use the SDK's event subscription and should not open a substitute socket.

## Errors and verification

- Check the publisher's HTTP status before parsing article HTML. Surface a
  clear failure heading, a short reason, and applicable actions such as
  retry, RSS content when the feed supplies it, or the original public web
  address. Keep raw transport errors in diagnostics. Reset loading and
  error state on retry and discard results from the previous article.
- Check the installed Applet in desktop and in browser mode at its actual
  browser address. Use a long article with an image and a link, switch
  between RSS content and Reader mode, and exercise a refusal and recovery.
  In browser mode also check the Core request path and the event handshake.
  Record what ran with test responses and what ran against the installed
  host. A bundle build or a desktop rendering pass alone cannot establish
  browser behavior.
