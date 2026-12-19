
'use strict';

const assert = require('node:assert/strict');

const NetworkManager =
    require('../s2s/network-manager/network-manager.js');

const NetworkState =
    require('../s2s/network/state.js');

const { STATES } =
    require('../s2s/connection/states.js');

const registerRemoteServer =
    require('../s2s/manager/server/registerRemoteServer.js');

const registerIntroducedServer =
    require('../s2s/manager/server/registerIntroducedServer.js');

const unregisterRemoteServer =
    require('../s2s/manager/server/unregisterRemoteServer.js');

const getRoute =
    require('../s2s/network/routing/routes/get-route.js');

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

function createConnection(serverId, options = {}) {
    return {
        remote: {
            serverId,
            serverName: serverId,
            serverRole: 'server'
        },
        state: options.state || STATES.CONNECTED,
        socket: {
            destroyed: options.destroyed || false
        }
    };
}

function createManager() {
    const networkManager = new NetworkManager();
    const networkState = new NetworkState('iris-01');

    return {
        serverId: 'iris-01',
        networkManager,
        networkState,
        propagateServer() {}
    };
}

function route(manager, serverId) {
    return getRoute(
        { manager },
        serverId
    );
}

// --------------------------------------------------
// TEST 1: Direct server registration
// --------------------------------------------------

const manager = createManager();

const oldConnection =
    createConnection('iris-02');

test('Direct server registers in both registries', () => {
    assert.equal(
        registerRemoteServer(manager, oldConnection),
        true
    );

    assert.equal(
        manager.networkManager.getServer('iris-02').connection,
        oldConnection
    );

    assert.equal(
        manager.networkState.getServer('iris-02').connection,
        oldConnection
    );

    assert.equal(
        route(manager, 'iris-02'),
        oldConnection
    );
});

// --------------------------------------------------
// TEST 2: Disconnect
// --------------------------------------------------

test('Disconnect clears both connection references', () => {
    assert.equal(
        unregisterRemoteServer(manager, oldConnection),
        true
    );

    assert.equal(
        manager.networkManager.getServer('iris-02').connection,
        null
    );

    assert.equal(
        manager.networkState.getServer('iris-02').connection,
        null
    );

    assert.equal(
        manager.networkState.hasServer('iris-02'),
        true
    );

    assert.equal(
        route(manager, 'iris-02'),
        null
    );
});

// --------------------------------------------------
// TEST 3: Reconnect
// --------------------------------------------------

const newConnection =
    createConnection('iris-02');

test('Reconnect updates both registries', () => {
    assert.equal(
        registerRemoteServer(manager, newConnection),
        true
    );

    assert.equal(
        manager.networkManager.getServer('iris-02').connection,
        newConnection
    );

    assert.equal(
        manager.networkState.getServer('iris-02').connection,
        newConnection
    );

    assert.equal(
        route(manager, 'iris-02'),
        newConnection
    );
});

// --------------------------------------------------
// TEST 4: Late close from old connection
// --------------------------------------------------

test('Late close from old connection cannot clear new connection', () => {
    assert.equal(
        unregisterRemoteServer(manager, oldConnection),
        false
    );

    assert.equal(
        manager.networkManager.getServer('iris-02').connection,
        newConnection
    );

    assert.equal(
        manager.networkState.getServer('iris-02').connection,
        newConnection
    );

    assert.equal(
        route(manager, 'iris-02'),
        newConnection
    );
});

// --------------------------------------------------
// TEST 5: Introduced server registration
// --------------------------------------------------

const introducedServer = {
    serverId: 'iris-03',
    serverName: 'iris-03',
    serverRole: 'server',
    parentServerId: 'iris-02',
    hopCount: 2
};

test('Introduced server registers with parent connection', () => {
    assert.equal(
        registerIntroducedServer(
            manager,
            newConnection,
            introducedServer
        ),
        true
    );

    assert.equal(
        manager.networkManager.getServer('iris-03').connection,
        newConnection
    );

    assert.equal(
        manager.networkState.getServer('iris-03').connection,
        newConnection
    );

    assert.equal(
        route(manager, 'iris-03'),
        newConnection
    );
});

// --------------------------------------------------
// TEST 6: Parent disconnect and indirect route
// --------------------------------------------------

test('Parent disconnect disables indirect route', () => {
    assert.equal(
        unregisterRemoteServer(manager, newConnection),
        true
    );

    assert.equal(
        route(manager, 'iris-02'),
        null
    );

    assert.equal(
        route(manager, 'iris-03'),
        null
    );
});

// --------------------------------------------------
// TEST 7: Parent reconnect and indirect route
// --------------------------------------------------

const recoveredConnection =
    createConnection('iris-02');

test('Parent reconnect restores indirect route', () => {
    assert.equal(
        registerRemoteServer(manager, recoveredConnection),
        true
    );

    assert.equal(
        route(manager, 'iris-02'),
        recoveredConnection
    );

    assert.equal(
        route(manager, 'iris-03'),
        recoveredConnection
    );
});

// --------------------------------------------------
// TEST 8: Closed connection is never returned
// --------------------------------------------------

