'use strict';

const crypto = require('crypto');

const STYLE = `
:root { color-scheme: light dark; }
body { margin:0; padding:14px; font-family: var(--vscode-font-family, sans-serif);
  font-size:14px; line-height:1.45; color: var(--vscode-foreground, #dde7ff);
  background: var(--vscode-editor-background, #0b1020); }
body.easy-read { background:#ffffff; color:#000000; font-size:16px; }
body.easy-read h1, body.easy-read h2, body.easy-read h3,
body.easy-read code, body.easy-read button, body.easy-read .note,
body.easy-read td, body.easy-read th, body.easy-read .badge { color:#000000; font-size:16px; }
body.easy-read section { background:#ffffff; border-color:#000000; }
body.easy-read .banner { background:#ffffff; color:#000000; border:1px solid #000000; }
h1 { font-size:20px; margin:0; }
h2 { font-size:14px; letter-spacing:.06em; margin:0 0 8px;
  color: var(--vscode-textLink-foreground, #00e5ff); }
h3 { font-size:14px; margin:12px 0 6px; color: var(--vscode-descriptionForeground, #93a3cc); }
header { display:flex; align-items:center; gap:8px; flex-wrap:wrap;
  border-bottom:1px solid var(--vscode-panel-border, #2a3a6b); padding-bottom:10px; margin-bottom:10px; }
.badge { font-family: var(--vscode-editor-font-family, monospace); font-size:14px;
  border:1px solid #ffd166; color:#ffd166; padding:3px 6px; border-radius:3px; }
.banner { padding:8px 10px; margin-bottom:12px; border-radius:4px; font-weight:600; font-size:14px; }
.warn { background:#5a3b00; color:#ffe9a8; }
.ok { background:#0d5030; color:#b8ffd9; }
.err { background:#5a0010; color:#ffd0d8; }
main { display:grid; grid-template-columns:repeat(2, minmax(320px, 1fr)); gap:12px; }
section { border:1px solid var(--vscode-panel-border, #2a3a6b); border-radius:6px;
  padding:10px; background: var(--vscode-editorWidget-background, #101730); min-width:0; overflow:hidden; }
section.wide { grid-column:1 / -1; }
table { border-collapse:collapse; width:100%; font-family: var(--vscode-editor-font-family, monospace); font-size:14px; }
th, td { text-align:left; padding:3px 6px; white-space:nowrap;
  border-bottom:1px solid var(--vscode-panel-border, #2a3a6b); }
th { color: var(--vscode-descriptionForeground, #93a3cc); font-weight:600; }
.kv-row { display:flex; justify-content:space-between; gap:8px; padding:3px 0;
  border-bottom:1px dotted var(--vscode-panel-border, #2a3a6b); }
.kv-row span:first-child { color: var(--vscode-descriptionForeground, #93a3cc); }
.note { color: var(--vscode-descriptionForeground, #93a3cc); font-size:14px; margin-top:6px; }
code { font-family: var(--vscode-editor-font-family, monospace); font-size:14px; }
.cmd { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:5px 0;
  border-bottom:1px dotted var(--vscode-panel-border, #2a3a6b); }
.cmd code { flex:1 1 320px; overflow-wrap:anywhere; }
.repo-card { border:1px solid var(--vscode-panel-border, #2a3a6b); border-radius:4px;
  padding:8px; margin-bottom:10px; background: var(--vscode-editor-background, #0b1020); }
button { background: var(--vscode-button-background, #2b3a75);
  color: var(--vscode-button-foreground, #ffffff); border:0; border-radius:3px;
  padding:5px 10px; cursor:pointer; font-size:14px; }
button.copy { padding:3px 8px; }
button:disabled { opacity:.5; cursor:default; }
#notice { white-space:pre-wrap; font-size:14px; min-height:20px; }
footer { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
@media (max-width: 900px) { main { grid-template-columns:1fr; } section.wide { grid-column:auto; } }
`;

