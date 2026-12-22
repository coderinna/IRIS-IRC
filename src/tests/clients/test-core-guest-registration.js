
'use strict';

const assert = require('node:assert/strict');

const Core = require('../../core');
const Client = require('../../client/client.js');
const events = require('../../events');

const SERVER_NAME = 'irc.test.local';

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
    const messages = [];

    const socket = {
        write(data) {
            messages.push(data);
            return true;
        },

        destroy() {}
    };

    const client = new Client(
        socket,
        null,
        null,
        'iris-test'
    );

    return { client, messages };
}

// --------------------------------------------------
// Core guest registration
// --------------------------------------------------

test('Core registers a client as guest', () => {
    const core = new Core(SERVER_NAME);
    const { client } = createClient();

    client.nick = 'Guest';
    client.user = 'guest';

    const result = core.registerClient(client);

    assert.equal(result, true);
    assert.equal(client.registered, true);
    assert.equal(client.auth.state, Client.AUTH_STATES.GUEST);
    assert.equal(client.isGuest, true);
    assert.equal(core.clients.has(client), true);
    assert.equal(core.clients.size, 1);
});

test('Core rejects registration without NICK', () => {
    const core = new Core(SERVER_NAME);
    const { client } = createClient();

    client.user = 'guest';

    const result = core.registerClient(client);

    assert.equal(result, false);
    assert.equal(client.registered, false);
    assert.equal(core.clients.has(client), false);
    assert.equal(core.clients.size, 0);
});

test('Core rejects registration without USER', () => {
    const core = new Core(SERVER_NAME);
    const { client } = createClient();

    client.nick = 'Guest';

    const result = core.registerClient(client);

    assert.equal(result, false);
    assert.equal(client.registered, false);
    assert.equal(core.clients.has(client), false);
    assert.equal(core.clients.size, 0);
});

test('Core sends IRC welcome numerics and MOTD', () => {
    const core = new Core(SERVER_NAME);
    const { client, messages } = createClient();

    client.nick = 'Guest';
    client.user = 'guest';

    assert.equal(core.registerClient(client), true);

    const output = messages.join('');

    for (const numeric of [
        '001',
        '002',
        '003',
        '004',
        '251',
        '252',
        '253',
        '254',
        '255',
        '375',
        '372',
        '376'
    ]) {
        assert.ok(
            output.includes(` ${numeric} Guest `),
            `Missing IRC numeric ${numeric}`
        );
    }

    assert.ok(output.includes('Welcome to Iris IRC'));
    assert.ok(output.includes('Welcome to  I R I S   I R C D'));
    assert.ok(output.includes('End of /MOTD command.'));
});

test('Core emits client:registered exactly once', () => {
    const core = new Core(SERVER_NAME);
    const { client } = createClient();

    let eventCount = 0;
    let emittedClient = null;

    const listener = ({ client: registeredClient }) => {
        eventCount++;
        emittedClient = registeredClient;
    };

    events.on('client:registered', listener);

    try {
        client.nick = 'Guest';
        client.user = 'guest';

        assert.equal(core.registerClient(client), true);
        assert.equal(eventCount, 1);
        assert.equal(emittedClient, client);
    } finally {
        events.removeListener('client:registered', listener);
    }
});

test('Core does not emit registration event for rejected client', () => {
    const core = new Core(SERVER_NAME);
    const { client } = createClient();

    let eventCount = 0;

    const listener = () => {
        eventCount++;
    };

    events.on('client:registered', listener);

    try {
        client.nick = 'Guest';

        assert.equal(core.registerClient(client), false);
        assert.equal(eventCount, 0);
    } finally {
        events.removeListener('client:registered', listener);
    }
});

test('Core rejects duplicate registration', () => {
    const core = new Core(SERVER_NAME);
    const { client } = createClient();

    client.nick = 'Guest';
    client.user = 'guest';

    assert.equal(core.registerClient(client), true);
    assert.equal(core.registerClient(client), false);
    assert.equal(core.clients.size, 1);
});

// --------------------------------------------------
// Summary
// --------------------------------------------------

console.log('');

console.log(
    `[RESULT] Core guest registration tests: ${passed}/${passed + failed}`
);

if (failed > 0) {
    process.exitCode = 1;
}