# Changelog

## 0.1.5

- Added an explicit **Connect with gh CLI** button. On click only it reads one
  bounded file, `~/.config/gh/hosts.yml`, and takes only the `github.com`
  `oauth_token`. The path is realpath-checked to stay inside `~/.config/gh/`,
  the file must be a regular file of at most 64 KiB, and the token must match a
  strict GitHub token pattern. No shell-out, no `gh auth token`, no write and no
  other file is read.
- This is an explicitly approved exception to the earlier no-credential-read
  rule. The token still goes only into the existing in-memory `sessionToken`,
  is never logged or persisted, and is cleared on Disconnect, reload, disposal
  and deactivation. It only enables the same read-only GET status fetch.
- The panel now documents that VS Code auth and the `gh` CLI are separate, and
  that this button consumes an existing `gh auth login` rather than creating
  one. No push, pull or API write is performed.
- Extended the static and simulated-restart audits to pin the credential path,
  bound the read, forbid shell-out and other file reads, and verify the
  explicit-only trigger, failure paths and token clearing.

## 0.1.4

- Added an explicit **Connect with VS Code** button. On click only it calls
  `vscode.authentication.getSession('github', ['repo', 'read:user'],
  { createIfNone: true })`. No call is made at startup or on reload.
- The token returned by VS Code is held in the same in-memory `sessionToken` as
  the manual Connect flow. It is cleared on Disconnect, window reload, panel
  disposal and deactivation; this extension never writes it to disk, settings,
  SecretStorage, logs, backups or the clipboard.
- VS Code manages its own GitHub session in its secret store. A later explicit
  Connect with VS Code may reuse that session without showing the login screen
  again. The `gh` CLI is separate and still requires its own login for terminal
  git push/pull.
- Added `howto.md` to the repository, installed extension and VSIX allow-list.
- Corrected stale `0.1.0` build/install instructions in `README.md`.
- Extended the static audit and simulated-restart audit to cover explicit-only
  VS Code authentication, token clearing and the no-persistence boundary.

## 0.1.3

- Fixed a stale-session edge case: `deactivate()` now clears the cached status
  as well as the token, and a connected snapshot is never rendered without a
  live in-memory token. A same-process deactivate/reactivate can no longer show
  old `LIVE GITHUB STATUS` data with no token.
- Confined `.git` file `gitdir:` indirection to the workspace folder, so local
  repository detection cannot read `HEAD`/`config` from an arbitrary path.
- Tightened the `owner/repo` pattern so `..` and leading-dot components are
  rejected instead of producing a misleading repo name or clone URL.

## 0.1.2

- Added offline local repository detection (`repo-detect.js`). It reads only
  `.git/HEAD` and `.git/config` inside workspace folders, sanitizes remote URLs
  to `owner/repo` (dropping any userinfo/token and non-GitHub hosts), and never
  shells out or opens a network connection.
- Added a **LOCAL REPOSITORY DETECTION - OFFLINE** section with clearly labelled
  offline AI-style hints, a **Rescan local repos** control, and copy-only review
  commands (`status`, `branch`, `remote`, `diff`, `log`, `gh repo view`). No
  push or pull command is produced by the detection section.

## 0.1.1

- Added a read-only push/pull access indicator. The adapter now keeps GitHub's
  `permissions` fields from `/user/repos` and reports `push`/`pull` capability
  per repository, plus a writable-repo count in the connection overview.
- This is API-reported capability only: no scope is requested or changed, no
  write is attempted, and no command is executed. The panel still only offers
  copyable commands for the owner to run manually.

## 0.1.0

- Initial local-only build of the read-only GitHub Connect Panel.
- Added explicit **Connect** flow with a masked token prompt. No prompt at
  startup; the token lives in session memory only and is cleared on
  Disconnect, Reload, disposal and deactivation.
- Added read-only `https://api.github.com` GET status for the account and up to
  20 repositories, with fail-closed path, size, status and schema checks.
- Added repository status plus copy-only `git` / `gh` command templates. The
  extension never executes a command and never performs an API write.
- Added startup activation, `githubConnect.open`, `githubConnect.getGuide`,
  `githubConnect.reloadWindow`, and `$(github)` / `$(sync)` status-bar items.
- Added clearly labelled offline sample data, strict nonce-based CSP with
  `connect-src 'none'`, and black-on-white 16px Easy read mode.
