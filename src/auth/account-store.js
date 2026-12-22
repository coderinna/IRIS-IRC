
'use strict';

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

class AccountStore {
    constructor({
        filePath = path.resolve(process.cwd(), 'data/accounts.json')
    } = {}) {
        this.filePath = filePath;
        this.accounts = new Map();
        this.initialized = false;
        this.writeQueue = Promise.resolve();
    }

    normalizeUsername(username) {
        if (typeof username !== 'string') {
            throw new TypeError('Username must be a string');
        }

        const normalized = username.trim().toLowerCase();

        if (!/^[a-z0-9_][a-z0-9_.-]{2,31}$/.test(normalized)) {
            throw new Error('Invalid username');
        }

        return normalized;
    }

    async initialize() {
        if (this.initialized) {
            return;
        }

        await fs.mkdir(path.dirname(this.filePath), {
            recursive: true,
            mode: 0o700
        });

        let data;

        try {
            data = await fs.readFile(this.filePath, 'utf8');
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }

            data = null;
        }

        if (data !== null) {
            const parsed = JSON.parse(data);

            if (!Array.isArray(parsed.accounts)) {
                throw new Error('Invalid account database');
            }

            for (const account of parsed.accounts) {
                this.validateAccount(account);

                const key = this.normalizeUsername(account.username);

                if (this.accounts.has(key)) {
                    throw new Error('Duplicate account in database');
                }

                this.accounts.set(key, account);
            }

            await fs.chmod(this.filePath, 0o600);
        }

        this.initialized = true;
    }

    validateAccount(account) {
        if (
            !account ||
            typeof account.id !== 'string' ||
            typeof account.username !== 'string' ||
            typeof account.passwordHash !== 'string' ||
            !account.passwordHash.startsWith('$argon2id$') ||
            typeof account.createdAt !== 'string'
        ) {
            throw new Error('Invalid account record');
        }

        this.normalizeUsername(account.username);
    }

    async createAccount(username, passwordHash) {
        this.ensureInitialized();

        const normalized = this.normalizeUsername(username);

        if (
            typeof passwordHash !== 'string' ||
            !passwordHash.startsWith('$argon2id$')
        ) {
            throw new Error('Invalid password hash');
        }

        if (this.accounts.has(normalized)) {
            throw new Error('Account already exists');
        }

        const account = {
            id: crypto.randomUUID(),
            username: normalized,
            passwordHash,
            createdAt: new Date().toISOString()
        };

        this.accounts.set(normalized, account);

        try {
            await this.persist();
        } catch (error) {
            this.accounts.delete(normalized);
            throw error;
        }

        return this.publicAccount(account);
    }

    getByUsername(username) {
        this.ensureInitialized();

        const normalized = this.normalizeUsername(username);
        const account = this.accounts.get(normalized);

        return account ? this.publicAccount(account) : null;
    }

    getCredentialsByUsername(username) {
        this.ensureInitialized();

        const normalized = this.normalizeUsername(username);
        const account = this.accounts.get(normalized);

        return account ? { ...account } : null;
    }

    publicAccount(account) {
        return {
            id: account.id,
            username: account.username,
            createdAt: account.createdAt
        };
    }

    ensureInitialized() {
        if (!this.initialized) {
            throw new Error('AccountStore is not initialized');
        }
    }

    async persist() {
        const operation = async () => {
            const directory = path.dirname(this.filePath);
            const temporaryPath =
                `${this.filePath}.${crypto.randomUUID()}.tmp`;

            const data = JSON.stringify({
                version: 1,
                accounts: [...this.accounts.values()]
            }, null, 2);

            try {
                await fs.writeFile(temporaryPath, data, {
                    encoding: 'utf8',
                    mode: 0o600,
                    flag: 'wx'
                });

                await fs.rename(temporaryPath, this.filePath);
                await fs.chmod(this.filePath, 0o600);
                await fs.chmod(directory, 0o700);
            } catch (error) {
                await fs.rm(temporaryPath, {
                    force: true
                }).catch(() => {});

                throw error;
            }
        };

        this.writeQueue = this.writeQueue.then(operation);
        return this.writeQueue;
    }
}

module.exports = AccountStore;
