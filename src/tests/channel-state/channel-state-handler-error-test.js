
const assert = require('assert');
const crypto = require('crypto');

const NetworkManager = require('../../s2s/network-manager/network-manager');

const handleChannelState =
    require('../../s2s/connection/handlers/channel-state');

const {
    encodeChannelState
} = require('../../s2s/messages/channel-state');

const {
    HEADER_SIZE
} = require('../../s2s/protocol/frame/frame');

function createTestEnvironment() {
    const networkManager = new NetworkManager();

    const serverId = 'iris-01';
    const clientId = 'client-existing';

    const channel = networkManager.addChannel({
        name: '#test',
        topic: 'Original topic',
        ownerServerId: serverId
    });

    const existingClient = networkManager.addClient({
        serverId,
        clientId,
        nick: 'ExistingUser',
        user: 'existing',
        host: 'localhost'
    });

    networkManager.addClientToChannel(
        '#test',
        existingClient
    );

    const connection = {
        manager: { networkManager },
        remote: { serverId: 'iris-02' }
    };

    return {
        networkManager,
        existingClient,
        connection
    };
}

function processChannelState(connection, data) {
    const encoded = encodeChannelState(
        data,
        crypto.randomBytes(16)
    );

    const frame = {
        payload: encoded.subarray(HEADER_SIZE)
    };

    return handleChannelState(
        connection,
        frame
    );
}

function assertOriginalChannelPreserved(
    networkManager,
    existingClient
) {
    const channel = networkManager.getChannel('#test');

    assert.ok(channel, 'Expected original channel to exist');

    assert.strictEqual(
        channel.topic,
        'Original topic'
    );

    assert.strictEqual(
        channel.ownerServerId,
        'iris-01'
    );

    assert.strictEqual(
        channel.clients.size,
        1
    );

    assert.ok(
        channel.clients.has(existingClient)
    );
}

function createBaseState() {
    return {
        channel: '#test',
        topic: 'Modified topic',
        ownerServerId: 'iris-02',
        servers: ['iris-02'],
        members: [
            {
                serverId: 'iris-02',
                clientId: 'client-remote',
                nick: 'RemoteUser'
            }
        ],
        state: {
            state: 'active',
            modes: ['i'],
            operators: []
        }
    };
}

// TEST 1: Unknown channel member must be rejected.

{
    const {
        networkManager,
        existingClient,
        connection
    } = createTestEnvironment();

    const data = createBaseState();

    data.members[0].clientId = 'unknown-client';

    const result = processChannelState(
        connection,
        data
    );

    assert.strictEqual(result, false);

    assertOriginalChannelPreserved(
        networkManager,
        existingClient
    );

    console.log('[PASS] Unknown CHANNEL_STATE member rejected');
    console.log('[PASS] Existing channel preserved after unknown member');
}

// TEST 2: Operators field must be an array.

{
    const {
        networkManager,
        existingClient
    } = createTestEnvironment();

    const data = createBaseState();

    data.state.operators = {
        clientId: 'client-remote',
        serverId: 'iris-02'
    };

    assert.throws(
        () => {
            encodeChannelState(
                data,
                crypto.randomBytes(16)
            );
        },
        /CHANNEL_STATE operators must be an array/
    );

    assertOriginalChannelPreserved(
        networkManager,
        existingClient
    );

    console.log('[PASS] Invalid operators field rejected');
    console.log('[PASS] Existing channel preserved after invalid operators');
}

// TEST 3: Operator must be a member of the channel.

{
    const {
        networkManager,
        existingClient,
        connection
    } = createTestEnvironment();

    const channel = networkManager.getChannel('#test');
    const originalTopic = channel.topic;
    const originalMembers = [...channel.clients];

    // Register the member referenced by the incoming snapshot.
    networkManager.addClient({
        serverId: 'iris-02',
        clientId: 'client-remote',
        nick: 'RemoteUser',
        user: 'remote',
        host: 'localhost'
    });

    // Register an existing client that is NOT a channel member
    // in the incoming snapshot.
    networkManager.addClient({
        serverId: 'iris-02',
        clientId: 'client-not-member',
        nick: 'NotMember',
        user: 'outsider',
        host: 'localhost'
    });

    const data = createBaseState();

    data.state.operators = [
        {
            clientId: 'client-not-member',
            serverId: 'iris-02'
        }
    ];

    const result = processChannelState(
        connection,
        data
    );

    assert.strictEqual(result, false);

    console.log('[PASS] Non-member operator rejected');

    const preservedChannel = networkManager.getChannel('#test');

    assert.strictEqual(preservedChannel, channel);
    assert.strictEqual(preservedChannel.topic, originalTopic);
    assert.strictEqual(preservedChannel.clients.size, originalMembers.length);

    for (const member of originalMembers) {
        assert.ok(preservedChannel.clients.has(member));
    }

    assert.ok(preservedChannel.clients.has(existingClient));

    console.log('[PASS] Existing channel preserved after invalid operator');
}

// TEST 4: Valid CHANNEL_STATE replaces actual channel membership.

