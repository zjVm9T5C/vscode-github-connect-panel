'use strict';

// Offline local repository detection for the GitHub Connect Panel.
//
// Reads only .git/HEAD and .git/config inside VS Code workspace folders. No
// shell-out, no network, no credential read. Remote URLs are reduced to an
// owner/repo pair and a safe https://github.com/owner/repo link; any userinfo,
// token, port or non-github host is discarded. Raw URLs are never returned.

const fs = require('fs');
const path = require('path');

const MAX_CONFIG_BYTES = 65536;
const MAX_HEAD_BYTES = 4096;
// Components must start with an alphanumeric/underscore so that ".." and
// leading-dot path fragments are never treated as an owner or repository.
const OWNER_REPO = /^([A-Za-z0-9_][A-Za-z0-9_.-]*)\/([A-Za-z0-9_][A-Za-z0-9_.-]*?)(?:\.git)?$/;

function readLimited(file, maxBytes) {
    let fd;
    try { fd = fs.openSync(file, 'r'); } catch (error) { return ''; }
    try {
        const size = fs.fstatSync(fd).size;
        if (!Number.isFinite(size) || size <= 0 || size > maxBytes) { return ''; }
        const buffer = Buffer.alloc(size);
        fs.readSync(fd, buffer, 0, size, 0);
        return buffer.toString('utf8');
    } catch (error) {
        return '';
    } finally {
        try { fs.closeSync(fd); } catch (error) { /* already closed */ }
    }
}

function gitDirFor(folder) {
    const dotGit = path.join(folder, '.git');
    let stat;
    try { stat = fs.statSync(dotGit); } catch (error) { return null; }
    if (stat.isDirectory()) { return dotGit; }
    if (stat.isFile()) {
        const text = readLimited(dotGit, MAX_HEAD_BYTES);
        const match = text.match(/^gitdir:\s*(.+)$/m);
        if (!match) { return null; }
        const target = match[1].trim();
        const resolved = path.resolve(folder, target);
        const root = path.resolve(folder);
        // A .git file may point anywhere; only allow targets inside the
        // workspace folder so no file outside it can ever be read.
        if (resolved !== root && !resolved.startsWith(root + path.sep)) { return null; }
        return resolved;
    }
    return null;
}

function branchFromHead(text) {
    const match = String(text || '').match(/^ref:\s*refs\/heads\/([A-Za-z0-9_.\/-]+)\s*$/m);
    return match ? match[1] : '';
}

function remoteFromConfig(text) {
    const lines = String(text || '').split(/\r?\n/);
    let inOrigin = false;
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('[')) {
            inOrigin = /^\[remote\s+"origin"\]$/.test(trimmed);
            continue;
        }
        if (!inOrigin) { continue; }
        const equals = trimmed.indexOf('=');
        if (equals === -1) { continue; }
        const key = trimmed.slice(0, equals).trim().toLowerCase();
        const value = trimmed.slice(equals + 1).trim();
        if (key === 'url') { return value; }
    }
    return '';
}

function sanitizeRemote(raw) {
    let value = String(raw || '').trim();
    if (!value) {
        return { fullName: '', cloneUrl: '', reason: 'no origin remote in .git/config' };
    }
    // Drop any embedded userinfo, which may contain a token. The raw value is
    // never copied into a result or an error string.
    value = value.replace(/^([A-Za-z][A-Za-z0-9+.-]*:\/\/)[^@/]+@/, '$1');
    value = value.replace(/\.git\/?$/, '');

    let hostAndPath = '';
    let match = value.match(/^https?:\/\/([^/]+)\/(.+)$/i);
    if (match) {
        hostAndPath = match[1] + '/' + match[2];
    } else {
        match = value.match(/^ssh:\/\/([^/]+)\/(.+)$/i);
        if (match) {
            hostAndPath = match[1] + '/' + match[2];
        } else {
            match = value.match(/^[^@]+@([^:]+):(.+)$/);
            if (match) { hostAndPath = match[1] + '/' + match[2]; }
        }
    }
    if (!hostAndPath) {
        return { fullName: '', cloneUrl: '', reason: 'unsupported remote format' };
    }

    const slash = hostAndPath.indexOf('/');
    const host = hostAndPath.slice(0, slash).toLowerCase();
    const repoPath = hostAndPath.slice(slash + 1);
    if (host !== 'github.com' && host !== 'www.github.com') {
        return { fullName: '', cloneUrl: '', reason: 'origin host is not github.com' };
    }
    const parts = repoPath.match(OWNER_REPO);
    if (!parts) {
        return { fullName: '', cloneUrl: '', reason: 'unexpected repository path' };
    }
    const fullName = parts[1] + '/' + parts[2];
    return { fullName, cloneUrl: 'https://github.com/' + fullName + '.git', reason: '' };
}

function detectLocalRepos(workspaceFolders) {
    const folders = Array.isArray(workspaceFolders) ? workspaceFolders : [];
    const results = [];
    const seen = new Set();
    for (const folder of folders) {
        const folderPath = folder && folder.uri && typeof folder.uri.fsPath === 'string'
            ? folder.uri.fsPath
            : (typeof folder === 'string' ? folder : '');
        if (!folderPath || seen.has(folderPath)) { continue; }
        seen.add(folderPath);

        const gitDir = gitDirFor(folderPath);
        if (!gitDir) { continue; }
        const head = readLimited(path.join(gitDir, 'HEAD'), MAX_HEAD_BYTES);
        const config = readLimited(path.join(gitDir, 'config'), MAX_CONFIG_BYTES);
        const safe = sanitizeRemote(remoteFromConfig(config));
        results.push({
            name: (folder && folder.name) || path.basename(folderPath),
            folder: path.basename(folderPath),
            branch: branchFromHead(head),
            fullName: safe.fullName,
            cloneUrl: safe.cloneUrl,
            reason: safe.reason,
            detected: true
        });
        if (results.length >= 10) { break; }
    }
    return results;
}

module.exports = { detectLocalRepos, sanitizeRemote };
