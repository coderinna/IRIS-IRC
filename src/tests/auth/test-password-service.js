
'use strict';

const PasswordService = require('../../auth/password-service');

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
    const service = new PasswordService();
    const password = 'IRIS-Test-Password-2026';

    const hash = await service.hash(password);

    await test('Creates Argon2id password hash', async () => {
        if (!hash.startsWith('$argon2id$')) {
            throw new Error('Hash is not Argon2id');
        }
    });

    await test('Accepts correct password', async () => {
        if (!(await service.verify(hash, password))) {
            throw new Error('Correct password rejected');
        }
    });

    await test('Rejects incorrect password', async () => {
        if (await service.verify(hash, 'Wrong-Password-2026')) {
            throw new Error('Incorrect password accepted');
        }
    });

    await test('Rejects passwords shorter than 12 characters', async () => {
        let rejected = false;

        try {
            await service.hash('short');
        } catch {
            rejected = true;
        }

        if (!rejected) {
            throw new Error('Short password accepted');
        }
    });

    await test('Rejects invalid password hash safely', async () => {
        if (await service.verify('invalid-hash', password)) {
            throw new Error('Invalid hash accepted');
        }
    });

    console.log(`\n[RESULT] Password service tests: ${passed}/${passed + failed}`);
    process.exitCode = failed > 0 ? 1 : 0;
})();
