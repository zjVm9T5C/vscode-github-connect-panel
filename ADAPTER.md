# Adapter notes — GitHub Connect Panel

## Network boundary

`adapter.js` uses Node's `https` module with a single fixed destination:
`api.github.com:443`. Only two paths are requested, both with `method: 'GET'`:

- `/user`
- `/user/repos?per_page=20&sort=updated&affiliation=owner`

There is no write path in the module: no POST, PUT, PATCH or DELETE request is
constructed. The `connect-src 'none'` Webview CSP prevents the panel itself from
making a network request; all API traffic happens in the extension host.

## Token lifetime

1. The user clicks **Connect** in the Webview.
2. The extension calls `vscode.window.showInputBox({ password: true, ... })`.
3. The trimmed value is assigned to a module-scoped `sessionToken` variable.
4. `Disconnect`, window reload, panel disposal and `deactivate()` set it to
   `null`.

The token is never written to disk, settings, globalState, workspaceState,
SecretStorage, a VSIX, a log line, a backup or the clipboard. Error messages
are built from status codes and fixed strings; the token value is never
interpolated into an error.

## Fail-closed checks

- Token must be a non-empty string of at most 256 characters with no whitespace.
- API paths must match a strict `/[A-Za-z0-9/_?=&.-]*` allow-list.
- Only HTTP 200 is accepted; other statuses are reported without a body.
- Response body is capped at 256 KiB; oversized responses are destroyed.
- JSON parse failures and unexpected response shapes fail closed.
- Returned URLs are kept only when they start with `https://github.com/`.

## Local repository detection

`repo-detect.js` reads only `.git/HEAD` and `.git/config` from VS Code workspace
folders. It uses bounded synchronous reads (4 KiB for HEAD, 64 KiB for config),
accepts only `github.com`, and reduces an origin URL to `owner/repo` plus a
safe `https://github.com/owner/repo.git` link. Userinfo (including any embedded
token), ports and non-GitHub hosts are discarded; raw URLs are never returned
or logged. No shell-out, no network and no credential read is involved.

The Webview labels its hints `OFFLINE AI HINT - local heuristic from .git
metadata, not a live model`. The detection section only offers review commands;
push and pull appear solely as copy-only text in the separate generic command
list and are never executed.

## Access reporting

`repoView` keeps only the five boolean `permissions` fields returned by
`/user/repos` and derives `canPush`, `canPull` and a display-only `access`
label. No scope is requested or changed, and no write check is performed by
attempting a push. Branch protection and rulesets can still block a push even
when the API reports write access.

## No shell-out

Push and pull are rendered as text for the owner to copy. The extension does
not call `child_process`, `spawn`, `exec`, or any VS Code git/SCM command. It
only uses `vscode.env.clipboard.writeText` for the Copy button and
`workbench.action.reloadWindow` for Reload.
