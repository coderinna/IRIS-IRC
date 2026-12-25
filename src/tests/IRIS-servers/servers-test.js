/*

// node src/tests/IRIS-servers/servers-test.js

testit mitä tähän kuulkuuu:

iris-03 kaatuu äkillisesti
- Prosessi tapetaan ilman normaalia yhteyden sulkemista.
- iris-02 tunnistaa yhteyden katkeamisen.
- iris-02 poistaa iris-03:n yhteystiedot ja sen asiakkaat kanavatilasta.

iris-02 kaatuu äkillisesti
- Molemmat naapuripalvelimet havaitsevat yhteyden katkeamisen.
- iris-01 ja iris-03 siivoavat katkenneeseen palvelimeen liittyvän tilan.
- Testataan, ettei verkko väitä yhteyden olevan edelleen aktiivinen.

Yhteys palautuu
- Käynnistetään kaatunut palvelin uudelleen.
- Muodostetaan TCP-S2S-yhteys uudelleen.
- Tarkistetaan tunnistautuminen ja kanavatilan uudelleensynkronointi.

Heartbeat / Ping timeout KESKEN
- Testataan tilanne, jossa palvelin ei enää vastaa heartbeat-viesteihin.
- Varmistetaan, että yhteys suljetaan aikakatkaisun jälkeen.

# Läpäisty
 Recovery 1 + Recovery 2
Recovery 1 – iris-03 kaatuu
- ☑ Crash detection
- ☑ Connection cleanup
- ☑ Server offline
- ☑ Client cleanup
- ☑ Remote registry cleanup
- ☑ Channel cleanup
- ☑ Restart
- ☑ Reconnect
- ☑ Authentication
- ☑ Channel resync
Recovery 2 – iris-02 kaatuu
- ☑ Crash detection molemmissa naapureissa
- ☑ Connection cleanup molemmissa
- ☑ Client cleanup molemmissa
- ☑ Remote registry cleanup molemmissa
- ☑ Channel cleanup molemmissa
- ☑ Restart
- ☑ Reconnect molempiin naapureihin
- ☑ Authentication
- ☑ Channel resync
- ☑ Kaikkien kolmen palvelimen aktiivisen tilan tarkistus

Yhteys palautuu
- iris-03 käynnistettiin uudelleen ja yhdistettiin takaisin iris-02-palvelimeen.
-iris-02 käynnistettiin uudelleen ja yhdistettiin takaisin sekä iris-01- että iris-03-palvelimiin.
 -Molemmissa tapauksissa yhteydet palautuivat, tunnistautuminen onnistui ja kanavatila synkronoitiin uudelleen.

*/


const assert = require('node:assert/strict');
const net = require('node:net');
const { fork } = require('node:child_process');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const S2SManager =
    require('../../s2s/manager/manager');

const Channel =
    require('../../channel');

const {
    S2SConnection,
    STATES
} = require('../../s2s/connection/connection');

const {
    TrustRegistry,
    DEFAULT_NETWORK_POLICY,
    DEFAULT_SERVER_POLICY
} = require('../../s2s/security');

const {
    encodeChannelState
} = require('../../s2s/messages/channel-state');

const handleClient =
    require('../../s2s/manager/handlers/client');

const SERVERS = [
    {
        serverId: 'iris-01',
        clientId: 'ninni-id',
        nick: 'Ninni',
        secret: 'iris-test-secret-01'
    },
    {
        serverId: 'iris-02',
        clientId: 'niinuska-id',
        nick: 'Niinuska',
        secret: 'iris-test-secret-02'
    },
    {
        serverId: 'iris-03',
        clientId: 'nipukka-id',
        nick: 'Nipukka',
        secret: 'iris-test-secret-03'
    }
];

const CHANNEL_NAME = '#server-failure-recovery';
const TIMEOUT = 20000;

function log(message) {
    console.log(`[IRIS TEST] ${message}`);
}

