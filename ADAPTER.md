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

## Optional VS Code authentication

The **Connect with VS Code** button is the only path that calls
`vscode.authentication.getSession('github', ['repo', 'read:user'],
{ createIfNone: true })`. The call is made from the webview message handler on
an explicit click; there is no call in `activate()`, `openPanel()`, `refresh()`
or any startup path. If no session is returned, or the provider throws, the
panel stays disconnected and shows a notice.

The returned `session.accessToken` is trimmed and assigned to the same
module-scoped `sessionToken` used by the manual flow. It is therefore subject to
the same lifetime and fail-closed checks as above. This extension never writes
it to `globalState`, `workspaceState`, `SecretStorage`, a file, a log or a
backup, and never reads `~/.config/gh/hosts.yml` or calls `gh auth token`.

VS Code owns that session and keeps it in VS Code's own secret store. On a later
explicit **Connect with VS Code**, VS Code may return the existing session
without another login screen. That is a VS Code behaviour, not a token restored
by this extension: after Disconnect, window reload or `deactivate()` the
extension holds no token and a connected state is never shown. The `gh` CLI does
not share this session; terminal git push/pull still needs a separate
`gh auth login`.

## Explicit gh CLI token read (approved exception)

The **Connect with gh CLI** button is the only code path that reads a local
credential file. On explicit click it reads `/home/marootiyiy/.config/gh/hosts.yml`
through `fs.readFileSync` after these checks:

1. `fs.realpathSync` resolves the pinned path and the result must still start
   with `~/.config/gh/`, so a symlink cannot redirect the read.
2. `fs.statSync` confirms a regular, non-empty file of at most 64 KiB.
3. Only the `github.com:` YAML block is scanned, and only an `oauth_token:` line
   with a value matching `^(gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,256}$`.
4. The value is returned to `connectWithGh()` and assigned to the same
   in-memory `sessionToken` as the other auth paths. It is never logged,
   persisted, written or sent anywhere except the existing read-only GET calls.

There is no `child_process`, no `gh auth token` invocation, no write, no access
to SSH keys, `.gitconfig`, other credential stores or other hosts' tokens, and
no other `readFileSync` call in the extension module. The button consumes a
login the user already performed with `gh auth login`; it does not create one.
As with the other paths, Disconnect, reload, disposal and `deactivate()` clear
the token, and no connected state is shown without a live in-memory token.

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
