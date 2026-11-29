const assert = require('assert');
const crypto = require('crypto');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const handleChannelState =
    require('../../s2s/connection/handlers/channel-state');

const {
    encodeChannelState
} = require('../../s2s/messages/channel-state');

const {
    HEADER_SIZE
} = require('../../s2s/protocol/frame/frame');

function createClient(
    serverId,
    clientId,
    nick
) {
    return {
        serverId,
        clientId,
        id: clientId,
        nick,
        user: nick.toLowerCase(),
        host: 'localhost',
        channels: new Set()
    };
}

function sendChannelState(
    connection,
    data
) {
    const encoded = encodeChannelState(
        data,
        crypto.randomBytes(16)
    );

    return handleChannelState(
        connection,
        {
            payload: encoded.subarray(HEADER_SIZE)
        }
    );
}

const networkManager =
    new NetworkManager();

const serverOne = 'iris-01';
const serverTwo = 'iris-02';

const clientOne = networkManager.addClient(
    createClient(
        serverOne,
        'client-01',
        'UserOne'
    )
);

const clientTwo = networkManager.addClient(
    createClient(
        serverTwo,
        'client-02',
        'UserTwo'
    )
);

// --------------------------------------------------
// TEST 1: Initial ownership
// --------------------------------------------------

const channel =
    networkManager.addChannel({
        name: '#ownership',
        topic: 'Ownership test'
    });

networkManager.addClientToChannel(
    '#ownership',
    clientOne
);

assert.strictEqual(
    channel.ownerServerId,
    serverOne
);

console.log(
    '[PASS] Initial channel ownership established'
);

// --------------------------------------------------
// TEST 2: CHANNEL_STATE preserves ownership
// --------------------------------------------------

const connectionOne = {
    manager: { networkManager },
    remote: { serverId: serverOne }
};

const initialState = {
    channel: '#ownership',
    topic: 'Ownership test',
    ownerServerId: serverOne,
    servers: [serverOne],
    members: [
        {
            serverId: serverOne,
            clientId: 'client-01',
            nick: 'UserOne'
        }
    ],
    state: {
        state: 'active',
        modes: [],
        operators: []
    }
};

assert.strictEqual(
    sendChannelState(
        connectionOne,
        initialState
    ),
    true
);

assert.strictEqual(
    channel.ownerServerId,
    serverOne
);

console.log(
    '[PASS] CHANNEL_STATE ownerServerId applied'
);

// --------------------------------------------------
// TEST 3: Ownership changes to another server
// --------------------------------------------------

const connectionTwo = {
    manager: { networkManager },
    remote: { serverId: serverTwo }
};

const changedState = {
    channel: '#ownership',
    topic: 'Ownership test',
    ownerServerId: serverTwo,
    servers: [
        serverOne,
        serverTwo
    ],
    members: [
        {
            serverId: serverOne,
            clientId: 'client-01',
            nick: 'UserOne'
        },
        {
            serverId: serverTwo,
            clientId: 'client-02',
            nick: 'UserTwo'
        }
    ],
    state: {
        state: 'active',
        modes: [],
        operators: []
    }
};

assert.strictEqual(
    sendChannelState(
        connectionTwo,
        changedState
    ),
    true
);

assert.strictEqual(
    channel.ownerServerId,
    serverTwo
);

console.log(
    '[PASS] Channel ownership changed'
);

// --------------------------------------------------
// TEST 4: Changed ownership remains in channel state
// --------------------------------------------------

assert.strictEqual(
    channel.getOwnerServerId(),
    serverTwo
);

assert.strictEqual(
    channel.hasServer(serverTwo),
    true
);

assert.strictEqual(
    channel.clients.size,
    2
);

console.log(
    '[PASS] Updated ownership preserved'
);

console.log(
    '[IRIS TEST] CHANNEL_STATE OWNERSHIP: ALL PASS'
);
