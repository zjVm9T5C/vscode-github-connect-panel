# How to use GitHub Connect Panel (read-only)

Version 0.1.5 — local VSIX. This panel reviews GitHub state and gives you
copy-only commands. It never executes a command, never pushes or pulls, and
holds a token in memory only.

## 1. Open the panel

- Click `$(github) GitHub Connect` in the right status bar, or
- Command Palette → `githubConnect.open`.

On open it shows **`SAMPLE DATA - NOT LIVE`**. There is no token prompt and no
network call at startup.

## 2. Connect (optional, for live status)

1. Click **Connect** in the panel header.
2. Enter a GitHub token in the masked input box. A fine-grained token or a
   classic token with `repo` scope works.
3. The token lives in extension-host **memory only**. It is cleared on
   **Disconnect**, **Reload**, window close and deactivation. It is never
   written to a file, setting, VSIX, log, backup or clipboard.
4. After Connect the adapter makes **read-only HTTPS GET** requests to
   `api.github.com` (`/user` and `/user/repos`, up to 20 recently updated repos).

**Option B — Connect with VS Code (no token paste):** click **Connect with VS
Code** in the header instead. Only that click asks VS Code's built-in GitHub
provider for a session with scopes `repo` and `read:user`. VS Code handles the
login screen and keeps its own session in its secret store; the extension only
receives the token in memory and uses it for the same read-only GETs. It never
reads a credential file and never calls `gh`.

Trade-off to understand: because VS Code manages that session, a later explicit
click on **Connect with VS Code** may reconnect without showing the login screen
again. That is VS Code reusing its session, not this panel restoring a token.
**Disconnect** still clears the panel's in-memory token, and the panel never
shows a connected state by itself after a restart. The `gh` CLI is separate: a
VS Code session does not log in `gh`, so terminal push/pull still needs its own
`gh auth login`.

**Option C — Connect with gh CLI (reuse your terminal login):** first run
`gh auth login` once in a terminal, then click **Connect with gh CLI** in the
header. On that click only, the panel reads one bounded file,
`~/.config/gh/hosts.yml`, and takes only the `github.com` token. The path is
realpath-checked to stay inside `~/.config/gh/`, the file must be at most 64 KiB,
and the token must match a strict GitHub token pattern. There is no shell-out,
no `gh auth token` call, no write, and no other file is read. This button does
**not** perform `gh auth login` for you — it uses the login you already did.

After a VS Code or server restart the panel is disconnected. Click any Connect
button once more; nothing is restored automatically by this extension.

## 3. Read the dashboard

- **Connection**: account, login, public repos, writable-repo count, endpoint,
  last update.
- **Repositories**: table with an **Access** column (`push/pull`, `push`,
  `pull only`, `unknown`) derived from the GitHub API `permissions` field. This
  is read-only capability reporting: it does not attempt a push and does not
  guarantee that a push would succeed.

## 4. Local repository detection (offline, no Connect needed)

- Reads only `.git/HEAD` and `.git/config` in the open workspace folders, with
  bounded reads (4 KiB HEAD, 64 KiB config).
- Remote URLs are reduced to `owner/repo`. Userinfo/tokens, ports and non-GitHub
  hosts are discarded; raw URLs are never returned or logged.
- Shows labelled **OFFLINE AI HINT** lines and copy-only review commands:
  `git status -sb`, `git branch --show-current`, `git remote -v`,
  `git diff --stat`, `git log -5 --oneline`, `gh repo view <owner/repo> --web`.
- Click **Rescan local repos** after changing branches or remotes.
- This section generates **no push or pull command**.

## 5. Copy commands

In **COPYABLE COMMANDS - OWNER RUN ONLY**, click **Copy** next to any command.
The text goes to your clipboard only. Paste it into your own terminal and run it
yourself. Push/pull commands appear only here as copy-only text.

## 6. Buttons

| Button | Effect |
| --- | --- |
| **Connect** | Prompt for masked token, then fetch read-only status |
| **Connect with VS Code** | Use VS Code built-in GitHub session on explicit click; no manual token paste |
| **Connect with gh CLI** | Bounded one-file read of the `github.com` token from an existing `gh auth login` |
| **Disconnect** | Clear token from memory; back to sample data |
| **Refresh status** | Re-fetch status (only when connected) |
| **Rescan local repos** | Re-read local `.git` metadata |
| **Easy read** | Toggle black-on-white 16px text |
| **Get guide** | Show the safety/usage guide in the notice area |
| **Reload window** | Reload VS Code (`githubConnect.reloadWindow`) |

## 7. Commands

| Command | Purpose |
| --- | --- |
| `githubConnect.open` | Open the panel (also the `$(github) GitHub Connect` status bar item) |
| `githubConnect.getGuide` | Show the safety/usage guide |
| `githubConnect.reloadWindow` | Reload the VS Code window (`$(sync) Reload GitHub Connect`) |

## 8. What it never does

- No token prompt or authentication call at startup. The only credential-file
  read is the explicit **Connect with gh CLI** button; no other file, setting or
  SSH key is read. VS Code's own session store is managed by VS Code.
- No `child_process`, `spawn`, or built-in git/SCM calls.
- No `git push`, `git pull`, commit or any other write — commands are copy-only.
- No GitHub API write (no POST, PUT, PATCH or DELETE).
- No network listener, loopback adapter, telemetry or Marketplace publish.
- No `/etc` or `/usr` change; no host state, credential or SSH key read.
- No global Git identity change.

## 9. Terminal push/pull with HTTPS

All local `vscode-*` repos use HTTPS remotes and `gh auth setup-git` provides the
credential helper. After a fresh `gh` device-code login:

```sh
cd /home/marootiyiy/vscode-github-connect-panel
git pull --ff-only
git push origin HEAD
```

The panel can show you these commands, but it will never run them.
