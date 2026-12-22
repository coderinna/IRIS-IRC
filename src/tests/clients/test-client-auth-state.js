'use strict';

const assert = require('node:assert/strict');

const Client = require('../../client/client.js');

const AUTH_STATES = Client.AUTH_STATES;

let passed = 0;
let failed = 0;

function test(name, callback) {
    try {
        callback();
        passed++;
        console.log(`[PASS] ${name}`);
    } catch (error) {
        failed++;
        console.error(`[FAIL] ${name}`);
        console.error(error);
    }
}

function createClient() {
    const socket = {
        write() {
            return true;
        },

        destroy() {}
    };

    return new Client(
        socket,
        null,
        null,
        'iris-local'
    );
}

// --------------------------------------------------
// Initial authentication state
// --------------------------------------------------

test('New client starts unauthenticated', () => {
    const client = createClient();

    assert.equal(
        client.auth.state,
        AUTH_STATES.UNAUTHENTICATED
    );

    assert.equal(client.auth.accountId, null);
    assert.equal(client.auth.username, null);
    assert.equal(client.registered, false);
    assert.equal(client.isGuest, false);
    assert.equal(client.isAuthenticated, false);
});

// --------------------------------------------------
// Guest registration
// --------------------------------------------------

test('Guest registration requires NICK and USER', () => {
    const client = createClient();

    client.nick = 'Guest';

    assert.equal(client.register(), false);
    assert.equal(client.registered, false);
    assert.equal(
        client.auth.state,
        AUTH_STATES.UNAUTHENTICATED
    );
});

test('Guest registration transitions to GUEST', () => {
    const client = createClient();

    client.nick = 'Guest';
    client.user = 'guest';

    assert.equal(client.register(), true);
    assert.equal(client.registered, true);
    assert.equal(client.isGuest, true);
    assert.equal(client.isAuthenticated, false);
    assert.equal(
        client.auth.state,
        AUTH_STATES.GUEST
    );
});

test('Guest cannot register twice', () => {
    const client = createClient();

    client.nick = 'Guest';
    client.user = 'guest';

    assert.equal(client.register(), true);
    assert.equal(client.register(), false);
});

// --------------------------------------------------
// Authentication state
// --------------------------------------------------

test('Authenticated client preserves account identity', () => {
    const client = createClient();

    client.nick = 'Registered';
    client.user = 'registered';

    client.auth.state = AUTH_STATES.AUTHENTICATED;
    client.auth.accountId = 'account-001';
    client.auth.username = 'registered';

    assert.equal(client.register(), true);

    assert.equal(client.isAuthenticated, true);
    assert.equal(client.isGuest, false);
    assert.equal(
        client.auth.accountId,
        'account-001'
    );
    assert.equal(
        client.auth.username,
        'registered'
    );
});

test('Authenticating client cannot register as guest', () => {
    const client = createClient();

    client.nick = 'Pending';
    client.user = 'pending';

    client.auth.state = AUTH_STATES.AUTHENTICATING;

    assert.equal(client.register(), false);
    assert.equal(client.registered, false);
    assert.equal(
        client.auth.state,
        AUTH_STATES.AUTHENTICATING
    );
});

test('Invalid authentication state is rejected', () => {
    const client = createClient();

    client.nick = 'Invalid';
    client.user = 'invalid';

    client.auth.state = 'INVALID';

    assert.equal(client.register(), false);
    assert.equal(client.registered, false);
});

// --------------------------------------------------
// Summary
// --------------------------------------------------

console.log('');

console.log(
    `[RESULT] Client authentication state tests: ${passed}/${passed + failed}`
);

if (failed > 0) {
    process.exitCode = 1;
}