'use strict';

// GitHub Connect Panel — extension host side.
//
// Token handling: the token is requested only when the user clicks Connect.
// It lives in a module-scoped variable for this extension-host session and is
// cleared on Disconnect, Reload, panel deactivation and window close. It is
// never written to a file, setting, VSIX, log, backup or clipboard.
//
// This module does not shell out, does not call the built-in git/SCM commands
// and does not write to the repository. The adapter issues read-only HTTPS GET
// requests to api.github.com only. With explicit approval, the optional
// "Connect with gh CLI" button performs one bounded read of the GitHub CLI
// token file; that token is still held only in the in-memory variable below.

const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createSampleSnapshot } = require('./sample-data');
const { fetchGitHubStatus } = require('./adapter');
const { renderDashboardHtml } = require('./dashboard');
const { detectLocalRepos } = require('./repo-detect');

const PANEL_TYPE = 'githubConnectPanel';

const GH_CONFIG_DIR = path.join(os.homedir(), '.config', 'gh');
const GH_HOSTS_FILE = path.join(GH_CONFIG_DIR, 'hosts.yml');
const GH_TOKEN_RE = /^(?:gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,256}$/;
const MAX_HOSTS_BYTES = 64 * 1024;

const GUIDE = [
    'REVIEW ONLY — this panel never runs git or gh commands.',
    '',
    '1. Connect asks for a token. It is held in memory only and cleared on',
    '   Disconnect, Reload or window close. Nothing is persisted. Connect',
    '   with VS Code uses the built-in GitHub provider on explicit click only;',
    '   VS Code manages its own session and may reuse it on a later explicit',
    '   Connect. The gh CLI is separate and needs its own login for terminal git.',
    '1b. Connect with gh CLI reads only the github.com token from the gh CLI',
    '   config file on explicit click. No shell-out and no write.',
    '2. Status is fetched with read-only GET requests to https://api.github.com.',
    '3. Copy any command from the panel, then run it yourself in a terminal.',
    '4. Nothing here changes a repository, a branch, a host file or an SSH config.',
    '',
    'Typical owner-run commands:',
    '  gh auth status',
    '  git status -sb',
    '  git pull --ff-only',
    '  git push origin HEAD'
].join('\n');

let currentPanel = null;
let sessionToken = null;
let cachedState = null;

function sampleState(error) {
    return {
        source: 'sample',
        connected: false,
        data: createSampleSnapshot(),
        localRepos: detectLocalRepos(vscode.workspace.workspaceFolders),
        error: error || null,
        endpoint: 'not connected',
        updatedAt: new Date().toISOString()
    };
}

function withDetection(state) {
    return Object.assign({}, state, {
        localRepos: detectLocalRepos(vscode.workspace.workspaceFolders)
    });
}

function safeError(error) {
    const raw = error && error.message ? String(error.message) : 'unknown error';
    return raw.length > 200 ? raw.slice(0, 200) + '...' : raw;
}

function postSnapshot() {
    if (currentPanel && cachedState) {
        currentPanel.webview.postMessage(Object.assign({ type: 'snapshot' }, cachedState));
    }
}

function postStatus() {
    if (currentPanel && cachedState) {
        currentPanel.webview.postMessage(Object.assign({ type: 'status' }, cachedState));
    }
}

function postNotice(text) {
    if (currentPanel) {
        currentPanel.webview.postMessage({ type: 'notice', text: String(text || '') });
    }
}

async function refresh() {
    if (!sessionToken) {
        cachedState = sampleState(null);
        postSnapshot();
        return;
    }
    try {
        const data = await fetchGitHubStatus({ token: sessionToken });
        cachedState = withDetection({
            source: 'adapter',
            connected: true,
            data,
            error: null,
            endpoint: 'https://api.github.com (read-only GET)',
            updatedAt: new Date().toISOString()
        });
        postStatus();
    } catch (error) {
        cachedState = withDetection({
            source: 'error',
            connected: true,
            data: createSampleSnapshot(),
            error: safeError(error),
            endpoint: 'https://api.github.com (read-only GET)',
            updatedAt: new Date().toISOString()
        });
        postStatus();
        postNotice('Status request failed. The token has not been stored. ' + safeError(error));
    }
}

async function connect() {
    if (sessionToken) {
        await refresh();
        return;
    }
    const entered = await vscode.window.showInputBox({
        prompt: 'GitHub token for read-only status. Held in memory only; never written to disk, settings or logs.',
        placeHolder: 'github_pat_... or gho_...',
        password: true,
        ignoreFocusOut: false
    });
    if (typeof entered !== 'string' || !entered.trim()) {
        return;
    }
    sessionToken = entered.trim();
    await refresh();
}

