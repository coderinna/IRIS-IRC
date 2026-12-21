
'use strict';

const assert = require('assert');
const crypto = require('crypto');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const handlePart =
    require('../../s2s/connection/handlers/part');

const handleChannelRemove =
    require('../../s2s/connection/handlers/channel-remove');

const {
    encodePart
} = require('../../s2s/messages/part');

const {
    encodeChannelRemove
} = require('../../s2s/messages/channel-remove');

const {
    HEADER_SIZE
} = require('../../s2s/protocol/frame/frame');

const CHANNEL_NAME = '#three-server-remove-test';

const SERVER_IDS = [
    'iris-01',
    'iris-02',
    'iris-03'
];

function createClient(serverId, clientId, nick) {
    return {
        serverId,
        clientId,
        id: clientId,
        nick,
        user: nick.toLowerCase(),
        host: 'localhost',
        channels: new Set(),
        connection: null
    };
}

function createNode(serverId) {
    return {
        serverId,
        networkManager: new NetworkManager(),
        connections: [],
        getLocalChannels() {
            return [];
        }
    };
}

function createConnection(localManager, remoteManager) {
    return {
        state: 'connected',
        manager: localManager,
        remote: {
            serverId: remoteManager.serverId
        },
        socket: {
            destroyed: false,
            destroy() {
                this.destroyed = true;
            }
        },
        sent: [],
        sequence: 0n,

        nextSendSequence() {
            this.sequence += 1n;
            return this.sequence;
        },

        sendTrackedFrame(frame, messageId) {
            this.sent.push({
                frame,
                messageId: Buffer.from(messageId)
            });

            return true;
        }
    };
}

function connectNodes(a, b) {
    const aToB = createConnection(a, b);
    const bToA = createConnection(b, a);

    a.connections.push(aToB);
    b.connections.push(bToA);

    return {
        aToB,
        bToA
    };
}

function registerClients(nodes, clients) {
    for (const node of nodes) {
        for (const client of clients) {
            const registered = node.networkManager.addClient({
                ...client,
                channels: new Set(),
                connection: null
            });

            assert(
                registered,
                `${node.serverId}: client registration failed: ${client.nick}`
            );
        }
    }
}

function createPartFrame(client, messageId) {
    const encoded = encodePart(
        {
            clientId: client.clientId,
            channel: CHANNEL_NAME,
            reason: 'Lifecycle test',
            serverId: client.serverId
        },
        messageId,
        1n
    );

    return {
        payload: encoded.subarray(HEADER_SIZE),
        messageId
    };
}

function deliverPart(connection, client, messageId) {
    return handlePart(
        connection,
        createPartFrame(client, messageId)
    );
}

function createRemoveFrame(messageId) {
    const encoded = encodeChannelRemove(
        {
            channel: CHANNEL_NAME,
            serverId: 'iris-01'
        },
        messageId,
        2n
    );

    return {
        payload: encoded.subarray(HEADER_SIZE),
        messageId
    };
}

function deliverRemove(connection, messageId) {
    return handleChannelRemove(
        connection,
        createRemoveFrame(messageId)
    );
}

function addChannelMember(node, client) {
    const registeredClient = node.networkManager.getClient(
        client.serverId,
        client.clientId
    );

    assert(
        registeredClient,
        `${node.serverId}: missing client ${client.clientId}`
    );

    node.networkManager.addClientToChannel(
        CHANNEL_NAME,
        registeredClient
    );
}

function assertChannelMembers(node, expectedMembers) {
    const channel = node.networkManager.getChannel(CHANNEL_NAME);

    assert(
        channel,
        `${node.serverId}: channel should exist`
    );

    assert.strictEqual(
        channel.clients.size,
        expectedMembers.length,
        `${node.serverId}: unexpected channel member count`
    );

    for (const expected of expectedMembers) {
        const found = [...channel.clients].some(client =>
            client.clientId === expected.clientId &&
            client.serverId === expected.serverId
        );

        assert(
            found,
            `${node.serverId}: missing member ${expected.clientId}`
        );
    }

    assert.strictEqual(
        channel.ownerServerId,
        'iris-01',
        `${node.serverId}: channel owner mismatch`
    );

    return channel;
}

function assertChannelRemoved(node) {
    assert.strictEqual(
        node.networkManager.getChannel(CHANNEL_NAME),
        null,
        `${node.serverId}: channel should be removed`
    );
}

