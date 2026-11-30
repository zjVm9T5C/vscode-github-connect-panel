'use strict';

// GitHub Connect Panel — extension host side.
//
// Token handling: the token is requested only when the user clicks Connect.
// It lives in a module-scoped variable for this extension-host session and is
// cleared on Disconnect, Reload, panel deactivation and window close. It is
// never written to a file, setting, VSIX, log, backup or clipboard.
//
// This module does not shell out, does not call the built-in git/SCM commands,
// does not read local files and does not write to the repository. The adapter
// issues read-only HTTPS GET requests to api.github.com only.

const vscode = require('vscode');
const { createSampleSnapshot } = require('./sample-data');
const { fetchGitHubStatus } = require('./adapter');
const { renderDashboardHtml } = require('./dashboard');
const { detectLocalRepos } = require('./repo-detect');

const PANEL_TYPE = 'githubConnectPanel';

const GUIDE = [
    'REVIEW ONLY — this panel never runs git or gh commands.',
    '',
    '1. Connect asks for a token. It is held in memory only and cleared on',
    '   Disconnect, Reload or window close. Nothing is persisted.',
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