{
    const {
        networkManager,
        existingClient,
        connection
    } = createTestEnvironment();

    const oldChannel = networkManager.getChannel('#test');

    // Register the remote member included in the incoming snapshot.
    const remoteClient = networkManager.addClient({
        serverId: 'iris-02',
        clientId: 'client-remote',
        nick: 'RemoteUser',
        user: 'remote',
        host: 'localhost'
    });

    const data = createBaseState();

    data.state = {
        state: 'active',
        modes: ['i'],
        operators: [],
        voiced: []
    };

    const result = processChannelState(
        connection,
        data
    );

    assert.strictEqual(result, true);

    console.log('[PASS] Valid CHANNEL_STATE accepted');

    const updatedChannel = networkManager.getChannel('#test');

    // Existing channel object must be preserved.
    assert.strictEqual(updatedChannel, oldChannel);

    console.log('[PASS] Existing channel object preserved');

    // Verify actual channel.clients membership.
    assert.ok(updatedChannel.clients.has(remoteClient));
    assert.ok(!updatedChannel.clients.has(existingClient));
    assert.strictEqual(updatedChannel.clients.size, 1);

    console.log('[PASS] Channel membership replaced from snapshot');

    // Verify server membership.
    assert.deepStrictEqual(
        [...updatedChannel.servers],
        ['iris-02']
    );

    console.log('[PASS] Channel server membership updated');

    // Verify channel metadata and modes.
    assert.strictEqual(updatedChannel.topic, 'Modified topic');
    assert.strictEqual(updatedChannel.ownerServerId, 'iris-02');
    assert.ok(updatedChannel.modes.has('i'));

    console.log('[PASS] Channel metadata and modes updated');
}


// TEST 5: CHANNEL_STATE commit failure must rollback all channel state.

{
    const {
        networkManager,
        existingClient,
        connection
    } = createTestEnvironment();

    const channel = networkManager.getChannel('#test');

    // Establish a non-trivial original channel state.
    channel.topic = 'Rollback original topic';
    channel.ownerServerId = 'iris-01';
    channel.state = 'active';
    channel.modes = new Set(['n', 't']);
    channel.key = 'original-key';
    channel.limit = 25;
    channel.servers = new Set(['iris-01', 'iris-03']);
    channel.operators = new Set([existingClient]);
    channel.voiced = new Set([existingClient]);

    const originalMembers = [...channel.clients];
    const originalServers = [...channel.servers];
    const originalModes = [...channel.modes];
    const originalOperators = [...channel.operators];
    const originalVoiced = [...channel.voiced];

    const remoteClient = networkManager.addClient({
        serverId: 'iris-02',
        clientId: 'client-remote',
        nick: 'RemoteUser',
        user: 'remote',
        host: 'localhost'
    });

    const data = createBaseState();

    data.topic = 'Should not be committed';
    data.ownerServerId = 'iris-02';
    data.servers = ['iris-02'];

    data.state = {
        state: 'inactive',
        modes: ['i'],
        key: 'new-key',
        limit: 10,
        operators: [
            {
                clientId: 'client-remote',
                serverId: 'iris-02'
            }
        ],
        voiced: [
            {
                clientId: 'client-remote',
                serverId: 'iris-02'
            }
        ]
    };

    // Force a failure after the channel has been modified,
    // at the final NetworkManager update stage.
    let updateCalled = false;

    networkManager.updateChannelState = function () {
        updateCalled = true;
        throw new Error('TEST 5 forced commit failure');
    };

    const result = processChannelState(connection, data);

    assert.strictEqual(result, false);
    assert.strictEqual(updateCalled, true);

    console.log('[PASS] Commit failure triggered');

    const restoredChannel = networkManager.getChannel('#test');

    // The original Channel object must survive.
    assert.strictEqual(restoredChannel, channel);

    console.log('[PASS] Original channel object preserved');

    // Membership must be restored.
    assert.strictEqual(restoredChannel.clients.size, originalMembers.length);

    for (const member of originalMembers) {
        assert.ok(restoredChannel.clients.has(member));
    }

    assert.ok(!restoredChannel.clients.has(remoteClient));

    console.log('[PASS] Channel membership rolled back');

    // Server membership must be restored.
    assert.deepStrictEqual(
        [...restoredChannel.servers].sort(),
        [...originalServers].sort()
    );

    console.log('[PASS] Server membership rolled back');

    // Operator and voice privileges must be restored.
    assert.deepStrictEqual(
        [...restoredChannel.operators],
        originalOperators
    );

    assert.deepStrictEqual(
        [...restoredChannel.voiced],
        originalVoiced
    );

    console.log('[PASS] Operator and voice privileges rolled back');

    // Metadata and channel modes must be restored.
    assert.strictEqual(
        restoredChannel.topic,
        'Rollback original topic'
    );

    assert.strictEqual(
        restoredChannel.ownerServerId,
        'iris-01'
    );

    assert.strictEqual(
        restoredChannel.state,
        'active'
    );

    assert.deepStrictEqual(
        [...restoredChannel.modes],
        originalModes
    );

    assert.strictEqual(restoredChannel.key, 'original-key');
    assert.strictEqual(restoredChannel.limit, 25);

    console.log('[PASS] Channel metadata and modes rolled back');
}


console.log('[IRIS TEST] CHANNEL_STATE HANDLER ERRORS: ALL PASS');
