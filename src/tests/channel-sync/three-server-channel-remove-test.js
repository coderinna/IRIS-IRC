
'use strict';
const {
    decodeChannelRemove
} = require('../../s2s/messages/channel-remove');
const assert = require('assert');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const handleInboundPart =
    require('../../s2s/connection/handlers/part');

const handleLocalPart =
    require('../../s2s/manager/handlers/part');

const handleChannelRemove =
    require('../../s2s/connection/handlers/channel-remove');

const {
    HEADER_SIZE
} = require('../../s2s/protocol/frame/frame');

const CHANNEL_NAME = '#three-server-remove-test';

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

// leftToRight: left -> right
// rightToLeft: right -> left
function connectNodes(left, right) {
    const leftToRight = createConnection(left, right);
    const rightToLeft = createConnection(right, left);

    left.connections.push(leftToRight);
    right.connections.push(rightToLeft);

    return {
        leftToRight,
        rightToLeft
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
                `${node.serverId}: registration failed for ${client.clientId}`
            );
        }
    }
}

function addChannelMembers(nodes, clients) {
    for (const node of nodes) {
        for (const client of clients) {
            const registered = node.networkManager.getClient(
                client.serverId,
                client.clientId
            );

            assert(registered);

            node.networkManager.addClientToChannel(
                CHANNEL_NAME,
                registered
            );
        }
    }
}

function bindRemoteClients(node, bindings) {
    for (const binding of bindings) {
        const client = node.networkManager.getClient(
            binding.serverId,
            binding.clientId
        );

        assert(
            client,
            `${node.serverId}: missing client ${binding.clientId}`
        );

        client.connection = binding.connection;
    }
}

