# GitHub Connect Panel (Read-Only) — local VSIX

A local-only VS Code Webview panel for reviewing GitHub repository state and
copying `git`/`gh` commands for the owner to run manually. It is **offline by
default**: on open it shows clearly labelled sample data and makes no network
call.

## What it does

- Shows a **Connect** button. Only clicking it prompts for a GitHub token in a
  masked input box.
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

- No token prompt on startup, and no token read from disk or settings.
- No `child_process`, no `spawn`, no call to built-in git/SCM commands.
- No `git push`, `git pull`, commit or any other write — commands are copy-only.
- No GitHub API write (no POST, PUT, PATCH or DELETE).
- No network listener, no loopback adapter, no telemetry, no Marketplace publish.
- No `/etc` or `/usr` change, no host state read, no credential or SSH key read.
- No global Git identity change.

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
sha256sum -c local.github-connect-panel-0.1.0.vsix.sha256
/home/marootiyiy/extension-verification/safe-install-local-vsix.sh \
    github-connect-panel 0.1.0 /home/marootiyiy/vscode-github-connect-panel
```

Verification (read-only, loopback health check only):

```sh
runuser -u marootiyiy -- /home/marootiyiy/extension-verification/verify-extensions.sh
```
