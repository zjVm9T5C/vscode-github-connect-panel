# GitHub Connect Panel (Read-Only) — local VSIX

A local-only VS Code Webview panel for reviewing GitHub repository state and
copying `git`/`gh` commands for the owner to run manually. It is **offline by
default**: on open it shows clearly labelled sample data and makes no network
call.

## What it does

- Shows a **Connect** button. Only clicking it prompts for a GitHub token in a
  masked input box.
- Also shows a **Connect with VS Code** button. Only clicking it asks VS Code's
  built-in GitHub authentication provider for a session. No token is pasted by
  hand, and no auth call happens at startup.
- Also shows a **Connect with gh CLI** button. Only clicking it reads the
  `github.com` token from `~/.config/gh/hosts.yml` with a pinned path, realpath
  containment and a 64 KiB size cap. No shell-out, no write, no other file.
- Holds the token in extension-host **memory only**. It is cleared on
  **Disconnect**, **Reload**, window close and deactivation. Nothing is
  persisted to a file, setting, VSIX, log, backup or clipboard.
- After Connect, makes **read-only HTTPS GET** requests to `https://api.github.com`
  for the account and up to 20 recently updated repositories.
- Shows API-reported **Access** (`push/pull`, `push`, `pull only` or `unknown`)
  per repository and a writable-repo count. This is read-only capability
  reporting, not a push attempt and not a guarantee that a push will succeed.
- Detects repositories from local `.git/HEAD` and `.git/config` metadata only.
  Remote URLs are reduced to `owner/repo`; userinfo, tokens, ports and
  non-GitHub hosts are discarded. **Rescan local repos** refreshes detection.
- Shows clearly labelled **offline AI hints** and copy-only review commands
  (`git status`, `git branch`, `git remote`, `git diff`, `git log`,
  `gh repo view`). The detection section produces **no push or pull command**.
- Renders repository status and **copyable** `git` / `gh` command templates in
  a separate section. Copying places text on the clipboard; the extension never
  runs a command.

## What it never does

- No token prompt or authentication call on startup. The **only** credential
  file read is the explicit Connect with gh CLI button; no other file, setting
  or SSH key is read. VS Code's own secret store is managed by VS Code, not by
  this extension; the extension only receives the token in memory.
- No `child_process`, no `spawn`, no call to built-in git/SCM commands.
- No `git push`, `git pull`, commit or any other write — commands are copy-only.
- No GitHub API write (no POST, PUT, PATCH or DELETE).
- No network listener, no loopback adapter, no telemetry, no Marketplace publish.
- No `/etc` or `/usr` change, no host state read, no credential or SSH key read.
- No global Git identity change.

## Authentication options

| Option | Behaviour |
| --- | --- |
| **Connect** | Masked token input. Nothing is persisted anywhere. A restart always requires a new paste. |
| **Connect with VS Code** | Explicit click calls VS Code's built-in GitHub provider with scopes `repo`, `read:user`. VS Code keeps its own session in its secret store and may return it on a later explicit Connect without showing the login screen again. The token is still held by this extension in memory only and is cleared on Disconnect/restart. |
| **Connect with gh CLI** | Explicit click performs one bounded read of `~/.config/gh/hosts.yml` and takes only the `github.com` token. It consumes an existing `gh auth login`; it does not run that command or log `gh` in. No shell-out, no write, no persistence. |

Both options lead to the same read-only GET-only status fetch. Neither runs a
command or writes anything. The `gh` CLI is a separate client: a VS Code session
does **not** log in `gh`, and terminal push/pull still needs `gh auth login`.
See `howto.md` for the step-by-step guide.

## Commands

| Command | Purpose |
| --- | --- |
| `githubConnect.open` | Open the panel (also `$(github) GitHub Connect` status bar) |
| `githubConnect.getGuide` | Show the safety/usage guide in the panel |
| `githubConnect.reloadWindow` | Reload the VS Code window (`$(sync) Reload GitHub Connect`) |

## Safety labels

- Sample state: `SAMPLE DATA - NOT LIVE. No token was requested and no API call was made.`
- Live state: `LIVE GITHUB STATUS - READ-ONLY GET. No command was run and no repository was changed.`
- Command section: `COPYABLE COMMANDS - OWNER RUN ONLY`.

## Text size

Base Webview text is 14px. **Easy read** switches to black-on-white 16px.

## Build and install

```sh
./build-vsix.sh
sha256sum -c local.github-connect-panel-0.1.5.vsix.sha256
/home/marootiyiy/extension-verification/safe-install-local-vsix.sh \
    github-connect-panel 0.1.5 /home/marootiyiy/vscode-github-connect-panel
```

Verification (read-only, loopback health check only):

```sh
runuser -u marootiyiy -- /home/marootiyiy/extension-verification/verify-extensions.sh
```
