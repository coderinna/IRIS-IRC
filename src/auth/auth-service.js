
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

        if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
            throw new TypeError('maxAttempts must be a positive integer');
        }

        this.accountStore = accountStore;
        this.passwordService = passwordService;
        this.maxAttempts = maxAttempts;
        this.attempts = new WeakMap();
        this.dummyHashPromise = null;
    }

    async authenticate(client, username, password) {
        if (
            !client ||
            !client.socket ||
            !client.auth
        ) {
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

        client.auth.state = Client.AUTH_STATES.AUTHENTICATING;

        try {
            const account =
                this.accountStore.getCredentialsByUsername(username);

            const passwordHash = account
                ? account.passwordHash
                : await this.getDummyHash();

            const valid = await this.passwordService.verify(
                passwordHash,
                password
            );

            if (
                client.socket.destroyed ||
                client.auth.state !== Client.AUTH_STATES.AUTHENTICATING
            ) {
                return this.failure();
            }

            if (!account || !valid) {
                client.auth.state = Client.AUTH_STATES.UNAUTHENTICATED;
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
            if (
                client.auth.state === Client.AUTH_STATES.AUTHENTICATING
            ) {
                client.auth.state = Client.AUTH_STATES.UNAUTHENTICATED;
            }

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
