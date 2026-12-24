
'use strict';

// Kolme toisistaan riippumatonta IRIS-prosessia.
// Todelliset TCP-pohjaiset S2S-yhteydet:
// iris-01 <-> iris-02 <-> iris-03
//
// Testit:
// - Todellinen S2S-kättely
// - TrustRegistry-validointi
// - TCP-pohjainen CHANNEL_STATE
// - QUIT paikallisesta client:quit-tapahtumasta
// - QUIT-välitys kaikille kolmelle palvelimelle
// - Clientin poisto kanavasta ja rekisteristä
// - S2S-yhteyksien säilyminen
// - Prosessien ja yhteyksien siivous

const assert = require('node:assert/strict');
const net = require('node:net');
const { fork } = require('node:child_process');
const crypto = require('node:crypto');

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

const events =
    require('../../events');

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

const CHANNEL_NAME = '#three-server-quit';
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

async function waitUntil(check, description, timeout = TIMEOUT) {
    const started = Date.now();

    while (Date.now() - started < timeout) {
        if (await check()) {
            return;
        }

        await sleep(50);
    }

    throw new Error(`Timeout: ${description}`);
}

// ============================================================
// WORKER PROCESS
// ============================================================

async function runWorker() {
    const serverId = process.argv[3];

    const definition = SERVERS.find(
        server => server.serverId === serverId
    );

    if (!definition) {
        throw new Error(`Unknown worker: ${serverId}`);
    }

    const networkManager = new NetworkManager();
    const trustRegistry = new TrustRegistry();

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

    for (const server of SERVERS) {
        if (server.serverId === serverId) {
            continue;
        }

        const trusted = trustRegistry.getServer(server.serverId);

        if (!trusted || trusted.secret !== server.secret) {
            throw new Error(
                `TrustRegistry validation failed: ${serverId} -> ${server.serverId}`
            );
        }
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

    const localClients = new Map([
        [localClient.id, localClient]
    ]);

    const channel = new Channel(CHANNEL_NAME, serverId);
    channel.addClient(localClient);

    const manager = new S2SManager({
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
        networkPolicy: DEFAULT_NETWORK_POLICY,
        serverPolicy: DEFAULT_SERVER_POLICY
    });

    const connectionOptions = {
        serverId,
        serverName: `${serverId}.local`,
        serverVersion: 'IRIS-QUIT-TEST',
        serverRole: 'hub',

        capabilities: [
            'message-id',
            'multiserver',
            'channel-sync'
        ],

        pendingAckTimeout: 5000,
        authToken: definition.secret,
        manager,
        networkManager,
        trustRegistry,
        networkPolicy: manager.networkPolicy,
        serverPolicy: manager.serverPolicy
    };

    handleClient(manager, localClient);

    const localEntry = networkManager.getClient(
        serverId,
        localClient.id
    );

    if (!localEntry) {
        throw new Error('Local client registration failed');
    }

    networkManager.addClientToChannel(
        CHANNEL_NAME,
        localEntry
    );

    function monitorConnection(connection) {
        connection.dropAckResponses = false;

        const originalSendAck =
            connection.sendAck.bind(connection);

        connection.sendAck = acknowledgedMessageId => {
            if (connection.dropAckResponses) {
                return false;
            }

            return originalSendAck(acknowledgedMessageId);
        };
    }

    const listener = net.createServer(socket => {
        const connection = new S2SConnection(
            socket,
            connectionOptions
        );

        monitorConnection(connection);

        manager.addConnection(connection);
        connection.start();
    });

    await new Promise((resolve, reject) => {
        listener.once('error', reject);

        listener.listen(0, '127.0.0.1', () => {
            listener.removeListener('error', reject);
            resolve();
        });
    });

    const port = listener.address().port;

    function findConnection(remoteServerId) {
        return [...manager.connections].find(
            connection =>
                connection.remote.serverId === remoteServerId &&
                connection.state === STATES.CONNECTED &&
                !connection.socket.destroyed
        ) || null;
    }

    async function waitForPeer(remoteServerId) {
        await waitUntil(
            () => Boolean(findConnection(remoteServerId)),
            `${serverId} connected to ${remoteServerId}`
        );
    }

    async function connectTo(remotePort, remoteServerId) {
        const socket = net.createConnection({
            host: '127.0.0.1',
            port: remotePort
        });

        await new Promise((resolve, reject) => {
            socket.once('connect', resolve);
            socket.once('error', reject);
        });

        const connection = new S2SConnection(
            socket,
            connectionOptions
        );

        monitorConnection(connection);

        manager.addConnection(connection);
        connection.start();

        await waitForPeer(remoteServerId);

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

            const connection = findConnection(nextHop);

            if (!connection) {
                throw new Error(
                    `Missing TCP route from ${serverId} to ${server.serverId}`
                );
            }

            const existing = networkManager.getClient(
                server.serverId,
                server.clientId
            );

            if (existing) {
                existing.connection = connection;
                continue;
            }

            networkManager.addClient({
                clientId: server.clientId,
                serverId: server.serverId,
                nick: server.nick,
                user: server.nick.toLowerCase(),
                host: 'localhost',
                connection
            });
        }
    }

    function sendChannelState() {
        for (const server of SERVERS) {
            const client = networkManager.getClient(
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

        const members = SERVERS.map(server => ({
            clientId: server.clientId,
            nick: server.nick,
            serverId: server.serverId
        }));

        const state = channel.getState();

        for (const connection of manager.connections) {
            if (
                connection.state !== STATES.CONNECTED ||
                connection.socket.destroyed
            ) {
                continue;
            }

            const messageId = crypto.randomBytes(16);
            const sequence = connection.nextSendSequence();

            const frame = encodeChannelState(
                {
                    channel: CHANNEL_NAME,
                    topic: channel.getTopic(),
                    state,
                    ownerServerId: 'iris-01',
                    servers: SERVERS.map(server => server.serverId),
                    members
                },
                messageId,
                sequence
            );

            connection.sendTrackedFrame(frame, messageId);
        }
    }

    function snapshot() {
        const remoteChannel =
            networkManager.getChannel(CHANNEL_NAME);

     
        return {
            serverId,channelExists: Boolean(remoteChannel),

            connectedPeers: [...manager.connections]
                .filter(connection =>
                    connection.state === STATES.CONNECTED &&
                    !connection.socket.destroyed
                )
                .map(connection => connection.remote.serverId),

            connectionAcks: [...manager.connections].map(connection => ({
                remoteServerId: connection.remote.serverId,
                connected:
                    connection.state === STATES.CONNECTED &&
                    !connection.socket.destroyed,
                pendingAcks: connection.pendingAcks.size
            })),

            pendingAckCount: [...manager.connections]
                .reduce(
                    (total, connection) =>
                        total + connection.pendingAcks.size,
                    0
                ),

            members: remoteChannel
                ? [...remoteChannel.clients].map(client => ({
                    clientId: client.clientId || client.id,
                    serverId: client.serverId,
                    nick: client.nick
                }))
                : [],

            registeredClients: SERVERS.map(server => ({
                serverId: server.serverId,
                clientId: server.clientId,
                present: Boolean(
                    networkManager.getClient(
                        server.serverId,
                        server.clientId
                    )
                )
            }))
        };

    }

    async function stopWorker() {
        for (const connection of manager.connections) {
            try {
                connection.destroy();
            } catch {}
        }

        await new Promise(resolve => {
            if (!listener.listening) {
                resolve();
                return;
            }

            listener.close(() => resolve());
        });

        return true;
    }

    process.send({
        type: 'ready',
        serverId,
        port
    });

    process.on('message', async message => {
        const { id, command } = message;

        try {
            let result;

            switch (command) {
                case 'disconnect-peer': {
    const connection = findConnection(
        message.remoteServerId
    );

    if (!connection) {
        throw new Error(
            `No active connection to ${message.remoteServerId}`
        );
    }

    connection.destroy();

    await waitUntil(
        () => ![...manager.connections].includes(connection),
        `S2S connection to ${message.remoteServerId} closed`
    );

    result = true;
    break;
}
                case 'connect':
                    result = await connectTo(
                        message.port,
                        message.remoteServerId
                    );
                    break;

                case 'wait-peer':
                    await waitForPeer(message.remoteServerId);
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

                case 'quit':
                    events.emit('client:quit', {
                        client: localClient,
                        reason: 'three-server QUIT integration test'
                    });

                    result = true;
                    break;

                case 'snapshot':
                    result = snapshot();
                    break;

                case 'stop':
                    result = await stopWorker();

                    process.send({
                        id,
                        ok: true,
                        result
                    });

                    process.exit(0);
                    return;

                default:
                    throw new Error(`Unknown command: ${command}`);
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
                error: error.stack || error.message
            });
        }
    });
}

// ============================================================
// PARENT TEST
// ============================================================

let nextRequestId = 0;

function rpc(worker, command, data = {}) {
    const id = ++nextRequestId;

    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            worker.off('message', onMessage);
            reject(new Error(`Worker RPC timeout: ${command}`));
        }, TIMEOUT);

        function onMessage(message) {
            if (message.id !== id) {
                return;
            }

            clearTimeout(timer);
            worker.off('message', onMessage);

            if (!message.ok) {
                reject(new Error(message.error));
                return;
            }

            resolve(message.result);
        }

        worker.on('message', onMessage);

        worker.send({
            id,
            command,
            ...data
        });
    });
}

