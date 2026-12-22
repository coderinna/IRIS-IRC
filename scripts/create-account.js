
'use strict';

const readline = require('readline');
const PasswordService = require('../src/auth/password-service');
const AccountStore = require('../src/auth/account-store');

function readHidden(prompt) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        return Promise.reject(
            new Error('Account creation requires an interactive terminal')
        );
    }

    return new Promise((resolve, reject) => {
        const stdin = process.stdin;
        let value = '';

        function cleanup() {
            stdin.removeListener('data', onData);
            stdin.setRawMode(false);
            stdin.pause();
            process.stdout.write('\n');
        }

        function onData(data) {
            for (const character of data.toString('utf8')) {
                if (character === '\u0003') {
                    cleanup();
                    reject(new Error('Cancelled'));
                    return;
                }

                if (character === '\r' || character === '\n') {
                    cleanup();
                    resolve(value);
                    return;
                }

                if (character === '\u007f' || character === '\b') {
                    value = value.slice(0, -1);
                    continue;
                }

                if (character >= ' ') {
                    value += character;
                }
            }
        }

        process.stdout.write(prompt);
        stdin.setRawMode(true);
        stdin.resume();
        stdin.setEncoding('utf8');
        stdin.on('data', onData);
    });
}

async function main() {
    const username = process.argv[2];

    if (!username) {
        throw new Error(
            'Usage: node scripts/create-account.js <username>'
        );
    }

    const accountStore = new AccountStore();
    const passwordService = new PasswordService();

    await accountStore.initialize();

    if (accountStore.getByUsername(username)) {
        throw new Error('Account already exists');
    }

    const password = await readHidden('Password: ');
    const confirmation = await readHidden('Confirm password: ');

    if (password !== confirmation) {
        throw new Error('Passwords do not match');
    }

    passwordService.validatePassword(password);

    const passwordHash = await passwordService.hash(password);

    const account = await accountStore.createAccount(
        username,
        passwordHash
    );

    console.log(`Account created: ${account.username}`);
    console.log(`Account ID: ${account.id}`);
}

main().catch(error => {
    console.error(`Account creation failed: ${error.message}`);
    process.exitCode = 1;
});
