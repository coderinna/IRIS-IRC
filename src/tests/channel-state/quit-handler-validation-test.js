
'use strict';

// src/tests/channel-state/quit-handler-validation-test.js

const assert = require('assert');
const crypto = require('crypto');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const handleQuit =
    require('../../s2s/connection/handlers/quit');

const {
    encodeQuit,
    decodeQuit
} = require('../../s2s/messages/quit');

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

    // Simuloi paikallisen Client-olion käänteistä kanavaviittausta.
    // S2S:n kautta lisätty remote-client ei luo tätä automaattisesti.
    client.channels = new Set();

    return {
        networkManager,
        connection,
        client
    };
}
function createQuitFrame({
    clientId = 'client-remote',
    serverId = 'iris-02',
    reason = 'Testing QUIT'
} = {}) {
    const messageId = crypto.randomBytes(16);

    const encoded = encodeQuit(
        {
            clientId,
            serverId,
            reason
        },
        messageId
    );

    return {
        messageId,
        payload: encoded.subarray(HEADER_SIZE)
    };
}

function addChannel(
    networkManager,
    client,
    channelName
) {
    networkManager.addClientToChannel(
        channelName,
        client
    );

    return networkManager.getChannel(channelName);
}

// TEST 1: Valid QUIT must be accepted and remove the client.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    addChannel(networkManager, client, '#test');

    assert.ok(client.channels.size > 0);

    const result = handleQuit(
        connection,
        createQuitFrame()
    );

    assert.strictEqual(result, true);
    assert.strictEqual(
        networkManager.getClient(
            'iris-02',
            'client-remote'
        ),
        null
    );

    console.log('[PASS] Valid QUIT accepted');
    console.log('[PASS] QUIT removes client from registry');
}

// TEST 2: QUIT must remove the client from every channel.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    const channelA = addChannel(
        networkManager,
        client,
        '#test-a'
    );

    const channelB = addChannel(
        networkManager,
        client,
        '#test-b'
    );

    assert.ok(channelA.clients.has(client));
    assert.ok(channelB.clients.has(client));

    const result = handleQuit(
        connection,
        createQuitFrame()
    );

    assert.strictEqual(result, true);

    assert.strictEqual(channelA.clients.has(client), false);
    assert.strictEqual(channelB.clients.has(client), false);

    console.log('[PASS] QUIT removes client from all channels');
}

// TEST 3: QUIT must clean reverse channel references.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    const channel = addChannel(
        networkManager,
        client,
        '#test'
    );

    assert.ok(client.channels.has(channel));

    const result = handleQuit(
        connection,
        createQuitFrame()
    );

    assert.strictEqual(result, true);
    assert.strictEqual(client.channels.has(channel), false);

    console.log('[PASS] QUIT removes client channel references');
}

// TEST 4: QUIT must remove operator and voice privileges.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    const channel = addChannel(
        networkManager,
        client,
        '#test'
    );

    channel.addOperator(client);
    channel.addVoice(client);

    const result = handleQuit(
        connection,
        createQuitFrame()
    );

    assert.strictEqual(result, true);
    assert.strictEqual(channel.operators.has(client), false);
    assert.strictEqual(channel.voiced.has(client), false);

    console.log('[PASS] QUIT removes operator and voice privileges');
}

// TEST 5: QUIT must be forwarded to connected peers.