// Explicit, user-approved exception: read only the GitHub CLI token file.
// No shell-out, no other path, no write. The value is never logged.
function readGhToken() {
    let real;
    try { real = fs.realpathSync(GH_HOSTS_FILE); } catch (error) { return null; }
    if (!real.startsWith(GH_CONFIG_DIR + path.sep)) { return null; }
    let stat;
    try { stat = fs.statSync(real); } catch (error) { return null; }
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_HOSTS_BYTES) { return null; }
    let text;
    try { text = fs.readFileSync(real, 'utf8'); } catch (error) { return null; }
    if (typeof text !== 'string' || text.length > MAX_HOSTS_BYTES) { return null; }
    let inGithub = false;
    for (const line of text.split(/\r?\n/)) {
        if (/^github\.com:\s*$/.test(line)) { inGithub = true; continue; }
        if (/^[^\s#]/.test(line)) { inGithub = false; continue; }
        if (!inGithub) { continue; }
        const match = line.match(/^\s+oauth_token:\s*(\S+)\s*$/);
        if (!match) { continue; }
        const token = match[1].replace(/^["']|["']$/g, '');
        if (GH_TOKEN_RE.test(token)) { return token; }
    }
    return null;
}

// Explicit button that reuses an existing gh CLI login. No shell-out.
async function connectWithGh() {
    if (sessionToken) {
        await refresh();
        return;
    }
    const token = readGhToken();
    if (!token) {
        postNotice('No GitHub CLI session found for github.com. Run "gh auth login" in a terminal, then click Connect with gh CLI again.');
        return;
    }
    sessionToken = token;
    await refresh();
}

// Optional explicit button. VS Code's built-in GitHub authentication provider
// handles the browser/device flow and keeps its session in VS Code's own secret
// store. This extension only receives the access token in memory; it never
// reads a credential file, shells out, or writes anything.
async function connectWithVscode() {
    if (sessionToken) {
        await refresh();
        return;
    }
    if (!vscode.authentication || typeof vscode.authentication.getSession !== 'function') {
        postNotice('VS Code GitHub authentication is unavailable. Use the Connect button instead.');
        return;
    }
    try {
        const session = await vscode.authentication.getSession(
            'github', ['repo', 'read:user'], { createIfNone: true }
        );
        if (!session || typeof session.accessToken !== 'string' || !session.accessToken.trim()) {
            postNotice('No VS Code GitHub session was returned. The panel stays disconnected.');
            return;
        }
        sessionToken = session.accessToken.trim();
        await refresh();
    } catch (error) {
        postNotice('VS Code GitHub authentication failed: ' + safeError(error) + '. The panel stays disconnected.');
    }
}

function disconnect() {
    sessionToken = null;
    cachedState = sampleState(null);
    if (currentPanel) {
        currentPanel.webview.postMessage({ type: 'disconnected' });
    }
    postSnapshot();
}

function rescan() {
    cachedState = withDetection(cachedState || sampleState(null));
    if (sessionToken && cachedState.source !== 'sample') {
        postStatus();
    } else {
        postSnapshot();
    }
    postNotice('Local repository detection rescanned from .git/HEAD and .git/config only. No network, no command and no push/pull.');
}

async function copyCommand(text) {
    const value = typeof text === 'string' ? text : '';
    if (!value || value.length > 2000) {
        postNotice('Nothing to copy.');
        return;
    }
    try {
        await vscode.env.clipboard.writeText(value);
        postNotice('Copied to clipboard. Nothing was executed; run the command yourself in a terminal.');
    } catch (error) {
        postNotice('Clipboard unavailable. Select the command text and copy it manually.');
    }
}

function openPanel(context) {
    if (currentPanel) {
        currentPanel.reveal(vscode.ViewColumn.Active);
        return currentPanel;
    }
    // A connected snapshot must never be shown without a live session token.
    // This also guards a deactivate/reactivate cycle in the same host process.
    if (!cachedState || (!sessionToken && cachedState.source !== 'sample')) {
        cachedState = sampleState(null);
    }
    const panel = vscode.window.createWebviewPanel(
        PANEL_TYPE,
        'GitHub Connect (Read-Only)',
        vscode.ViewColumn.Active,
        {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: []
        }
    );
    currentPanel = panel;
    panel.webview.html = renderDashboardHtml(cachedState, panel.webview.cspSource);
    panel.onDidDispose(() => {
        if (currentPanel === panel) {
            currentPanel = null;
        }
    });
    panel.webview.onDidReceiveMessage(async (message) => {
        if (!message) { return; }
        if (message.type === 'connect') { await connect(); return; }
        if (message.type === 'connectVscode') { await connectWithVscode(); return; }
        if (message.type === 'connectGh') { await connectWithGh(); return; }
        if (message.type === 'disconnect') { disconnect(); return; }
        if (message.type === 'refresh') { await refresh(); return; }
        if (message.type === 'rescan') { rescan(); return; }
        if (message.type === 'copy') { await copyCommand(message.text); return; }
        if (message.type === 'open') { openPanel(context); return; }
        if (message.type === 'guide') { postNotice(GUIDE); return; }
        if (message.type === 'reload') {
            await vscode.commands.executeCommand('workbench.action.reloadWindow');
        }
    });
    context.subscriptions.push(panel);
    postSnapshot();
    return panel;
}

function activate(context) {
    context.subscriptions.push(
        vscode.commands.registerCommand('githubConnect.open', () => openPanel(context)),
        vscode.commands.registerCommand('githubConnect.getGuide', () => {
            openPanel(context);
            postNotice(GUIDE);
        }),
        vscode.commands.registerCommand('githubConnect.reloadWindow', () =>
            vscode.commands.executeCommand('workbench.action.reloadWindow'))
    );

    const openStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
    openStatus.text = '$(github) GitHub Connect';
    openStatus.tooltip = 'Open the read-only GitHub Connect panel (githubConnect.open)';
    openStatus.command = 'githubConnect.open';
    openStatus.show();

    const reloadStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    reloadStatus.text = '$(sync) Reload GitHub Connect';
    reloadStatus.tooltip = 'Reload the VS Code window (githubConnect.reloadWindow)';
    reloadStatus.command = 'githubConnect.reloadWindow';
    reloadStatus.show();

    context.subscriptions.push(openStatus, reloadStatus);
}

function deactivate() {
    sessionToken = null;
    cachedState = null;
    currentPanel = null;
}

module.exports = {
    activate,
    deactivate,
    openPanel,
    PANEL_TYPE,
    __reset: () => { currentPanel = null; sessionToken = null; cachedState = null; }
};
