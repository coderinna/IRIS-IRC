
'use strict';

const Client = require('../client/client');

const AUTH_ERROR = 'Authentication failed';

class AuthService {
    constructor({
        accountStore,
        passwordService,
        maxAttempts = 5
    }) {
        if (!accountStore || !passwordService) {
            throw new Error(
                'AccountStore and PasswordService are required'
            );
        }

        this.accountStore = accountStore;
        this.passwordService = passwordService;
        this.maxAttempts = maxAttempts;
        this.attempts = new WeakMap();
    }

    async authenticate(client, username, password) {
        if (!client || !client.socket) {
            return this.failure();
        }

        if (client.socket.encrypted !== true) {
            return this.failure();
        }

        if (
            client.registered ||
            client.auth.state !== Client.AUTH_STATES.UNAUTHENTICATED
        ) {
            return this.failure();
        }

        const attemptCount = this.attempts.get(client) || 0;

        if (attemptCount >= this.maxAttempts) {
            return this.failure();
        }

        this.attempts.set(client, attemptCount + 1);

        try {
        const account = this.accountStore.getCredentialsByUsername(username);

            const passwordHash = account
                ? account.passwordHash
                : await this.getDummyHash();

            const valid = await this.passwordService.verify(
                passwordHash,
                password
            );

            if (!account || !valid) {
                return this.failure();
            }

            client.auth.state = Client.AUTH_STATES.AUTHENTICATED;
            client.auth.accountId = account.id;
            client.auth.username = account.username;

            return {
                success: true,
                account: {
                    id: account.id,
                    username: account.username
                }
            };
        } catch {
            return this.failure();
        }
    }

    async getDummyHash() {
        if (!this.dummyHashPromise) {
            this.dummyHashPromise = this.passwordService.hash(
                'IRIS-AUTH-DUMMY-PASSWORD-DO-NOT-USE'
            );
        }

        return this.dummyHashPromise;
    }

    failure() {
        return {
            success: false,
            error: AUTH_ERROR
        };
    }
}

module.exports = AuthService;