function waitWorkerReady(worker) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new Error('Worker startup timeout'));
        }, TIMEOUT);

        function onMessage(message) {
            if (message.type !== 'ready') {
                return;
            }

            clearTimeout(timer);
            worker.off('message', onMessage);
            resolve(message);
        }

        worker.on('message', onMessage);

        worker.once('error', error => {
            clearTimeout(timer);
            reject(error);
        });

        worker.once('exit', code => {
            clearTimeout(timer);
            reject(
                new Error(`Worker exited during startup: ${code}`)
            );
        });
    });
}

async function main() {
    const workers = new Map();

    try {
        log('Starting three independent TCP server processes');

        const readyPromises = [];

        for (const server of SERVERS) {
            const worker = fork(
                __filename,
                ['--worker', server.serverId],
                {
                    stdio: [
                        'inherit',
                        'inherit',
                        'inherit',
                        'ipc'
                    ]
                }
            );

            workers.set(server.serverId, worker);
            readyPromises.push(waitWorkerReady(worker));
        }

        const ready = await Promise.all(readyPromises);

        const ports = new Map(
            ready.map(item => [item.serverId, item.port])
        );

        pass('All three TCP listeners started');

        await rpc(workers.get('iris-01'), 'connect', {
            remoteServerId: 'iris-02',
            port: ports.get('iris-02')
        });

        await rpc(workers.get('iris-02'), 'connect', {
            remoteServerId: 'iris-03',
            port: ports.get('iris-03')
        });

        await Promise.all([
            rpc(workers.get('iris-01'), 'wait-peer', {
                remoteServerId: 'iris-02'
            }),
            rpc(workers.get('iris-02'), 'wait-peer', {
                remoteServerId: 'iris-01'
            }),
            rpc(workers.get('iris-02'), 'wait-peer', {
                remoteServerId: 'iris-03'
            }),
            rpc(workers.get('iris-03'), 'wait-peer', {
                remoteServerId: 'iris-02'
            })
        ]);

        pass('TCP topology established: iris-01 <-> iris-02 <-> iris-03');

        for (const worker of workers.values()) {
            await rpc(worker, 'seed');
        }

        for (const worker of workers.values()) {
            await rpc(worker, 'send-state');
        }

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.members.length === 3 &&
                snapshot.members.some(
                    member => member.clientId === 'niinuska-id'
                )
            );
        }, 'initial three-server channel state');

        pass('Initial channel membership synchronized on all servers');

        // Odotetaan, että kaikki alustavat S2S-viestit on kuitattu.
        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.pendingAckCount === 0 &&
                snapshot.connectedPeers.length > 0
            );
        }, 'all initial S2S messages acknowledged');

        pass('All initial S2S messages acknowledged');

        // QUIT lähetetään tuotannon client:quit-tapahtuman kautta.
        await rpc(workers.get('iris-02'), 'quit');

        pass('Production client:quit event emitted on iris-02');

        // Odotetaan, että QUIT on käsitelty kaikilla palvelimilla.
        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot => {
                const departedMember = snapshot.members.some(
                    member =>
                        member.serverId === 'iris-02' &&
                        member.clientId === 'niinuska-id'
                );

                const registered = snapshot.registeredClients.find(
                    client =>
                        client.serverId === 'iris-02' &&
                        client.clientId === 'niinuska-id'
                );

                return (
                    !departedMember &&
                    registered?.present === false
                );
            });
        }, 'QUIT propagated and client removed from all three servers');

        pass('QUIT removed Niinuska from every channel');

        pass('QUIT removed Niinuska from every client registry');

        const snapshots = await Promise.all(
            [...workers.values()].map(worker =>
                rpc(worker, 'snapshot')
            )
        );

        for (const snapshot of snapshots) {
            assert.equal(
                snapshot.members.length,
                2,
                `${snapshot.serverId}: expected exactly two channel members`
            );

            assert.ok(
                snapshot.connectedPeers.length > 0,
                `${snapshot.serverId}: S2S connection unexpectedly lost`
            );

            assert.ok(
                !snapshot.members.some(
                    member => member.clientId === 'niinuska-id'
                ),
                `${snapshot.serverId}: Niinuska still exists in channel`
            );

            assert.equal(
                snapshot.registeredClients.find(
                    client => client.clientId === 'niinuska-id'
                ).present,
                false,
                `${snapshot.serverId}: Niinuska still exists in registry`
            );

            log(
                `${snapshot.serverId}: members=${snapshot.members.length}, ` +
                `peers=${snapshot.connectedPeers.join(',')}`
            );
        }

        pass('All S2S connections remained operational');

        // ========================================================