const SCRIPT = `
(function () {
  var vscode = acquireVsCodeApi();
  var initial = __INITIAL_JSON__;
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fill(id, html) {
    var element = document.getElementById(id);
    if (element) { element.innerHTML = html; }
  }
  function post(type, extra) {
    vscode.postMessage(Object.assign({ type: type }, extra || {}));
  }
  function asArray(value) { return Array.isArray(value) ? value : []; }
  function kv(pairs) {
    return '<div class="kv">' + asArray(pairs).map(function (pair) {
      return '<div class="kv-row"><span>' + esc(pair.label) + '</span><span>' + esc(pair.value) + '</span></div>';
    }).join('') + '</div>';
  }
  function table(headers, rows) {
    var out = '<table><thead><tr>';
    headers.forEach(function (header) { out += '<th>' + esc(header) + '</th>'; });
    out += '</tr></thead><tbody>';
    rows.forEach(function (row) {
      out += '<tr>';
      row.forEach(function (value) { out += '<td>' + esc(value) + '</td>'; });
      out += '</tr>';
    });
    return out + '</tbody></table>';
  }
  function notice(text) {
    document.getElementById('notice').textContent = String(text || '');
  }
  function commandRow(text) {
    return '<div class="cmd"><code>' + esc(text) + '</code>' +
      '<button class="copy" data-cmd="' + esc(text) + '" type="button">Copy</button></div>';
  }
  function wireCopies() {
    var buttons = document.querySelectorAll('button.copy');
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener('click', function () {
        post('copy', { text: button.getAttribute('data-cmd') });
      });
    });
  }
  function renderCommands(state) {
    var data = (state && state.data) || {};
    var items = [
      { label: 'Check GitHub CLI auth', text: 'gh auth status' },
      { label: 'Configure HTTPS git auth', text: 'gh auth setup-git' },
      { label: 'Local repository status', text: 'git status -sb' },
      { label: 'Remotes', text: 'git remote -v' },
      { label: 'Pull, fast-forward only', text: 'git pull --ff-only' },
      { label: 'Push current branch', text: 'git push origin HEAD' },
      { label: 'Commit staged changes', text: 'git commit -m "describe the change"' }
    ];
    asArray(data.repos).slice(0, 8).forEach(function (repo) {
      var name = repo.fullName || 'owner/repo';
      items.push({ label: 'Clone ' + name, text: 'git clone ' +
        (repo.cloneUrl || ('https://github.com/' + name + '.git')) });
      items.push({ label: 'View ' + name, text: 'gh repo view ' + name + ' --web' });
      items.push({ label: 'Pull ' + name, text: 'git -C /path/to/repo pull --ff-only' });
      items.push({ label: 'Push ' + name, text: 'git -C /path/to/repo push origin HEAD' });
    });
    fill('commands', items.map(function (item) {
      return '<h3>' + esc(item.label) + '</h3>' + commandRow(item.text);
    }).join(''));
  }
  // Detection hints are review-only: no push or pull command is generated here.
  function repoHints(repo) {
    var hints = [];
    if (!repo.fullName) {
      hints.push('No usable GitHub remote was found. Reason: ' + (repo.reason || 'unknown') + '.');
    } else {
      hints.push('Detected ' + repo.fullName + '. Try: gh repo view ' + repo.fullName + ' --web');
    }
    if (repo.branch === 'main' || repo.branch === 'master') {
      hints.push('On the default branch (' + repo.branch + '). Create a topic branch before editing.');
    } else if (repo.branch) {
      hints.push('On branch ' + repo.branch + '. Review the diff before making changes.');
    }
    hints.push('OFFLINE AI HINT - local heuristic from .git metadata, not a live model. No network, no push/pull.');
    return hints;
  }
  function reviewCommands(repo) {
    var items = [
      { label: 'Local status', text: 'git status -sb' },
      { label: 'Current branch', text: 'git branch --show-current' },
      { label: 'Remotes', text: 'git remote -v' },
      { label: 'Diff summary', text: 'git diff --stat' },
      { label: 'Recent history', text: 'git log -5 --oneline' }
    ];
    if (repo.fullName) {
      items.push({ label: 'View detected repo', text: 'gh repo view ' + repo.fullName + ' --web' });
    }
    return items;
  }
  function renderLocalRepos(state) {
    var repos = asArray(state && state.localRepos);
    if (!repos.length) {
      fill('localRepos', '<div class="note">No local Git repository detected in the open workspace folders. Detection reads only .git/HEAD and .git/config. No command was run.</div>');
      return;
    }
    fill('localRepos', repos.map(function (repo) {
      var hints = repoHints(repo).map(function (hint) {
        return '<div class="note">' + esc(hint) + '</div>';
      }).join('');
      var commands = reviewCommands(repo).map(function (item) {
        return '<h3>' + esc(item.label) + '</h3>' + commandRow(item.text);
      }).join('');
      return '<div class="repo-card"><h3>' + esc(repo.name || repo.folder) + '</h3>' +
        kv([
          { label: 'Detected repo', value: repo.fullName || 'not detected' },
          { label: 'Branch', value: repo.branch || 'unknown' },
          { label: 'Remote', value: repo.fullName ? 'github.com (sanitized)' : (repo.reason || 'none') },
          { label: 'Source', value: 'LOCAL .git METADATA - no network' }
        ]) + hints + commands + '</div>';
    }).join(''));
  }
  function render(state) {
    var current = state || {};
    var data = current.data || {};
    var live = current.source === 'adapter' || current.source === 'error';
    var banner = document.getElementById('banner');
    banner.className = 'banner ' + (current.source === 'error' ? 'err' : (live ? 'ok' : 'warn'));
    banner.textContent = live
      ? 'LIVE GITHUB STATUS - READ-ONLY GET. No command was run and no repository was changed.'
      : 'SAMPLE DATA - NOT LIVE. No token was requested and no API call was made.';
    document.getElementById('sourceBadge').textContent = live ? 'SOURCE: GITHUB API (GET)' : 'SOURCE: SAMPLE';
    document.getElementById('disconnect').disabled = !current.connected;

    fill('overview', kv([
      { label: 'Status', value: current.connected ? 'Connected (read-only)' : 'Not connected' },
      { label: 'Account', value: (data.user && (data.user.name || data.user.login)) || 'unknown' },
      { label: 'Login', value: (data.user && data.user.login) || 'unknown' },
      { label: 'Public repos', value: (data.user && data.user.publicRepos) || 0 },
      { label: 'Writable repos', value: asArray(data.repos).filter(function (repo) { return repo.canPush; }).length },
      { label: 'Endpoint', value: current.endpoint || 'not connected' },
      { label: 'Updated', value: current.updatedAt || 'n/a' },
      { label: 'Mode', value: 'REVIEW ONLY - no execution' }
    ]));

    fill('repos', table(['Repository', 'Default branch', 'Visibility', 'Access', 'Updated'],
      asArray(data.repos).map(function (repo) {
        return [repo.fullName, repo.defaultBranch, repo.private ? 'private' : 'public',
          repo.access || 'unknown', repo.updatedAt];
      })) + '<div class="note">Access is the token capability reported by the ' +
      'GitHub API. It does not guarantee a push will succeed, and this panel ' +
      'never pushes, pulls or opens a URL.</div>');

    renderCommands(current);
    renderLocalRepos(current);
    wireCopies();
    if (current.error) { notice('Status request failed: ' + current.error); }
  }

  document.getElementById('connect').addEventListener('click', function () { post('connect'); });
  document.getElementById('connectVscode').addEventListener('click', function () { post('connectVscode'); });
  document.getElementById('connectGh').addEventListener('click', function () { post('connectGh'); });
  document.getElementById('disconnect').addEventListener('click', function () { post('disconnect'); });
  document.getElementById('refresh').addEventListener('click', function () { post('refresh'); });
  document.getElementById('rescan').addEventListener('click', function () { post('rescan'); });
  document.getElementById('easyRead').addEventListener('click', function () {
    var on = document.body.className !== 'easy-read';
    document.body.className = on ? 'easy-read' : '';
    var button = document.getElementById('easyRead');
    button.textContent = on ? 'Easy read: on' : 'Easy read';
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.getElementById('footerOpen').addEventListener('click', function () { post('open'); });
  document.getElementById('footerReload').addEventListener('click', function () { post('reload'); });
  document.getElementById('footerGuide').addEventListener('click', function () { post('guide'); });

  window.addEventListener('message', function (event) {
    var message = event.data;
    if (!message) { return; }
    if (message.type === 'snapshot') { render(message); }
    else if (message.type === 'status') { render(message); }
    else if (message.type === 'notice') { notice(message.text); }
    else if (message.type === 'disconnected') {
      notice('Disconnected. Token cleared from memory. No command was run.');
    }
  });

  render(initial);
})();
`;

