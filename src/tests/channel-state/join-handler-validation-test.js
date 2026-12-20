
'use strict';

// src/tests/channel-state/join-handler-validation-test.js

const assert = require('assert');
const crypto = require('crypto');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const handleJoin =
    require('../../s2s/connection/handlers/join');

const {
    encodeJoin
} = require('../../s2s/messages/join');

const {
    HEADER_SIZE
} = require('../../s2s/protocol/frame/frame');

function createTestEnvironment() {
    const networkManager = new NetworkManager();

    const remoteServerId = 'iris-02';

    const connection = {
        manager: {
            networkManager,
            connections: [],
            getLocalChannels() {
                return [];
            }
        },
        remote: {
            serverId: remoteServerId
        },
        state: 'connected',
        socket: {
            destroyed: false,
            destroy() {
                this.destroyed = true;
            }
        }
    };

    const client = networkManager.addClient({
        serverId: remoteServerId,
        clientId: 'client-remote',
        nick: 'RemoteUser',
        user: 'remote',
        host: 'localhost',
        connection
    });

    return {
        networkManager,
        connection,
        client
    };
}

function createJoinFrame({
    clientId = 'client-remote',
    serverId = 'iris-02',
    channel = '#test',
    isOperator = false
} = {}) {
    const encoded = encodeJoin(
        {
            clientId,
            serverId,
            channel,
            isOperator
        },
        crypto.randomBytes(16)
    );

    return {
        messageId: crypto.randomBytes(16),
        payload: encoded.subarray(HEADER_SIZE)
    };
}

// TEST 1: Valid JOIN must be accepted.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    const result = handleJoin(
        connection,
        createJoinFrame()
    );

    assert.strictEqual(result, true);

    const channel = networkManager.getChannel('#test');

    assert.ok(channel);
    assert.ok(channel.clients.has(client));

    console.log('[PASS] Valid JOIN accepted');
    console.log('[PASS] Valid JOIN adds client to channel');
}

// TEST 2: Spoofed JOIN origin must be rejected.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    const result = handleJoin(
        connection,
        createJoinFrame({
            serverId: 'iris-01'
        })
    );

    assert.strictEqual(result, false);
assert.strictEqual(
    networkManager.getChannel('#test'),
    null
);

    assert.strictEqual(client.serverId, 'iris-02');
    assert.strictEqual(connection.socket.destroyed, true);

    console.log('[PASS] Spoofed JOIN origin rejected');
    console.log('[PASS] Spoofed JOIN does not modify channel state');
}

// TEST 3: Unknown client must be rejected.

{
    const {
        networkManager,
        connection
    } = createTestEnvironment();

    const result = handleJoin(
        connection,
        createJoinFrame({
            clientId: 'unknown-client'
        })
    );

    assert.strictEqual(result, false);
assert.strictEqual(
    networkManager.getChannel('#test'),
    null
);

    console.log('[PASS] Unknown JOIN client rejected');
}

// TEST 4: Client belonging to another connection must be rejected.

{
    const {
        networkManager,
        connection
    } = createTestEnvironment();

    const otherConnection = {
        remote: {
            serverId: 'iris-02'
        }
    };

    const otherClient = networkManager.addClient({
        serverId: 'iris-02',
        clientId: 'client-other',
        nick: 'OtherUser',
        user: 'other',
        host: 'localhost',
        connection: otherConnection
    });

    const result = handleJoin(
        connection,
        createJoinFrame({
            clientId: 'client-other'
        })
    );

    assert.strictEqual(result, false);
assert.strictEqual(
    networkManager.getChannel('#test'),
    null
);
    assert.strictEqual(otherClient.serverId, 'iris-02');

    console.log('[PASS] Client from another connection rejected');
}

// TEST 5: JOIN operator privilege must be synchronized.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    const result = handleJoin(
        connection,
        createJoinFrame({
            isOperator: true
        })
    );

    assert.strictEqual(result, true);

    const channel = networkManager.getChannel('#test');

    assert.ok(channel.clients.has(client));
    assert.ok(channel.operators.has(client));

    console.log('[PASS] JOIN operator privilege synchronized');
}

// TEST 6: JOIN must be forwarded to other connected peers.

{
    const {
        connection
    } = createTestEnvironment();

    let forwardedFrame = null;
    let forwardedMessageId = null;

    const nextConnection = {
        state: 'connected',
        remote: {
            serverId: 'iris-03'
        },
        nextSendSequence() {
            return 1n;
        },
        sendTrackedFrame(frame, messageId) {
            forwardedFrame = frame;
            forwardedMessageId = messageId;
        }
    };

    connection.manager.connections = [
        connection,
        nextConnection
    ];

    const result = handleJoin(
        connection,
        createJoinFrame()
    );

    assert.strictEqual(result, true);
    assert.ok(forwardedFrame);
    assert.ok(forwardedMessageId);

    console.log('[PASS] JOIN forwarded to connected peer');
}

// TEST 7: Incoming connection must not receive its own JOIN.

{
    const {
        connection
    } = createTestEnvironment();

    let incomingSendCount = 0;

    connection.nextSendSequence = function () {
        return 1n;
    };

    connection.sendTrackedFrame = function () {
        incomingSendCount++;
    };

    connection.manager.connections = [
        connection
    ];

    const result = handleJoin(
        connection,
        createJoinFrame()
    );

    assert.strictEqual(result, true);
    assert.strictEqual(incomingSendCount, 0);

    console.log('[PASS] JOIN not forwarded back to sender');
}

console.log(
    '[IRIS TEST] JOIN HANDLER VALIDATION: ALL PASS'
);