// S2S DISCONNECT: iris-02 <-> iris-03
// ========================================================

await rpc(workers.get('iris-02'), 'disconnect-peer', {
    remoteServerId: 'iris-03'
});

pass('S2S connection iris-02 <-> iris-03 disconnected');

await waitUntil(async () => {
    const snapshots = await Promise.all([
        rpc(workers.get('iris-01'), 'snapshot'),
        rpc(workers.get('iris-02'), 'snapshot')
    ]);

    return snapshots.every(snapshot => {
        const nipukka = snapshot.registeredClients.find(
            client =>
                client.serverId === 'iris-03' &&
                client.clientId === 'nipukka-id'
        );

        return (
            nipukka?.present === false &&
            !snapshot.members.some(
                member => member.clientId === 'nipukka-id'
            )
        );
    });
}, 'Disconnected client removed from iris-01 and iris-02');

const [snapshotA, snapshotB] = await Promise.all([
    rpc(workers.get('iris-01'), 'snapshot'),
    rpc(workers.get('iris-02'), 'snapshot')
]);

assert.ok(
    snapshotA.connectedPeers.includes('iris-02'),
    'iris-01 must retain its connection to iris-02'
);

assert.ok(
    snapshotB.connectedPeers.includes('iris-01'),
    'iris-02 must retain its connection to iris-01'
);

