# Storing secrets

An Applet never keeps a password, token or key itself. Core stores every secret in its
encrypted credential database and keeps the value out of the Applet wherever it can.
Pick the path by who supplies the secret and who uses it.

| Need | Path | Who can use it | Where the user sees it |
| --- | --- | --- | --- |
| The user types the secret when adding a Resource | A. `addForm.credential` | Core, on behalf of the Applet that owns the Resource's type | Resource Settings → Secrets; Settings → Local secrets |
| The Applet's methods save and use a secret | B. `credentials.*` operations | That Applet only, in versions signed with the same key | A `resource:<id>:<name>` key: that Resource's Settings → Secrets. Any other key (an Applet Global Secret): Settings → Local secrets and the Secrets of every Resource the Applet owns |

Never put a secret in `configJson`, Applet State, project files, search documents, logs,
events or a method result.

## A. A secret entered in the Add form (bound to the Resource)

Declare the field as `rp-secret-input` and say where Core stores it:

```jsonc
// applet.json
"addForm": {
  "fields": [
    { "id": "apiToken", "type": "rp-secret-input", "key": "apiToken", "label": "API token" }
  ],
  "credential": {
    "stores": [
      {
        "keyTemplate": "<slug>-{resourceId}",   // {resourceId} becomes the new Resource's id
        "secretField": "apiToken",               // the form field holding the value
        "provider": "<slug>",                    // or providerField: "<field key>"
        "authType": "api_key"                    // or authTypeField; shown as the type (API key, Password, ...)
      }
    ]
  }
}
```

What Core does:

- The generic Add form removes the field from `configJson`, creates the Resource, then
  stores the value under the expanded key, bound to that Resource and to the Applet that
  owns its type. No other Resource or Applet can use it, and a config that names another
  Resource's key is refused.
- The user sees it in **Resource Settings → Secrets** (name, type and when it last changed;
  never the value) and in **Settings → Local secrets** under "Used by Applets".
- The Applet never reads it. Core adds it to a request: declare `httpProfile` with
  `auth.credential { "source": "websiteCredential", "key": "{config.<field>}" }` and call
  `ctx.sdk.http.requestAuthed({ resourceId, method, path, ... })`
  (SDK API reference `apps/rightplace-applet-sdk/API.md`, "requestAuthed"). The profile reads the
  key name only from the Resource's config (`{config.<field>}`), so that config field
  must hold the stored key's name.

Current limit: Core injects such a secret only for RightPlace-signed Applets. Another
publisher's package can store one through the Add form but cannot declare `httpProfile`
(`http_profile_refused`), so use path B for a secret its methods must send.

## B. A secret the Applet's methods manage

Declare the scope `credentials:store` (and `network:http` to send requests) in `scopes`,
and give each method that touches a secret that permission. The operations:

| Operation | Params | Result |
| --- | --- | --- |
| `credentials.putSecret` | `key` (1 to 256 characters), `value` (at most 64 KiB) | nothing; replaces an existing value |
| `credentials.hasSecret` | `key` | `{ present }` |
| `credentials.deleteSecret` | `key` | nothing; no error when absent |
| `http.requestWithSecret` | `url`, `method?`, `headers?`, `body?`, `timeout?`, `secret: { key, apply }` | as `http.request`; Core adds the secret |
| `credentials.getSecret` | `key` | `{ value }` (string or null); portable methods only |

`apply` is `{ kind: "header", name, prefix? }` (for example `Authorization` with
`"Bearer "`), `{ kind: "basic", username }`, or `{ kind: "aws-sigv4", service, region,
accessKeyId }`. Prefer `requestWithSecret` to `getSecret`: the value then never enters the
Applet. A request still goes only to hosts in the Applet's `outboundUrl`.

Rules Core applies:

- The store belongs to the Applet id. Each secret records the publisher key of the package
  that stored it; a package of the same id signed with another key is refused at install
  (`PUBLISHER_KEY_CHANGED`), and Core also refuses a stored secret to a caller whose
  publisher key does not match.
- Uninstalling the Applet deletes its secrets.
- A key that names no Resource is an **Applet Global Secret** (for example a saved
  sign-in). Settings → Local secrets lists it under the Applet, and the Secrets section
  of every Resource whose type the Applet owns lists it too, with its name, the Applet
  and when it last changed. Both screens are read-only for it: no value, copy, delete or
  replace. Give the user a way to change or remove it on the Applet's own settings page.

A secret for one Resource: name the key `resource:<resourceId>:<name>`.

- Core lists it in that Resource's **Settings → Secrets** as "Applet secret", with `<name>`
  and when it last changed (never the value). Every Resource has that section, empty or not.
- Only an Applet with owner access to that Resource (it owns the Resource's type, or is a
  member of the owner's family) may store such a key; another Applet gets
  `credential_resource_not_owned`.
- Delete it when the Resource is deleted.

```rust
use rp_applet_guest::{Ctx, MethodError};
use serde_json::{json, Value};

fn op(ctx: &Ctx, name: &str, args: Value) -> Result<Value, MethodError> {
    ctx.op(name, args).map_err(|e| MethodError::coded(e.code, e.message))
}

fn token_key(resource_id: &str) -> String {
    format!("resource:{resource_id}:token")
}

/// Saves the token the user entered on the Applet's settings page.
fn set_token(ctx: &Ctx, params: Value) -> Result<Value, MethodError> {
    let resource_id = params["resourceId"].as_str().unwrap_or_default();
    op(ctx, "credentials.putSecret", json!({ "key": token_key(resource_id), "value": params["token"] }))?;
    Ok(json!({ "saved": true }))
}

/// Calls the service with the token; the method never sees it.
fn list_items(ctx: &Ctx, params: Value) -> Result<Value, MethodError> {
    let resource_id = params["resourceId"].as_str().unwrap_or_default();
    op(ctx, "http.requestWithSecret", json!({
        "url": "https://api.example.com/items",
        "method": "GET",
        "secret": { "key": token_key(resource_id), "apply": { "kind": "header", "name": "Authorization", "prefix": "Bearer " } }
    }))
}
```

Verified on RightPlace Core Internal (2026-12-02) with a package signed by a developer key
in the iframe tier: `putSecret`, `hasSecret`, replace and `deleteSecret` worked through
`rprp execute`; an update signed with the same key kept the secret; another key's update
was refused at install. `requestWithSecret`, `getSecret` and the `resource:<id>:<name>`
listing (added after that build) were not exercised in that run.
