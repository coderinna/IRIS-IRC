
'use strict';

const argon2 = require('argon2');

const ARGON2_OPTIONS = Object.freeze({
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
});

class PasswordService {
    async hash(password) {
        this.validatePassword(password);

        return argon2.hash(password, ARGON2_OPTIONS);
    }

    async verify(passwordHash, password) {
        if (
            typeof passwordHash !== 'string' ||
            typeof password !== 'string'
        ) {
            return false;
        }

        try {
            return await argon2.verify(passwordHash, password);
        } catch {
            return false;
        }
    }

    validatePassword(password) {
        if (typeof password !== 'string') {
            throw new TypeError('Password must be a string');
        }

        if (password.length < 12) {
            throw new Error(
                'Password must contain at least 12 characters'
            );
        }

        if (Buffer.byteLength(password, 'utf8') > 1024) {
            throw new Error('Password is too long');
        }
    }
}

module.exports = PasswordService;