function runTest() {
    console.log(
        '[IRIS TEST] THREE SERVER CHANNEL REMOVE'
    );

    const a = createNode('iris-01');
    const b = createNode('iris-02');
    const c = createNode('iris-03');

    const nodes = [a, b, c];

    const ab = connectNodes(a, b);
    const ac = connectNodes(a, c);
    const bc = connectNodes(b, c);

    const clients = [
        createClient('iris-01', 'client-a', 'Ninni'),
        createClient('iris-02', 'client-b', 'Niinuska'),
        createClient('iris-03', 'client-c', 'Nipukka')
    ];

    registerClients(nodes, clients);

    console.log(
        '[PASS] All clients registered on A, B and C'
    );

    // Muodosta sama kanavatila kaikille kolmelle palvelimelle.
    for (const node of nodes) {
        for (const client of clients) {
            addChannelMember(node, client);
        }
    }

    console.log(
        '[PASS] Channel membership initialized on A, B and C'
    );

    const expectedAll = clients.map(client => ({
        clientId: client.clientId,
        serverId: client.serverId
    }));

    for (const node of nodes) {
        assertChannelMembers(node, expectedAll);
    }

    console.log(
        '[PASS] All nodes have three members and owner iris-01'
    );

    // B:n käyttäjä poistuu.
    const partB = crypto.randomBytes(16);

    const bClientOnA = a.networkManager.getClient(
        'iris-02',
        'client-b'
    );

    const bClientOnB = b.networkManager.getClient(
        'iris-02',
        'client-b'
    );

    const bClientOnC = c.networkManager.getClient(
        'iris-02',
        'client-b'
    );

    // Simuloidaan autentikoitua B-yhteyttä A:lle ja C:lle.
    const bToA = createConnection(a, b);
    const bToC = createConnection(c, b);

    bClientOnA.connection = bToA;
    bClientOnC.connection = bToC;

    assert.strictEqual(
        deliverPart(bToA, bClientOnA, partB),
        true
    );

    assert.strictEqual(
        deliverPart(bToC, bClientOnC, partB),
        true
    );

    // B:n oma paikallinen PART-päivitys.
    b.networkManager.removeClientFromChannel(
        CHANNEL_NAME,
        bClientOnB
    );

    const expectedAfterPart = [
        {
            clientId: 'client-a',
            serverId: 'iris-01'
        },
        {
            clientId: 'client-c',
            serverId: 'iris-03'
        }
    ];

    for (const node of nodes) {
        assertChannelMembers(node, expectedAfterPart);
    }

    console.log(
        '[PASS] PART removed client-b from all three nodes'
    );

    // Poistetaan A:n ja C:n käyttäjät kaikista solmuista.
    for (const node of nodes) {
        for (const client of clients) {
            if (client.clientId === 'client-b') {
                continue;
            }

            const registered = node.networkManager.getClient(
                client.serverId,
                client.clientId
            );

            node.networkManager.removeClientFromChannel(
                CHANNEL_NAME,
                registered
            );
        }
    }

    for (const node of nodes) {
        assertChannelMembers(node, []);
    }

    console.log(
        '[PASS] Channel is empty on A, B and C'
    );

    // Omistaja A luo CHANNEL_REMOVE-tapahtuman.
    const removeMessageId = crypto.randomBytes(16);

    const removeFrame = createRemoveFrame(removeMessageId);

    // Varmista, että CHANNEL_REMOVE voidaan purkaa.
    const decoded = require(
        '../../s2s/messages/channel-remove'
    ).decodeChannelRemove(removeFrame.payload);

    assert.strictEqual(decoded.channel, CHANNEL_NAME);
    assert.strictEqual(decoded.serverId, 'iris-01');

    console.log(
        '[PASS] CHANNEL_REMOVE payload validated'
    );

    // Omistaja poistaa oman kanavansa.
    assert.strictEqual(
        a.networkManager.removeChannel(CHANNEL_NAME),
        true
    );

    // B ja C vastaanottavat omistajan poiston.
    const aToB = createConnection(b, a);
    const aToC = createConnection(c, a);

    assert.strictEqual(
        deliverRemove(aToB, removeMessageId),
        true
    );

    assert.strictEqual(
        deliverRemove(aToC, removeMessageId),
        true
    );

    for (const node of nodes) {
        assertChannelRemoved(node);
    }

    console.log(
        '[PASS] CHANNEL_REMOVE removed channel on A, B and C'
    );

    // Idempotenssi: sama poisto vastaanotetaan uudelleen.
    assert.strictEqual(
        deliverRemove(aToB, removeMessageId),
        true
    );

    assertChannelRemoved(b);

    console.log(
        '[PASS] Repeated CHANNEL_REMOVE is idempotent'
    );

    // Turvatarkistus: ei-tyhjää kanavaa ei saa poistaa.
    for (const node of nodes) {
        for (const client of clients) {
            addChannelMember(node, client);
        }
    }

    const nonEmptyChannel = b.networkManager.getChannel(
        CHANNEL_NAME
    );

    assert(nonEmptyChannel);
    assert(nonEmptyChannel.clients.size > 0);

    const invalidMessageId = crypto.randomBytes(16);

    const invalidEncoded = encodeChannelRemove(
        {
            channel: CHANNEL_NAME,
            serverId: 'iris-01'
        },
        invalidMessageId,
        3n
    );

    const invalidResult = handleChannelRemove(
        aToB,
        {
            payload: invalidEncoded.subarray(HEADER_SIZE),
            messageId: invalidMessageId
        }
    );

    assert.strictEqual(
        invalidResult,
        false,
        'Non-empty channel removal must be rejected'
    );

    assert(
        b.networkManager.getChannel(CHANNEL_NAME),
        'Non-empty channel must remain'
    );

    console.log(
        '[PASS] Non-empty channel removal rejected'
    );

    console.log(
        '[IRIS TEST] THREE SERVER CHANNEL REMOVE: ALL PASS'
    );
}

try {
    runTest();
} catch (error) {
    console.error('[FAIL]', error.message);
    console.error(error.stack);
    process.exitCode = 1;
}
