
'use strict';

const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const AccountStore = require('../../auth/account-store');

let passed = 0;
let failed = 0;

async function test(name, callback) {
    try {
        await callback();
        passed++;
        console.log(`[PASS] ${name}`);
    } catch (error) {
        failed++;
        console.error(`[FAIL] ${name}: ${error.message}`);
    }
}

(async () => {
    const directory = await fs.mkdtemp(
        path.join(os.tmpdir(), 'iris-auth-test-')
    );

    const filePath = path.join(directory, 'accounts.json');
    const store = new AccountStore({ filePath });

    try {
        await store.initialize();

        await test('Creates account', async () => {
            const account = await store.createAccount(
                'iris_test',
                '$argon2id$test-hash'
            );

            if (account.username !== 'iris_test') {
                throw new Error('Unexpected username');
            }
        });

await test('Does not expose password hash through public lookup', async () => {
    const account = store.getByUsername('iris_test');

    if (!account) {
        throw new Error('Account not found');
    }

    if (Object.hasOwn(account, 'passwordHash')) {
        throw new Error('Password hash exposed');
    }
});

await test('Provides password hash only through credential lookup', async () => {
    const account = store.getCredentialsByUsername('iris_test');

    if (!account || !account.passwordHash.startsWith('$argon2id$')) {
        throw new Error('Credential lookup failed');
    }
});

        await test('Looks up username case-insensitively', async () => {
            const account = store.getByUsername('IRIS_TEST');

            if (!account || account.username !== 'iris_test') {
                throw new Error('Account lookup failed');
            }
        });

        await test('Rejects duplicate accounts', async () => {
            let rejected = false;

            try {
                await store.createAccount(
                    'IRIS_TEST',
                    '$argon2id$another-hash'
                );
            } catch {
                rejected = true;
            }

            if (!rejected) {
                throw new Error('Duplicate account accepted');
            }
        });

        await test('Persists account to disk', async () => {
            const content = await fs.readFile(filePath, 'utf8');
            const parsed = JSON.parse(content);

            if (
                parsed.version !== 1 ||
                parsed.accounts.length !== 1
            ) {
                throw new Error('Unexpected account database');
            }
        });

        await test('Loads account after reinitialization', async () => {
            const restored = new AccountStore({ filePath });
            await restored.initialize();

            const account = restored.getByUsername('iris_test');

            if (!account || account.username !== 'iris_test') {
                throw new Error('Account was not restored');
            }
        });
    } finally {
        await fs.rm(directory, {
            recursive: true,
            force: true
        });
    }

    console.log(`\n[RESULT] Account store tests: ${passed}/${passed + failed}`);
    process.exitCode = failed > 0 ? 1 : 0;
})();