test('Routing rejects destroyed sockets', () => {
    const closedConnection =
        createConnection('iris-04', {
            destroyed: true
        });

    manager.networkManager.addServer({
        serverId: 'iris-04',
        parentServerId: 'iris-01',
        hopCount: 1
    });

    manager.networkManager.setConnection(
        'iris-04',
        closedConnection
    );

    manager.networkState.addServer({
        serverId: 'iris-04',
        parentServerId: 'iris-01',
        hopCount: 1,
        connection: closedConnection
    });

    assert.equal(
        route(manager, 'iris-04'),
        null
    );
});

console.log('');
console.log(
    `[IRIS TEST] NETWORK STATE RECONNECT: ${passed}/8 PASS`
);

if (passed !== 8) {
    process.exitCode = 1;
}

// --------------------------------------------------
// TEST 9: Introduced server reconnect updates topology
// --------------------------------------------------

const alternateParentConnection =
    createConnection('iris-04');

test('Introduced server reconnect updates parent and hopCount', () => {
    assert.equal(
        registerRemoteServer(manager, alternateParentConnection),
        true
    );

    const reconnectedServer = {
        serverId: 'iris-03',
        serverName: 'iris-03',
        serverRole: 'server',
        parentServerId: 'iris-04',
        hopCount: 2
    };

    assert.equal(
        registerIntroducedServer(
            manager,
            alternateParentConnection,
            reconnectedServer
        ),
        true
    );

    const networkEntry =
        manager.networkManager.getServer('iris-03');

    const stateEntry =
        manager.networkState.getServer('iris-03');

    assert.equal(networkEntry.parentServerId, 'iris-04');
    assert.equal(stateEntry.parentServerId, 'iris-04');

    assert.equal(networkEntry.hopCount, 2);
    assert.equal(stateEntry.hopCount, 2);

    assert.equal(networkEntry.connection, alternateParentConnection);
    assert.equal(stateEntry.connection, alternateParentConnection);
});

// --------------------------------------------------
// TEST 10: Invalid hopCount
// --------------------------------------------------

test('Introduced server rejects invalid hopCount', () => {
    const invalidServer = {
        serverId: 'iris-05',
        serverName: 'iris-05',
        serverRole: 'server',
        parentServerId: 'iris-04',
        hopCount: 5
    };

    assert.equal(
        registerIntroducedServer(
            manager,
            alternateParentConnection,
            invalidServer
        ),
        false
    );

    assert.equal(
        manager.networkState.hasServer('iris-05'),
        false
    );
});

// --------------------------------------------------
// TEST 11: Unknown parent
// --------------------------------------------------

test('Introduced server rejects unknown parent', () => {
    const unknownParentConnection =
        createConnection('iris-99');

    const invalidServer = {
        serverId: 'iris-06',
        serverName: 'iris-06',
        serverRole: 'server',
        parentServerId: 'iris-99',
        hopCount: 2
    };

    assert.equal(
        registerIntroducedServer(
            manager,
            unknownParentConnection,
            invalidServer
        ),
        false
    );

    assert.equal(
        manager.networkState.hasServer('iris-06'),
        false
    );
});

// --------------------------------------------------
// TEST 12: Stale NetworkState connection
// --------------------------------------------------

test('Stale connection in NetworkState does not block reconnect', () => {
    const staleConnection =
        createConnection('iris-07', {
            state: STATES.CONNECTED,
            destroyed: true
        });

    manager.networkManager.addServer({
        serverId: 'iris-07',
        parentServerId: 'iris-01',
        hopCount: 1
    });

    manager.networkState.addServer({
        serverId: 'iris-07',
        parentServerId: 'iris-01',
        hopCount: 1,
        connection: staleConnection
    });

    const replacement =
        createConnection('iris-07');

    assert.equal(
        registerRemoteServer(manager, replacement),
        true
    );

    assert.equal(
        manager.networkState.getServer('iris-07').connection,
        replacement
    );
});

// --------------------------------------------------
// TEST 13: Active collision in NetworkState
// --------------------------------------------------

test('Active connection in NetworkState prevents collision', () => {
    const activeConnection =
        createConnection('iris-08');

    manager.networkManager.addServer({
        serverId: 'iris-08',
        parentServerId: 'iris-01',
        hopCount: 1
    });

    manager.networkState.addServer({
        serverId: 'iris-08',
        parentServerId: 'iris-01',
        hopCount: 1,
        connection: activeConnection
    });

    const competingConnection =
        createConnection('iris-08');

    assert.equal(
        registerRemoteServer(manager, competingConnection),
        false
    );

    assert.equal(
        manager.networkState.getServer('iris-08').connection,
        activeConnection
    );
});

// --------------------------------------------------
// TEST 14: Active collision in NetworkManager
// --------------------------------------------------

test('Active connection in NetworkManager prevents collision', () => {
    const activeConnection =
        createConnection('iris-09');

    manager.networkManager.addServer({
        serverId: 'iris-09',
        parentServerId: 'iris-01',
        hopCount: 1
    });

    manager.networkManager.setConnection(
        'iris-09',
        activeConnection
    );

    manager.networkState.addServer({
        serverId: 'iris-09',
        parentServerId: 'iris-01',
        hopCount: 1,
        connection: null
    });

    const competingConnection =
        createConnection('iris-09');

    assert.equal(
        registerRemoteServer(manager, competingConnection),
        false
    );

    assert.equal(
        manager.networkManager.getServer('iris-09').connection,
        activeConnection
    );
});


console.log(
    `[IRIS TEST] NETWORK STATE RECONNECT: ${passed}/14 PASS`
);

if (passed !== 14) {
    process.exitCode = 1;
}