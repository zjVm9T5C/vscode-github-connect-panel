'use strict';

// Clearly labelled offline sample data. No token is requested and no network
// call is made when this data is shown.

const SCHEMA = 'github-connect-sample-v1';

function createSampleSnapshot() {
    const base = 'https://github.com/zjVm9T5C/';
    const names = [
        'vscode-ai-chat-assistant',
        'vscode-host-ops-dashboard',
        'vscode-k8s-deploy-assistant',
        'vscode-kernel-debug-dashboard',
        'vscode-linux-storage-explorer',
        'vscode-ops-catalog',
        'vscode-ops-settings-guard',
        'vscode-session-log-explorer'
    ];
    return {
        schema: SCHEMA,
        user: {
            login: 'zjVm9T5C',
            name: 'SAMPLE USER - NOT LIVE',
            type: 'User',
            publicRepos: names.length,
            htmlUrl: 'https://github.com/zjVm9T5C'
        },
        repos: names.map((name) => ({
            fullName: 'zjVm9T5C/' + name,
            description: 'SAMPLE DATA - NOT LIVE. Local VSIX extension repository.',
            private: false,
            defaultBranch: 'main',
            htmlUrl: base + name,
            cloneUrl: base + name + '.git',
            updatedAt: 'SAMPLE - no live timestamp',
            permissions: { admin: false, maintain: false, push: false, triage: false, pull: false },
            canPush: false,
            canPull: false,
            access: 'SAMPLE - no token'
        })),
        localRepos: [],
        note: 'SAMPLE DATA - NOT LIVE. No token was requested and no API call was made.',
        generatedAt: 'SAMPLE - no live timestamp'
    };
}

module.exports = { SCHEMA, createSampleSnapshot };