function assertChannelMembers(node, expectedClientIds) {
    const channel = node.networkManager.getChannel(CHANNEL_NAME);

    assert(
        channel,
        `${node.serverId}: channel does not exist`
    );

    assert.strictEqual(
        channel.clients.size,
        expectedClientIds.length,
        `${node.serverId}: unexpected member count`
    );

    for (const clientId of expectedClientIds) {
        assert(
            [...channel.clients].some(
                client => client.clientId === clientId
            ),
            `${node.serverId}: missing ${clientId}`
        );
    }

    assert.strictEqual(
        channel.ownerServerId,
        'iris-01',
        `${node.serverId}: incorrect channel owner`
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

function deliverPart(connection, sentFrame) {
    assert(sentFrame);
    assert(Buffer.isBuffer(sentFrame.frame));

    return handleInboundPart(
        connection,
        {
            payload: sentFrame.frame.subarray(HEADER_SIZE),
            messageId: sentFrame.messageId
        }
    );
}

function deliverChannelRemove(connection, sentFrame) {
    assert(sentFrame);
    assert(Buffer.isBuffer(sentFrame.frame));

    return handleChannelRemove(
        connection,
        {
            payload: sentFrame.frame.subarray(HEADER_SIZE),
            messageId: sentFrame.messageId
        }
    );
}

function runTest() {
    console.log(
        '[IRIS TEST] THREE SERVER CHANNEL LIFECYCLE'
    );

    const a = createNode('iris-01');
    const b = createNode('iris-02');
    const c = createNode('iris-03');

    const nodes = [a, b, c];

    // Täysi A-B-C mesh.
    const ab = connectNodes(a, b);
    const ac = connectNodes(a, c);
    const bc = connectNodes(b, c);

    const clients = [
        createClient('iris-01', 'client-a', 'Ninni'),
        createClient('iris-02', 'client-b', 'Niinuska'),
        createClient('iris-03', 'client-c', 'Nipukka')
    ];

    registerClients(nodes, clients);
    addChannelMembers(nodes, clients);

    console.log('[PASS] All clients registered on A, B and C');

    for (const node of nodes) {
        assertChannelMembers(
            node,
            ['client-a', 'client-b', 'client-c']
        );
    }

    console.log('[PASS] Channel initialized on all nodes');

    // Jokainen solmu tuntee etäasiakkaan autentikoidun
    // suoran yhteyden kautta.
    bindRemoteClients(a, [
        {
            serverId: 'iris-02',
            clientId: 'client-b',
            connection: ab.leftToRight
        },
        {
            serverId: 'iris-03',
            clientId: 'client-c',
            connection: ac.leftToRight
        }
    ]);

    bindRemoteClients(b, [
        {
            serverId: 'iris-01',
            clientId: 'client-a',
            connection: ab.rightToLeft
        },
        {
            serverId: 'iris-03',
            clientId: 'client-c',
            connection: bc.leftToRight
        }
    ]);

    bindRemoteClients(c, [
        {
            serverId: 'iris-01',
            clientId: 'client-a',
            connection: ac.rightToLeft
        },
        {
            serverId: 'iris-02',
            clientId: 'client-b',
            connection: bc.rightToLeft
        }
    ]);

    console.log('[PASS] Authenticated peer connections bound');

    console.log('[PASS] Channel owner is iris-01');

    // --------------------------------------------------
    // B: paikallinen PART
    // --------------------------------------------------

    const bClient = b.networkManager.getClient(
        'iris-02',
        'client-b'
    );

    const bChannel = b.networkManager.getChannel(CHANNEL_NAME);

    handleLocalPart(
        b,
        bClient,
        bChannel,
        'Leaving from B'
    );

    assert.strictEqual(
        ab.rightToLeft.sent.length,
        1,
        'B should send PART to A'
    );

    assert.strictEqual(
        bc.leftToRight.sent.length,
        1,
        'B should send PART to C'
    );

    assertChannelMembers(
        b,
        ['client-a', 'client-c']
    );

    console.log('[PASS] B local PART updated its channel');

    // C vastaanottaa B:n suoran PART-viestin.
    assert.strictEqual(
        deliverPart(
            bc.rightToLeft,
            bc.leftToRight.sent[0]
        ),
        true
    );

    assertChannelMembers(
        c,
        ['client-a', 'client-c']
    );

    console.log('[PASS] C processed B PART');

    // A vastaanottaa B:n suoran PART-viestin.
    assert.strictEqual(
        deliverPart(
            ab.leftToRight,
            ab.rightToLeft.sent[0]
        ),
        true
    );

    assertChannelMembers(
        a,
        ['client-a', 'client-c']
    );

    console.log('[PASS] A processed B PART');

  // --------------------------------------------------
// C: paikallinen PART
// --------------------------------------------------

const cClient = c.networkManager.getClient(
    'iris-03',
    'client-c'
);

const cChannel = c.networkManager.getChannel(CHANNEL_NAME);

// Aiemmin vastaanotettujen ja välitettyjen viestien määrä.
const cToABefore = ac.rightToLeft.sent.length;
const cToBBefore = bc.rightToLeft.sent.length;

handleLocalPart(
    c,
    cClient,
    cChannel,
    'Leaving from C'
);

assert.strictEqual(
    ac.rightToLeft.sent.length - cToABefore,
    1,
    'C should send one new PART to A'
);

assert.strictEqual(
    bc.rightToLeft.sent.length - cToBBefore,
    1,
    'C should send one new PART to B'
);

assertChannelMembers(
    c,
    ['client-a']
);

console.log('[PASS] C local PART updated its channel');

// B vastaanottaa C:n uuden PART-viestin.
assert.strictEqual(
    deliverPart(
        bc.leftToRight,
        bc.rightToLeft.sent[cToBBefore]
    ),
    true
);

assertChannelMembers(
    b,
    ['client-a']
);

console.log('[PASS] B processed C PART');

// A vastaanottaa C:n uuden PART-viestin.
assert.strictEqual(
    deliverPart(
        ac.leftToRight,
        ac.rightToLeft.sent[cToABefore]
    ),
    true
);

assertChannelMembers(
    a,
    ['client-a']
);

console.log('[PASS] A processed C PART');

// Kaikkien solmujen tilan pitää olla yhtenevä.
for (const node of nodes) {
    assertChannelMembers(node, ['client-a']);
}

console.log('[PASS] Channel membership converged on A, B and C');

    console.log('[PASS] A processed C PART');

    // Kaikki kolme solmua ovat nyt samassa tilassa:
    // vain omistajasolmun asiakas on kanavalla.
    for (const node of nodes) {
        assertChannelMembers(node, ['client-a']);
    }

    console.log('[PASS] Channel membership converged on A, B and C');

    // --------------------------------------------------
    // A: viimeinen paikallinen PART
    // --------------------------------------------------

    const aClient = a.networkManager.getClient(
        'iris-01',
        'client-a'
    );

    const aChannel = a.networkManager.getChannel(CHANNEL_NAME);

    assert.strictEqual(aChannel.clients.size, 1);

    // Tallenna lähtötilanne, jotta testataan juuri
    // viimeisen PARTin synnyttämät viestit.
    const aToBSentBefore = ab.leftToRight.sent.length;
    const aToCSentBefore = ac.leftToRight.sent.length;

    handleLocalPart(
        a,
        aClient,
        aChannel,
        'Last member leaving'
    );

    assertChannelRemoved(a);

    console.log(
        '[PASS] Final PART automatically removed channel on owner A'
    );

    // A lähettää kummallekin peerille PART + CHANNEL_REMOVE.
    assert.strictEqual(
        ab.leftToRight.sent.length - aToBSentBefore,
        2,
        'A should send PART and CHANNEL_REMOVE to B'
    );

    assert.strictEqual(
        ac.leftToRight.sent.length - aToCSentBefore,
        2,
        'A should send PART and CHANNEL_REMOVE to C'
    );

    const aPartToB = ab.leftToRight.sent[aToBSentBefore];
    const aRemoveToB = ab.leftToRight.sent[aToBSentBefore + 1];

    const aPartToC = ac.leftToRight.sent[aToCSentBefore];
    const aRemoveToC = ac.leftToRight.sent[aToCSentBefore + 1];

    console.log(
        '[PASS] Owner generated PART followed by CHANNEL_REMOVE'
    );

    // --------------------------------------------------
    // B: vastaanota A:n PART ja CHANNEL_REMOVE
    // --------------------------------------------------

    assert.strictEqual(
        deliverPart(ab.rightToLeft, aPartToB),
        true
    );

    assertChannelMembers(b, []);

    console.log('[PASS] B processed final PART');

    assert.strictEqual(
        deliverChannelRemove(ab.rightToLeft, aRemoveToB),
        true
    );

    assertChannelRemoved(b);

    console.log('[PASS] B processed CHANNEL_REMOVE');


// --------------------------------------------------
// B: vastaanota A:n PART ja CHANNEL_REMOVE
// --------------------------------------------------

const bToCSentBefore = bc.leftToRight.sent.length;

assert.strictEqual(
    deliverChannelRemove(ab.rightToLeft, aRemoveToB),
    true
);

assertChannelRemoved(b);

console.log('[PASS] B processed CHANNEL_REMOVE');

// B välittää A:n alkuperäisen poistotapahtuman C:lle.
assert.strictEqual(
    bc.leftToRight.sent.length - bToCSentBefore,
    1,
    'B should relay CHANNEL_REMOVE to C'
);

const forwardedRemoveToC =
    bc.leftToRight.sent[bToCSentBefore];

const forwardedRemoval = decodeChannelRemove(
    forwardedRemoveToC.frame.subarray(HEADER_SIZE)
);

assert.deepStrictEqual(
    forwardedRemoval,
    {
        channel: CHANNEL_NAME,
        serverId: 'iris-01',
        senderServerId: 'iris-02'
    }
);

console.log(
    '[PASS] B relayed CHANNEL_REMOVE with original owner and authenticated sender'
);

// --------------------------------------------------
// C: vastaanota A:n PART ja B:n välittämä CHANNEL_REMOVE
// --------------------------------------------------

assert.strictEqual(
    deliverPart(ac.rightToLeft, aPartToC),
    true
);

assertChannelMembers(c, []);

console.log('[PASS] C processed final PART');

assert.strictEqual(
    deliverChannelRemove(bc.rightToLeft, forwardedRemoveToC),
    true
);

assertChannelRemoved(c);

console.log('[PASS] C processed relayed CHANNEL_REMOVE');

    // --------------------------------------------------
    // Idempotenssi
    // --------------------------------------------------

    assert.strictEqual(
        deliverChannelRemove(ab.rightToLeft, aRemoveToB),
        true
    );

    assertChannelRemoved(b);

    console.log('[PASS] Repeated CHANNEL_REMOVE is idempotent');

    // --------------------------------------------------
    // Lopputila
    // --------------------------------------------------

    for (const node of nodes) {
        assertChannelRemoved(node);
    }

    console.log('[PASS] Channel removed from all three nodes');

    console.log(
        '[IRIS TEST] THREE SERVER CHANNEL LIFECYCLE: ALL PASS'
    );
}

try {
    runTest();
} catch (error) {
    console.error('[FAIL]', error.message);
    console.error(error.stack);
    process.exitCode = 1;
}