function jsonForScript(value) {
    return JSON.stringify(value)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}

function renderDashboardHtml(state, cspSource) {
    const nonce = crypto.randomBytes(16).toString('base64');
    const source = typeof cspSource === 'string' && cspSource
        ? cspSource
        : 'vscode-webview-resource:';
    const csp = "default-src 'none'; img-src " + source + " data:; style-src 'nonce-" + nonce +
        "'; script-src 'nonce-" + nonce + "'; connect-src 'none';";
    const script = SCRIPT.replace('__INITIAL_JSON__', jsonForScript(state));
    return [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8">',
        '<meta http-equiv="Content-Security-Policy" content="' + csp + '">',
        '<title>GitHub Connect Panel (Read-Only)</title>',
        '<style nonce="' + nonce + '">' + STYLE + '</style>',
        '</head>',
        '<body>',
        '<header><h1>GitHub Connect Panel</h1>',
        '<span id="sourceBadge" class="badge"></span>',
        '<button id="connect" type="button">Connect</button>',
        '<button id="connectVscode" type="button">Connect with VS Code</button>',
        '<button id="connectGh" type="button">Connect with gh CLI</button>',
        '<button id="disconnect" type="button">Disconnect</button>',
        '<button id="refresh" type="button">Refresh status</button>',
        '<button id="easyRead" type="button">Easy read</button></header>',
        '<div id="banner" class="banner warn"></div>',
        '<main>',
        '<section><h2>CONNECTION</h2><div id="overview"></div>',
        '<div class="note">Connect with VS Code uses the built-in GitHub provider on click only. ' +
        'VS Code manages its own session and may reuse it on a later explicit Connect; this ' +
        'extension still holds no token after Disconnect or restart. gh CLI login is separate.</div>',
        '<div class="note">Connect with gh CLI reads only the github.com token from ' +
        '~/.config/gh/hosts.yml on explicit click. No shell-out, no write, no other files.</div></section>',
        '<section><h2>REPOSITORIES</h2><div id="repos"></div></section>',
        '<section class="wide"><h2>LOCAL REPOSITORY DETECTION - OFFLINE</h2>',
        '<div id="localRepos"></div>',
        '<button id="rescan" type="button">Rescan local repos</button></section>',
        '<section class="wide"><h2>COPYABLE COMMANDS - OWNER RUN ONLY</h2><div id="commands"></div></section>',
        '<section class="wide"><h2>NOTICE</h2><div id="notice"></div></section>',
        '</main>',
        '<footer>',
        '<button id="footerOpen" type="button">Open panel</button>',
        '<button id="footerReload" type="button">Reload window</button>',
        '<button id="footerGuide" type="button">Get guide</button>',
        '</footer>',
        '<script nonce="' + nonce + '">' + script + '</script>',
        '</body>',
        '</html>'
    ].join('\n');
}

module.exports = { renderDashboardHtml, jsonForScript };
