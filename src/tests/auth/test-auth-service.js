
'use strict';

const Client = require('../../client/client');
const AuthService = require('../../auth/auth-service');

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

function createClient({ tls = true, registered = false } = {}) {
    return {
        socket: {
            encrypted: tls
        },
        registered,
        auth: {
            state: Client.AUTH_STATES.UNAUTHENTICATED,
            accountId: null,
            username: null
        }
    };
}

function createService({
    accountExists = true,
    passwordValid = true,
    maxAttempts = 5
} = {}) {
    const account = accountExists
        ? {
            id: 'test-account-id',
            username: 'iris_test',
            passwordHash: '$argon2id$test-hash'
        }
        : null;

const accountStore = {
    getCredentialsByUsername() {
        return account;
    }
};

    const passwordService = {
        async verify(hash, password) {
            return passwordValid && password === 'correct-password';
        },

        async hash() {
            return '$argon2id$dummy-hash';
        }
    };

    return new AuthService({
        accountStore,
        passwordService,
        maxAttempts
    });
}

(async () => {
    await test('Authenticates valid account over TLS', async () => {
        const service = createService();
        const client = createClient();

        const result = await service.authenticate(
            client,
            'iris_test',
            'correct-password'
        );

        if (!result.success) {
            throw new Error('Authentication failed');
        }

        if (
            client.auth.state !== Client.AUTH_STATES.AUTHENTICATED ||
            client.auth.username !== 'iris_test'
        ) {
            throw new Error('Client authentication state not updated');
        }
    });

    await test('Rejects authentication over TCP', async () => {
        const service = createService();
        const client = createClient({ tls: false });

        const result = await service.authenticate(
            client,
            'iris_test',
            'correct-password'
        );

        if (result.success) {
            throw new Error('TCP authentication accepted');
        }
    });

    await test('Rejects incorrect password', async () => {
        const service = createService({ passwordValid: false });
        const client = createClient();

        const result = await service.authenticate(
            client,
            'iris_test',
            'wrong-password'
        );

        if (result.success) {
            throw new Error('Incorrect password accepted');
        }

        if (client.auth.state !== Client.AUTH_STATES.UNAUTHENTICATED) {
            throw new Error('Client state changed after failure');
        }
    });

    await test('Returns generic error for unknown account', async () => {
        const service = createService({ accountExists: false });
        const client = createClient();

        const result = await service.authenticate(
            client,
            'unknown_user',
            'wrong-password'
        );

        if (result.success || result.error !== 'Authentication failed') {
            throw new Error('Unexpected authentication response');
        }
    });

    await test('Rejects authentication after registration', async () => {
        const service = createService();
        const client = createClient({ registered: true });

        const result = await service.authenticate(
            client,
            'iris_test',
            'correct-password'
        );

        if (result.success) {
            throw new Error('Registered client authenticated again');
        }
    });

    await test('Enforces connection attempt limit', async () => {
        const service = createService({
            passwordValid: false,
            maxAttempts: 2
        });

        const client = createClient();

        await service.authenticate(client, 'iris_test', 'wrong-password');
        await service.authenticate(client, 'iris_test', 'wrong-password');

        const result = await service.authenticate(
            client,
            'iris_test',
            'correct-password'
        );

        if (result.success) {
            throw new Error('Attempt limit was not enforced');
        }
    });

    await test('Does not register client during authentication', async () => {
        const service = createService();
        const client = createClient();

        await service.authenticate(
            client,
            'iris_test',
            'correct-password'
        );

        if (client.registered) {
            throw new Error('AUTH registered the IRC client');
        }
    });

    console.log(`\n[RESULT] Auth service tests: ${passed}/${passed + failed}`);
    process.exitCode = failed > 0 ? 1 : 0;
})();