function pass(message) {
    console.log(`[PASS] ${message}`);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitUntil(
    check,
    description,
    timeout = TIMEOUT
) {
    const started = Date.now();

    while (Date.now() - started < timeout) {
        try {
            if (await check()) {
                return;
            }
        } catch {
            // State may be transient while the TCP connection is closing.
        }

        await sleep(50);
    }

    throw new Error(
        `Timeout: ${description}`
    );
}


// ============================================================
// WORKER
// ============================================================

async function runWorker() {
    const serverId = process.argv[3];

    const definition = SERVERS.find(
        server => server.serverId === serverId
    );

    if (!definition) {
        throw new Error(
            `Unknown worker: ${serverId}`
        );
    }

    const networkManager =
        new NetworkManager();

    const trustRegistry =
        new TrustRegistry();

    for (const server of SERVERS) {
        if (server.serverId === serverId) {
            continue;
        }

        trustRegistry.addServer({
            serverId: server.serverId,
            secret: server.secret,
            permissions: {
                connect: true,
                introduce: true,
                route: true,
                sync: true
            }
        });
    }

    const localClient = {
        id: definition.clientId,
        nick: definition.nick,
        user: definition.nick.toLowerCase(),
        host: 'localhost',
        serverId,
        channels: new Set(),
        send() {}
    };

    const localClients =
        new Map([
            [localClient.id, localClient]
        ]);

    const channel =
        new Channel(
            CHANNEL_NAME,
            serverId
        );

    channel.addClient(
        localClient
    );

    const manager =
        new S2SManager({
            serverId,
            serverName: `${serverId}.local`,
            networkManager,

            getLocalClientByNick: nick =>
                [...localClients.values()].find(
                    client => client.nick === nick
                ) || null,

            getLocalClientById: id =>
                localClients.get(id) || null,

            getLocalChannels: () => [channel],

            trustRegistry,

            networkPolicy:
                DEFAULT_NETWORK_POLICY,

            serverPolicy:
                DEFAULT_SERVER_POLICY
        });

    const connectionOptions = {
        serverId,
        serverName: `${serverId}.local`,
        serverVersion: 'IRIS-SERVER-FAILURE-TEST',
        serverRole: 'hub',

        capabilities: [
            'message-id',
            'multiserver',
            'channel-sync'
        ],

        authToken:
            definition.secret,

        manager,
        networkManager,
        trustRegistry,

        networkPolicy:
            manager.networkPolicy,

        serverPolicy:
            manager.serverPolicy
    };

    handleClient(
        manager,
        localClient
    );

    const localEntry =
        networkManager.getClient(
            serverId,
            localClient.id
        );

    if (!localEntry) {
        throw new Error(
            `${serverId}: local client registration failed`
        );
    }

    networkManager.addClientToChannel(
        CHANNEL_NAME,
        localEntry
    );

    const listener =
        net.createServer(
            socket => {
                const connection =
                    new S2SConnection(
                        socket,
                        connectionOptions
                    );

                manager.addConnection(
                    connection
                );

                connection.start();
            }
        );

    await new Promise(
        (resolve, reject) => {
            listener.once(
                'error',
                reject
            );

            listener.listen(
                0,
                '127.0.0.1',
                () => {
                    listener.removeListener(
                        'error',
                        reject
                    );

                    resolve();
                }
            );
        }
    );

    const port =
        listener.address().port;

    function findConnection(
        remoteServerId
    ) {
        return [
            ...manager.connections
        ].find(
            connection =>
                connection.remote.serverId ===
                    remoteServerId &&
                connection.state ===
                    STATES.CONNECTED &&
                !connection.socket.destroyed
        ) || null;
    }

    async function waitForPeer(
        remoteServerId
    ) {
        await waitUntil(
            () =>
                Boolean(
                    findConnection(
                        remoteServerId
                    )
                ),
            `${serverId} connected to ${remoteServerId}`
        );
    }

    async function connectTo(
        remotePort,
        remoteServerId
    ) {
        const socket =
            net.createConnection({
                host: '127.0.0.1',
                port: remotePort
            });

        await new Promise(
            (resolve, reject) => {
                socket.once(
                    'connect',
                    resolve
                );

                socket.once(
                    'error',
                    reject
                );
            }
        );

        const connection =
            new S2SConnection(
                socket,
                connectionOptions
            );

        manager.addConnection(
            connection
        );

        connection.start();

        await waitForPeer(
            remoteServerId
        );

        return true;
    }

 
function seedRemoteClients() {
    for (const server of SERVERS) {
        if (server.serverId === serverId) {
            continue;
        }

        const nextHop =
            serverId === 'iris-02'
                ? server.serverId
                : 'iris-02';

        const connection =
            findConnection(nextHop);

        if (!connection) {
            throw new Error(
                `Missing TCP route from ${serverId} ` +
                `to ${server.serverId}`
            );
        }

        let existing =
            networkManager.getClient(
                server.serverId,
                server.clientId
            );

        if (existing) {
            existing.connection = connection;
        } else {
            existing =
                networkManager.addClient({
                    clientId: server.clientId,
                    serverId: server.serverId,
                    nick: server.nick,
                    user: server.nick.toLowerCase(),
                    host: 'localhost',
                    connection
                });
        }

        const registered =
            manager.remoteClients.get(
                server.serverId,
                server.clientId
            );

        if (registered) {
            manager.remoteClients.update(
                server.serverId,
                server.clientId,
                {
                    nick: server.nick,
                    user: server.nick.toLowerCase(),
                    host: 'localhost',
                    connection
                }
            );
        } else {
            manager.remoteClients.register({
                clientId: server.clientId,
                serverId: server.serverId,
                nick: server.nick,
                user: server.nick.toLowerCase(),
                host: 'localhost',
                connection
            });
        }
    }
}


    function sendChannelState() {
        for (const server of SERVERS) {
            const client =
                networkManager.getClient(
                    server.serverId,
                    server.clientId
                );

            if (!client) {
                throw new Error(
                    `Missing client before CHANNEL_STATE: ` +
                    `${server.serverId}:${server.clientId}`
                );
            }

            networkManager.addClientToChannel(
                CHANNEL_NAME,
                client
            );
        }

        const members =
            SERVERS.map(
                server => ({
                    clientId:
                        server.clientId,

                    nick:
                        server.nick,

                    serverId:
                        server.serverId
                })
            );

        const state =
            channel.getState();

        for (const connection of manager.connections) {
            if (
                connection.state !==
                    STATES.CONNECTED ||
                connection.socket.destroyed
            ) {
                continue;
            }

            const messageId =
                require('node:crypto')
                    .randomBytes(16);

            const sequence =
                connection.nextSendSequence();

            const frame =
                encodeChannelState(
                    {
                        channel:
                            CHANNEL_NAME,

                        topic:
                            channel.getTopic(),

                        state,

                        ownerServerId:
                            'iris-01',

                        servers:
                            SERVERS.map(
                                server =>
                                    server.serverId
                            ),

                        members
                    },

                    messageId,
                    sequence
                );

            connection.sendTrackedFrame(
                frame,
                messageId
            );
        }
    }


function snapshot() {
    const remoteChannel =
        networkManager.getChannel(
            CHANNEL_NAME
        );

    const servers = {};

    for (
        const server of networkManager.getServers()
    ) {
        servers[server.serverId] = {
            status:
                server.status,

            connected:
                Boolean(
                    server.connection &&
                    server.connection.socket &&
                    !server.connection.socket.destroyed &&
                    server.connection.state ===
                        STATES.CONNECTED
                )
        };
    }

    const stateServers = {};

    for (
        const server of manager.networkState.values()
    ) {
        stateServers[server.serverId] = {
            status:
                server.status,

            connected:
                Boolean(
                    server.connection &&
                    server.connection.socket &&
                    !server.connection.socket.destroyed &&
                    server.connection.state ===
                        STATES.CONNECTED
                )
        };
    }

    return {
        serverId,

        connectedPeers:
            [...manager.connections]
                .filter(
                    connection =>
                        connection.state ===
                            STATES.CONNECTED &&
                        !connection.socket.destroyed
                )
                .map(
                    connection =>
                        connection.remote.serverId
                ),

        connectionStates:
            [...manager.connections].map(
                connection => ({
                    remoteServerId:
                        connection.remote.serverId,

                    state:
                        connection.state,

                    destroyed:
                        connection.socket.destroyed
                })
            ),

        networkServers:
            servers,

        networkStateServers:
            stateServers,

        clients:
            [...networkManager.clients.values()]
                .map(
                    client => ({
                        clientId:
                            client.clientId,

                        serverId:
                            client.serverId,

                        nick:
                            client.nick
                    })
                ),

        remoteRegistry:
            [...manager.remoteClients.values()]
                .map(
                    client => ({
                        clientId:
                            client.clientId,

                        serverId:
                            client.serverId
                    })
                ),

        members:
            remoteChannel
                ? [...remoteChannel.clients]
                    .map(
                        client => ({
                            clientId:
                                client.clientId,

                            serverId:
                                client.serverId,

                            nick:
                                client.nick
                        })
                    )
                : [],

        channelServers:
            remoteChannel
                ? [...remoteChannel.servers]
                : []
    };
}


    async function stopWorker() {
        for (
            const connection of manager.connections
        ) {
            try {
                connection.destroy();
            } catch {}
        }

        await new Promise(
            resolve => {
                if (!listener.listening) {
                    resolve();
                    return;
                }

                listener.close(
                    () => resolve()
                );
            }
        );

        return true;
    }

    process.send({
        type: 'ready',
        serverId,
        port
    });

    process.on(
        'message',
        async message => {
            const {
                id,
                command
            } = message;

            try {
                let result;

                switch (command) {
                    case 'connect':
                        result =
                            await connectTo(
                                message.port,
                                message.remoteServerId
                            );
                        break;

                    case 'wait-peer':
                        await waitForPeer(
                            message.remoteServerId
                        );

                        result = true;
                        break;

                    case 'seed':
                        seedRemoteClients();
                        result = true;
                        break;

                    case 'send-state':
                        sendChannelState();
                        result = true;
                        break;

                    case 'snapshot':
                        result =
                            snapshot();
                        break;

                    case 'stop':
                        result =
                            await stopWorker();

                        process.send({
                            id,
                            ok: true,
                            result
                        });

                        process.exit(0);
                        return;

                    default:
                        throw new Error(
                            `Unknown command: ${command}`
                        );
                }

                process.send({
                    id,
                    ok: true,
                    result
                });
            } catch (error) {
                process.send({
                    id,
                    ok: false,
                    error:
                        error.stack ||
                        error.message
                });
            }
        }
    );
}


// ============================================================
// PARENT
// ============================================================

let nextRequestId = 0;

function rpc(
    worker,
    command,
    data = {}
) {
    const id = ++nextRequestId;

    return new Promise((resolve, reject) => {
        if (
            worker.exitCode !== null ||
            worker.signalCode !== null ||
            !worker.connected
        ) {
            reject(
                new Error(
                    `Worker IPC unavailable: ${command}`
                )
            );
            return;
        }

        const cleanup = () => {
            clearTimeout(timer);
            worker.off('message', onMessage);
            worker.off('exit', onExit);
            worker.off('error', onError);
        };

        const timer = setTimeout(() => {
            cleanup();

            reject(
                new Error(`Worker RPC timeout: ${command}`)
            );
        }, TIMEOUT);

        function onMessage(message) {
            if (message.id !== id) {
                return;
            }

            cleanup();

            if (!message.ok) {
                reject(new Error(message.error));
                return;
            }

            resolve(message.result);
        }

        function onExit(code, signal) {
            cleanup();

            reject(
                new Error(
                    `Worker exited during RPC ${command}: ` +
                    `code=${code}, signal=${signal}`
                )
            );
        }

        function onError(error) {
            cleanup();
            reject(error);
        }

        worker.on('message', onMessage);
        worker.once('exit', onExit);
        worker.once('error', onError);

        try {
            worker.send(
                {
                    id,
                    command,
                    ...data
                },
                error => {
                    if (error) {
                        cleanup();
                        reject(error);
                    }
                }
            );
        } catch (error) {
            cleanup();
            reject(error);
        }
    });
}

function waitWorkerReady(
    worker
) {
    return new Promise(
        (resolve, reject) => {
            const timer =
                setTimeout(
                    () =>
                        reject(
                            new Error(
                                'Worker startup timeout'
                            )
                        ),
                    TIMEOUT
                );

            function onMessage(
                message
            ) {
                if (
                    message.type !==
                    'ready'
                ) {
                    return;
                }

                clearTimeout(
                    timer
                );

                worker.off(
                    'message',
                    onMessage
                );

                resolve(
                    message
                );
            }

            worker.on(
                'message',
                onMessage
            );

            worker.once(
                'exit',
                code => {
                    clearTimeout(
                        timer
                    );

                    reject(
                        new Error(
                            `Worker exited during startup: ${code}`
                        )
                    );
                }
            );
        }
    );
}

function startWorker(
    serverId
) {
    return fork(
        __filename,
        [
            '--worker',
            serverId
        ],
        {
            stdio: [
                'ignore',
                'inherit',
                'inherit',
                'ipc'
            ]
        }
    );
}

async function startServer(
    workers,
    ports,
    serverId
) {
    const worker =
        startWorker(
            serverId
        );

    workers.set(
        serverId,
        worker
    );

    const ready =
        await waitWorkerReady(
            worker
        );

    ports.set(
        serverId,
        ready.port
    );

    pass(
        `${serverId} process started`
    );

    return worker;
}

async function connectPair(
    workers,
    ports,
    localServer,
    remoteServer
) {
    await rpc(
        workers.get(localServer),
        'connect',
        {
            port:
                ports.get(remoteServer),

            remoteServerId:
                remoteServer
        }
    );

    await rpc(
        workers.get(remoteServer),
        'wait-peer',
        {
            remoteServerId:
                localServer
        }
    );

    pass(
        `${localServer} <-> ${remoteServer} connected`
    );
}

async function waitForSnapshot(
    worker,
    predicate,
    description
) {
    await waitUntil(
        async () => {
            const snapshot =
                await rpc(
                    worker,
                    'snapshot'
                );

            return predicate(
                snapshot
            );
        },
        description
    );
}

async function waitForWorkerExit(
    worker,
    description
) {
    await new Promise(
        (resolve, reject) => {
            if (
                worker.exitCode !== null
            ) {
                resolve();
                return;
            }

            const timer =
                setTimeout(
                    () => {
                        reject(
                            new Error(
                                `Timeout waiting for ${description}`
                            )
                        );
                    },
                    TIMEOUT
                );

            worker.once(
                'exit',
                () => {
                    clearTimeout(
                        timer
                    );

                    resolve();
                }
            );
        }
    );
}


// ============================================================
// TEST
// ============================================================

async function runParentTest() {
    log(
        'SERVER FAILURE / RECOVERY'
    );

    const workers =
        new Map();

    const ports =
        new Map();

    try {
        // ----------------------------------------------------
        // 1. Start three servers
        // ----------------------------------------------------

        for (const server of SERVERS) {
            await startServer(
                workers,
                ports,
                server.serverId
            );
        }

        // ----------------------------------------------------
        // 2. Establish real TCP topology
        //
        // iris-01 <-> iris-02 <-> iris-03
        // ----------------------------------------------------

        await connectPair(
            workers,
            ports,
            'iris-01',
            'iris-02'
        );

        await connectPair(
            workers,
            ports,
            'iris-02',
            'iris-03'
        );

        // ----------------------------------------------------
        // 3. Seed and synchronize initial state
        // ----------------------------------------------------
        console.log(
    ' ❗❗❗❗ [DEBUG] BEFORE RECOVERY SEED',
    JSON.stringify({
        iris01: await rpc(
            workers.get('iris-01'),
            'snapshot'
        ),
        iris02: await rpc(
            workers.get('iris-02'),
            'snapshot'
        ),
        iris03: await rpc(
            workers.get('iris-03'),
            'snapshot'
        )
    }, null, 2)
);
        for (
            const worker of workers.values()
        ) {
            await rpc(
                worker,
                'seed'
            );
        }

        await rpc(
            workers.get('iris-02'),
            'send-state'
        );

        await waitUntil(
            async () => {
                const snapshots =
                    await Promise.all(
                        [...workers.values()]
                            .map(
                                worker =>
                                    rpc(
                                        worker,
                                        'snapshot'
                                    )
                            )
                    );

                return snapshots.every(
                    snapshot =>
                        snapshot.members.length === 3
                );
            },
            'initial channel state synchronized'
        );

        pass(
            'initial channel state synchronized'
        );

        // ----------------------------------------------------
        // 4. Crash iris-03
        // ----------------------------------------------------

        log(
            'Killing iris-03 with SIGKILL'
        );

        const iris03 =
            workers.get(
                'iris-03'
            );

        iris03.kill(
            'SIGKILL'
        );

        await waitForWorkerExit(
            iris03,
            'iris-03'
        );

        pass(
            'iris-03 process terminated abruptly'
        );

        // iris-02 must notice the real TCP close.
        await waitForSnapshot(
            workers.get('iris-02'),
            snapshot =>
                !snapshot.connectedPeers.includes(
                    'iris-03'
                ),
            'iris-02 detects iris-03 disconnect'
        );

        pass(
            'iris-02 detected iris-03 disconnect'
        );

        const after03 =
            await rpc(
                workers.get('iris-02'),
                'snapshot'
            );

            assert.ok(
    !after03.members.some(
        member => member.serverId === 'iris-03'
    ),
    'Disconnected iris-03 channel membership must be removed'
);
pass('iris-03 channel membership removed after crash');

        assert.ok(
            !after03.connectedPeers.includes(
                'iris-03'
            )
        );

        pass(
            'iris-02 removed iris-03 active connection'
        );

        assert.equal(
    after03.networkStateServers['iris-03']?.status,
    'offline'
);

assert.equal(
    after03.networkStateServers['iris-03']?.connected,
    false
);

        assert.equal(
            after03.networkServers['iris-03']?.status,
            'offline'
        );

        assert.equal(
            after03.networkServers['iris-03']?.connected,
            false
        );

        pass(
            'iris-02 marked iris-03 offline'
        );

        assert.ok(
            !after03.clients.some(
                client =>
                    client.serverId ===
                    'iris-03'
            )
        );

        pass(
            'iris-02 removed iris-03 clients'
        );

        assert.ok(
            !after03.remoteRegistry.some(
                client =>
                    client.serverId ===
                    'iris-03'
            )
        );

        pass(
            'iris-02 removed iris-03 remote-client registry entries'
        );

        // ----------------------------------------------------
        // 5. Restart iris-03
        // ----------------------------------------------------

        log(
            'Restarting iris-03'
        );

        await startServer(
            workers,
            ports,
            'iris-03'
        );

        await connectPair(
            workers,
            ports,
            'iris-02',
            'iris-03'
        );

        // Rebuild remote test state and resynchronize.
        await rpc(
            workers.get('iris-02'),
            'seed'
        );

        await rpc(
            workers.get('iris-03'),
            'seed'
        );

        await rpc(
            workers.get('iris-02'),
            'send-state'
        );

        await waitUntil(
            async () => {
                const iris02 =
                    await rpc(
                        workers.get('iris-02'),
                        'snapshot'
                    );

                const iris03 =
                    await rpc(
                        workers.get('iris-03'),
                        'snapshot'
                    );

                return (
                    iris02.members.length === 3 &&
                    iris03.members.length === 3
                );
            },
            'iris-03 channel state resynchronization'
        );

        pass(
            'iris-03 reconnected and channel state resynchronized'
        );

        // ----------------------------------------------------
        // 6. Crash iris-02
        // ----------------------------------------------------

        log(
            'Killing iris-02 with SIGKILL'
        );

        const iris02 =
            workers.get(
                'iris-02'
            );

        iris02.kill(
            'SIGKILL'
        );

        await waitForWorkerExit(
            iris02,
            'iris-02'
        );

        pass(
            'iris-02 process terminated abruptly'
        );

        // Both neighbors must detect the TCP close.
        await waitForSnapshot(
            workers.get('iris-01'),
            snapshot =>
                !snapshot.connectedPeers.includes(
                    'iris-02'
                ),
            'iris-01 detects iris-02 disconnect'
        );

        await waitForSnapshot(
            workers.get('iris-03'),
            snapshot =>
                !snapshot.connectedPeers.includes(
                    'iris-02'
                ),
            'iris-03 detects iris-02 disconnect'
        );

        pass(
            'iris-01 detected iris-02 disconnect'
        );

        pass(
            'iris-03 detected iris-02 disconnect'
        );

        const after02_01 =
            await rpc(
                workers.get('iris-01'),
                'snapshot'
            );

            assert.ok(
    !after02_01.members.some(
        member => member.serverId === 'iris-02'
    ),
    'Disconnected iris-02 channel membership must be removed on iris-01'
);
pass('iris-01 removed iris-02 channel membership after crash');

        const after02_03 =
            await rpc(
                workers.get('iris-03'),
                'snapshot'
            );

            assert.ok(
    !after02_03.members.some(
        member => member.serverId === 'iris-02'
    ),
    'Disconnected iris-02 channel membership must be removed on iris-03'
);
pass('iris-03 removed iris-02 channel membership after crash');

        // ----------------------------------------------------
        // iris-01 state
        // ----------------------------------------------------

        assert.equal(
            after02_01.networkServers['iris-02']?.status,
            'offline'
        );

        assert.equal(
            after02_01.networkServers['iris-02']?.connected,
            false
        );

        assert.ok(
            !after02_01.clients.some(
                client =>
                    client.serverId ===
                    'iris-02'
            )
        );

        assert.ok(
            !after02_01.remoteRegistry.some(
                client =>
                    client.serverId ===
                    'iris-02'
            )
        );

        assert.ok(
            !after02_01.members.some(
                member =>
                    member.serverId ===
                    'iris-02'
            )
        );

        pass(
            'iris-01 cleaned iris-02 connection and state'
        );

        // ----------------------------------------------------
        // iris-03 state
        // ----------------------------------------------------

        assert.equal(
            after02_03.networkServers['iris-02']?.status,
            'offline'
        );

        assert.equal(
            after02_03.networkServers['iris-02']?.connected,
            false
        );

        assert.ok(
            !after02_03.clients.some(
                client =>
                    client.serverId ===
                    'iris-02'
            )
        );

        assert.ok(
            !after02_03.remoteRegistry.some(
                client =>
                    client.serverId ===
                    'iris-02'
            )
        );

        assert.ok(
            !after02_03.members.some(
                member =>
                    member.serverId ===
                    'iris-02'
            )
        );

        pass(
            'iris-03 cleaned iris-02 connection and state'
        );

        // ----------------------------------------------------
        // 7. Restart iris-02
        // ----------------------------------------------------

        log(
            'Restarting iris-02'
        );

        await startServer(
            workers,
            ports,
            'iris-02'
        );

        // Recreate both TCP links:
        //
        // iris-01 <-> iris-02
        // iris-03 <-> iris-02
        //
await connectPair(
    workers,
    ports,
    'iris-01',
    'iris-02'
);
/*
console.log(
    '[DEBUG] after iris-01 <-> iris-02',
    JSON.stringify({
        iris01: await rpc(
            workers.get('iris-01'),
            'snapshot'
        ),
        iris02: await rpc(
            workers.get('iris-02'),
            'snapshot'
        )
    }, null, 2)
);*/
await connectPair(
    workers,
    ports,
    'iris-02',
    'iris-03'
);
/*
console.log(
    '[DEBUG] after iris-02 <-> iris-03',
    JSON.stringify({
        iris01: await rpc(
            workers.get('iris-01'),
            'snapshot'
        ),
        iris02: await rpc(
            workers.get('iris-02'),
            'snapshot'
        ),
        iris03: await rpc(
            workers.get('iris-03'),
            'snapshot'
        )
    }, null, 2)
);*/

        // Rebuild test client state.
        for (
            const worker of workers.values()
        ) {
            await rpc(
                worker,
                'seed'
            );
        }

        // iris-02 becomes the state source again.
        await rpc(
            workers.get('iris-02'),
            'send-state'
        );

        await waitUntil(
            async () => {
                const snapshots =
                    await Promise.all(
                        [...workers.values()]
                            .map(
                                worker =>
                                    rpc(
                                        worker,
                                        'snapshot'
                                    )
                            )
                    );

                return snapshots.every(
                    snapshot =>
                        snapshot.members.length === 3
                );
            },
            'full channel state restored after iris-02 recovery'
        );

        pass(
            'iris-02 reconnected and channel state resynchronized'
        );

        // ----------------------------------------------------
        // 8. Final active topology assertion
        // ----------------------------------------------------

        for (const server of SERVERS) {
            const snapshot =
                await rpc(
                    workers.get(
                        server.serverId
                    ),
                    'snapshot'
                );

            assert.equal(
                snapshot.members.length,
                3,
                `${server.serverId} should have 3 channel members`
            );

            assert.ok(
                snapshot.connectedPeers.length >= 1,
                `${server.serverId} should have an active S2S peer`
            );
        }

        pass(
            'all servers have recovered active S2S state'
        );

        log(
            'SERVER FAILURE / RECOVERY: ALL PASS'
        );

    } finally {
        // IMPORTANT:
        // SIGKILLed workers cannot receive RPC stop.
        // Recovered workers can.
        for (
            const [serverId, worker] of workers
        ) {
            if (
                worker.exitCode !== null
            ) {
                continue;
            }

            try {
                await rpc(
                    worker,
                    'stop'
                );
            } catch {
                try {
                    worker.kill(
                        'SIGTERM'
                    );
                } catch {}
            }
        }
    }
}


// ============================================================
// ENTRY POINT
// ============================================================

if (
    process.argv[2] === '--worker'
) {
    runWorker()
        .catch(
            error => {
                console.error(
                    '[WORKER FAIL]',
                    error.stack || error
                );

                process.exit(1);
            }
        );
} else {
    runParentTest()
        .catch(
            error => {
                console.error(
                    '[FAIL]',
                    error.stack || error
                );

                process.exitCode = 1;
            }
        );
}