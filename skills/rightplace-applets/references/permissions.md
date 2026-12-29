# Permissions: required and optional

Every permission an Applet uses is a **scope** in `applet.json` `scopes[]`. A method's
`permission` must also be listed there.

Each declared scope is either **required** or **optional**:

- **Required** (the default): the Applet does not open, or its main job fails, without it.
  At install the person sees required scopes as a list with no switch. Installing grants
  them all; declining cancels the install. While the Applet is installed they cannot be
  turned off one by one (RightPlace refuses with `SCOPE_REQUIRED`); removing the Applet
  is the way out.
- **Optional**: the Applet still opens and does its main job without it, and only one
  feature is missing. Mark it in `optionalScopes[]`. The person can leave it off at
  install and turn it on or off later in the Applet's settings.

```json
{
  "scopes": ["projectDb:read", "projectDb:write", "network:http"],
  "optionalScopes": [
    { "scope": "network:http", "reason": "Fetch link previews for pasted URLs" }
  ]
}
```

Rules the build checks:

- Every `optionalScopes[].scope` is also in `scopes[]`, and is listed once.
- `reason` is a short, plain sentence (up to 200 characters) that says what the person
  gets by turning it on. It is shown next to the switch.

## Deciding

Ask: if the person turns this off, what happens when they open the Applet?

| Without the scope | Mark it |
| --- | --- |
| The page cannot load its data, or the main action fails | required (leave it out of `optionalScopes`) |
| A method the page or an agent always calls is refused | required |
| One button, panel, sync or agent tool stops working; the rest works | optional |
| Only an extra (previews, notifications, an export format) is missing | optional |

When unsure, keep it required. Marking a scope optional is a promise that the Applet
still works without it, so the code must handle the refusal.

## Code for an optional scope

A call that needs an ungranted scope is refused. For an optional scope, catch that
refusal and turn the one feature off instead of failing the page:

```tsx
try {
  const preview = await ctx.sdk.http.request({ url, signal: ctx.signal });
  setPreview(preview);
} catch (error) {
  // network:http is optional: without it, show the plain link.
  setPreview(null);
}
```

Hide or disable the control that needs it, and say why in one short line ("Link previews
are off. Turn them on in this Applet's settings."). Never treat a missing required scope
this way: a required scope is always granted while the Applet is installed.

## Notes

- Changing a scope from optional to required in a new version asks the person again on
  update; nothing is removed.
- An Applet that uses `optionalScopes` needs a RightPlace version that knows the field.
  Older versions refuse the package.