{
    const {
        connection
    } = createTestEnvironment();

    let forwardedFrame = null;
    let forwardedMessageId = null;

    const nextConnection = {
        state: 'connected',
        socket: {
            destroyed: false
        },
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

    const frame = createQuitFrame();

    const result = handleQuit(connection, frame);

    assert.strictEqual(result, true);
    assert.ok(forwardedFrame);
    assert.ok(forwardedMessageId);

    const forwardedQuit = decodeQuit(
        forwardedFrame.subarray(HEADER_SIZE)
    );

    assert.strictEqual(
        forwardedQuit.clientId,
        'client-remote'
    );

    assert.strictEqual(
        forwardedQuit.serverId,
        'iris-02'
    );

    console.log('[PASS] QUIT forwarded to connected peer');
    console.log('[PASS] Original QUIT origin preserved');
}

// TEST 6: Original message ID must be preserved.

{
    const {
        connection
    } = createTestEnvironment();

    let forwardedMessageId = null;

    const nextConnection = {
        state: 'connected',
        socket: {
            destroyed: false
        },
        remote: {
            serverId: 'iris-03'
        },
        nextSendSequence() {
            return 2n;
        },
        sendTrackedFrame(frame, messageId) {
            forwardedMessageId = messageId;
        }
    };

    connection.manager.connections = [
        connection,
        nextConnection
    ];

    const frame = createQuitFrame();

    const result = handleQuit(connection, frame);

    assert.strictEqual(result, true);
    assert.deepStrictEqual(
        forwardedMessageId,
        frame.messageId
    );

    console.log('[PASS] Original QUIT message ID preserved');
}

// TEST 7: QUIT must not be forwarded back to sender.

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

    const result = handleQuit(
        connection,
        createQuitFrame()
    );

    assert.strictEqual(result, true);
    assert.strictEqual(incomingSendCount, 0);

    console.log('[PASS] QUIT not forwarded back to sender');
}

// TEST 8: Spoofed origin must be rejected.

{
    const {
        networkManager,
        connection,
        client
    } = createTestEnvironment();

    addChannel(networkManager, client, '#test');

    const result = handleQuit(
        connection,
        createQuitFrame({
            serverId: 'iris-01'
        })
    );

    assert.strictEqual(result, false);
    assert.strictEqual(
        networkManager.getClient(
            'iris-02',
            'client-remote'
        ),
        client
    );

    assert.strictEqual(
        networkManager.getChannel('#test').clients.has(client),
        true
    );

    assert.strictEqual(connection.socket.destroyed, true);

    console.log('[PASS] Spoofed QUIT origin rejected');
    console.log('[PASS] Spoofed QUIT does not modify state');
}

// TEST 9: Unknown client must be rejected.

{
    const {
        networkManager,
        connection
    } = createTestEnvironment();

    const result = handleQuit(
        connection,
        createQuitFrame({
            clientId: 'unknown-client'
        })
    );

    assert.strictEqual(result, false);
    assert.strictEqual(connection.socket.destroyed, true);

    console.log('[PASS] Unknown QUIT client rejected');
}

// TEST 10: Client belonging to another connection must be rejected.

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

    const result = handleQuit(
        connection,
        createQuitFrame({
            clientId: 'client-other'
        })
    );

    assert.strictEqual(result, false);

    assert.strictEqual(
        networkManager.getClient(
            'iris-02',
            'client-other'
        ),
        otherClient
    );

    console.log('[PASS] QUIT from another connection rejected');
}

// TEST 11: Original server identity must be accepted across multihop.

{
    const networkManager = new NetworkManager();

    const incomingConnection = {
        manager: {
            networkManager,
            connections: [],
            getLocalChannels() {
                return [];
            }
        },
        remote: {
            serverId: 'iris-02'
        },
        state: 'connected',
        socket: {
            destroyed: false,
            destroy() {
                this.destroyed = true;
            }
        }
    };

    // The client originated on iris-01 but was registered
    // through the direct connection to iris-02.
    const client = networkManager.addClient({
        serverId: 'iris-01',
        clientId: 'client-origin',
        nick: 'OriginUser',
        user: 'origin',
        host: 'localhost',
        connection: incomingConnection
    });

    const result = handleQuit(
        incomingConnection,
        createQuitFrame({
            clientId: 'client-origin',
            serverId: 'iris-01'
        })
    );

    assert.strictEqual(result, true);

    assert.strictEqual(
        networkManager.getClient(
            'iris-01',
            'client-origin'
        ),
        null
    );

    assert.strictEqual(
        incomingConnection.socket.destroyed,
        false
    );

    console.log('[PASS] Multihop QUIT origin accepted');
}

console.log(
    '[IRIS TEST] QUIT HANDLER VALIDATION: ALL PASS'
);
