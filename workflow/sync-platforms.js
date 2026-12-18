'use strict';

const fs = require('fs-extra');
const { join } = require('path');

// Platform plugins live in the cocos-platforms repo. The CLI loads them from
// packages/platforms, which is gitignored upstream. Copy them on demand so the
// installed copy can always be rebuilt from a single source of truth.
const cliRoot = join(__dirname, '..');
const sourceRoot = join(cliRoot, '..', 'cocos-platforms');
const destRoot = join(cliRoot, 'packages', 'platforms');

if (!fs.existsSync(sourceRoot)) {
    console.error(`[sync-platforms] Source repo not found: ${sourceRoot}`);
    process.exit(1);
}

fs.ensureDirSync(destRoot);
for (const name of fs.readdirSync(sourceRoot)) {
    if (name.startsWith('.')) {
        continue;
    }
    const source = join(sourceRoot, name);
    if (!fs.statSync(source).isDirectory()) {
        continue;
    }
    fs.copySync(source, join(destRoot, name), { overwrite: true });
    console.log(`[sync-platforms] ${name}`);
}