assert.ok(
    !snapshotB.connectedPeers.includes('iris-03'),
    'iris-02 must lose its connection to iris-03'
);

pass('Disconnected client removed from both remaining servers');
pass('iris-01 <-> iris-02 connection remained operational');

// ========================================================
// CHANNEL LIFECYCLE AFTER DISCONNECT
// ========================================================

// iris-01 is the channel owner.
// After iris-03 disconnects, only iris-01's local client remains.
await rpc(workers.get('iris-01'), 'quit');

await waitUntil(async () => {
    const [a, b] = await Promise.all([
        rpc(workers.get('iris-01'), 'snapshot'),
        rpc(workers.get('iris-02'), 'snapshot')
    ]);

    return !a.channelExists && !b.channelExists;
}, 'Owner removes empty channel and propagates CHANNEL_REMOVE');

pass('Empty channel removed from iris-01 and iris-02');
pass('S2S DISCONNECT TCP INTEGRATION: ALL PASS');

        log('THREE-SERVER QUIT TCP INTEGRATION: ALL PASS');

    } finally {
        for (const worker of workers.values()) {
            if (worker.exitCode !== null) {
                continue;
            }

            try {
                await rpc(worker, 'stop');
            } catch {
                worker.kill();
            }
        }
    }
}

if (process.argv[2] === '--worker') {
    runWorker().catch(error => {
        console.error('[IRIS WORKER] Fatal:', error);
        process.exit(1);
    });
} else {
    main().catch(error => {
        console.error('[IRIS TEST] FAIL:', error);
        process.exitCode = 1;
    });
}
