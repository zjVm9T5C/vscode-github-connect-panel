'use strict';

// Read-only GitHub status adapter.
//
// Only HTTPS GET requests are made, only to api.github.com on port 443. The
// token is passed in memory as an Authorization header and is never logged,
// persisted, echoed in an error, or sent anywhere else. Non-200 responses,
// oversized bodies, invalid JSON, unexpected schemas and non-GitHub URLs fail
// closed. There is no POST/PUT/PATCH/DELETE path in this module.

const https = require('https');

const HOST = 'api.github.com';
const PORT = 443;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 262144;
const USER_PATH = '/user';
const REPOS_PATH = '/user/repos?per_page=20&sort=updated&affiliation=owner';
const SCHEMA = 'github-connect-status-v1';

function requireToken(token) {
    if (typeof token !== 'string') {
        throw new Error('a token is required');
    }
    const value = token.trim();
    if (!value || value.length > 256 || /\s/.test(value)) {
        throw new Error('a valid token is required');
    }
    return value;
}

function gitHubUrl(value) {
    const text = typeof value === 'string' ? value : '';
    return text.startsWith('https://github.com/') ? text : '';
}

function userView(raw) {
    const item = raw && typeof raw === 'object' ? raw : {};
    return {
        login: typeof item.login === 'string' ? item.login : '',
        name: typeof item.name === 'string' ? item.name : '',
        type: typeof item.type === 'string' ? item.type : '',
        publicRepos: Number.isFinite(item.public_repos) ? item.public_repos : 0,
        htmlUrl: gitHubUrl(item.html_url)
    };
}

function repoView(raw) {
    const item = raw && typeof raw === 'object' ? raw : {};
    const perms = item.permissions && typeof item.permissions === 'object' ? item.permissions : {};
    const canPush = perms.push === true;
    const canPull = perms.pull === true;
    let access = 'unknown';
    if (canPush && canPull) { access = 'push/pull'; }
    else if (canPush) { access = 'push'; }
    else if (canPull) { access = 'pull only'; }
    return {
        fullName: typeof item.full_name === 'string' ? item.full_name : '',
        description: typeof item.description === 'string' ? item.description : '',
        private: item.private === true,
        defaultBranch: typeof item.default_branch === 'string' ? item.default_branch : '',
        htmlUrl: gitHubUrl(item.html_url),
        cloneUrl: gitHubUrl(item.clone_url),
        updatedAt: typeof item.updated_at === 'string' ? item.updated_at : '',
        permissions: {
            admin: perms.admin === true,
            maintain: perms.maintain === true,
            push: canPush,
            triage: perms.triage === true,
            pull: canPull
        },
        canPush,
        canPull,
        access
    };
}

function getJson(requestPath, token) {
    if (typeof requestPath !== 'string' || !requestPath.startsWith('/') ||
            !/^\/[A-Za-z0-9/_?=&.-]*$/.test(requestPath)) {
        return Promise.reject(new Error('invalid GitHub API path'));
    }
    return new Promise((resolve, reject) => {
        let settled = false;
        function fail(message) {
            if (!settled) {
                settled = true;
                reject(new Error(message));
            }
        }
        const request = https.get({
            hostname: HOST,
            port: PORT,
            path: requestPath,
            method: 'GET',
            timeout: TIMEOUT_MS,
            headers: {
                Accept: 'application/vnd.github+json',
                'User-Agent': 'local-github-connect-panel',
                'X-GitHub-Api-Version': '2022-11-28',
                Authorization: 'Bearer ' + token
            }
        }, (response) => {
            if (response.statusCode !== 200) {
                response.resume();
                fail('GitHub API returned HTTP ' + response.statusCode);
                return;
            }
            const chunks = [];
            let size = 0;
            response.on('data', (chunk) => {
                size += chunk.length;
                if (size > MAX_BYTES) {
                    response.destroy();
                    fail('GitHub API response exceeded size limit');
                    return;
                }
                chunks.push(chunk);
            });
            response.on('end', () => {
                if (settled) { return; }
                try {
                    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                    settled = true;
                    resolve(parsed);
                } catch (error) {
                    fail('GitHub API returned invalid JSON');
                }
            });
            response.on('error', () => fail('GitHub API response error'));
        });
        request.on('timeout', () => {
            request.destroy();
            fail('GitHub API request timed out');
        });
        request.on('error', () => fail('GitHub API request failed'));
    });
}

async function fetchGitHubStatus(options) {
    const config = options || {};
    const token = requireToken(config.token);
    const results = await Promise.all([
        getJson(USER_PATH, token),
        getJson(REPOS_PATH, token)
    ]);
    const userRaw = results[0];
    const reposRaw = results[1];
    if (!userRaw || typeof userRaw !== 'object' || Array.isArray(userRaw) || !Array.isArray(reposRaw)) {
        throw new Error('unexpected GitHub API response');
    }
    return {
        schema: SCHEMA,
        user: userView(userRaw),
        repos: reposRaw.slice(0, 20).map(repoView),
        note: 'Read-only status. Commands are copy-only and are never executed.',
        generatedAt: new Date().toISOString()
    };
}

module.exports = { fetchGitHubStatus, SCHEMA, HOST };
