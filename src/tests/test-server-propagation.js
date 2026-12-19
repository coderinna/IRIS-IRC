
'use strict';

const assert = require('node:assert/strict');

const propagateServer =
    require('../s2s/manager/server/propagateServer.js');

const { STATES } =
    require('../s2s/connection/states.js');

let passed = 0;

function test(name, callback) {
    try {
        callback();
        passed++;
        console.log(`[PASS] ${name}`);
    } catch (error) {
        console.error(`[FAIL] ${name}`);
        console.error(error);
        process.exitCode = 1;
    }
}

function createManager(sendResult = true) {
    const calls = [];

    const connection = {
        state: STATES.CONNECTED,
        remote: {
            serverId: 'remote-1'
        },

        sendServer(data, action) {
            calls.push({ data, action });
            return sendResult;
        }
    };

    return {
        manager: {
            serverId: 'local-1',
            connections: new Set([connection])
        },
        connection,
        calls
    };
}

const server = {
    serverId: 'new-server',
    serverName: 'new.example',
    serverVersion: '1.0.0',
    role: 'hub',
    hopCount: 1
};

// --------------------------------------------------
// TEST 1: Successful propagation
// --------------------------------------------------

test('Successful propagation increments count', () => {
    const { manager, calls } = createManager(true);

    const result = propagateServer(manager, server);

    assert.equal(result, 1);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, 'introduce');
});

// --------------------------------------------------
// TEST 2: Failed propagation
// --------------------------------------------------

test('Denied propagation does not increment count', () => {
    const { manager, calls } = createManager(false);

    const result = propagateServer(manager, server);

    assert.equal(result, 0);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, 'introduce');
});

// --------------------------------------------------
// TEST 3: Propagated topology
// --------------------------------------------------

test('Propagation sends correct parent and hopCount', () => {
    const { manager, calls } = createManager(true);

    propagateServer(manager, server);

    assert.equal(calls.length, 1);

    const payload = calls[0].data;

    assert.equal(payload.serverId, 'new-server');
    assert.equal(payload.serverName, 'new.example');
    assert.equal(payload.serverVersion, '1.0.0');
    assert.equal(payload.serverRole, 'hub');

    assert.equal(payload.parentServerId, 'local-1');
    assert.equal(payload.hopCount, 2);
});

// --------------------------------------------------
// TEST 4: Propagation hopCount is receiver-relative
// --------------------------------------------------

test('Propagation uses receiver-relative hopCount', () => {
    const { manager, calls } = createManager(true);

    const remoteServer = {
        ...server,
        serverId: 'deep-server',
        hopCount: 7
    };

    propagateServer(manager, remoteServer);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].data.parentServerId, 'local-1');
    assert.equal(calls[0].data.hopCount, 2);
});

// --------------------------------------------------
// TEST 5: Excluded connection
// --------------------------------------------------

test('Excluded connection does not receive propagation', () => {
    const { manager, connection, calls } = createManager(true);

    const result = propagateServer(
        manager,
        server,
        connection
    );

    assert.equal(result, 0);
    assert.equal(calls.length, 0);
});

// --------------------------------------------------
// TEST 6: Disconnected connection
// --------------------------------------------------

test('Disconnected connection does not receive propagation', () => {
    const { manager, connection, calls } = createManager(true);

    connection.state = STATES.DISCONNECTED;

    const result = propagateServer(manager, server);

    assert.equal(result, 0);
    assert.equal(calls.length, 0);
});

// --------------------------------------------------
// SUMMARY
// --------------------------------------------------

console.log(
    `\n[RESULT] Server propagation tests: ${passed}/6`
);

if (passed !== 6) {
    process.exitCode = 1;
}
