// node src/tests/channel-sync/three-server-tcp-integration-test.js
'use strict';

// Kolme toisistaan riippumatonta IRIS-prosessia.
// Kaksi todellista TCP-pohjaista S2S-yhteyttä:
// iris-01 <-> iris-02 <-> iris-03
//
// Testit:
// - Todellinen S2S-kättely (HELLO/AUTH/SERVER/READY)
// - TrustRegistry-validointi
// - TCP-pohjaiset CHANNEL_STATE-kehykset
// - Kanavajäsenyys kolmen palvelimen välillä
// - ACK:n katoaminen ja ACK-timeout
// - TCP-yhteyden palautuminen
// - CHANNEL_STATE-resynkronointi
// - TCP-pohjaisen PART-viestin välittyminen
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

const handlePart =
    require('../../s2s/manager/handlers/part');

const handleTopic =
    require('../../s2s/manager/handlers/topic');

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

const CHANNEL_NAME = '#three-server-live';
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

        console.log(
            `[AUTH CHECK] ${serverId} trusts ${server.serverId}: true`
        );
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
        serverVersion: 'IRIS-TCP-TEST',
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

    networkManager.addClientToChannel(CHANNEL_NAME, localEntry);

    function monitorConnection(connection) {
        const socket = connection.socket;
        const originalSocketDestroy = socket.destroy.bind(socket);

        connection.dropAckResponses = false;

        const originalSendAck =
            connection.sendAck.bind(connection);

        connection.sendAck = acknowledgedMessageId => {
            if (connection.dropAckResponses) {
                console.log(
                    `[TEST] Dropping ACK from ${serverId} to ` +
                    `${connection.remote?.serverId}`
                );

                return false;
            }

            return originalSendAck(acknowledgedMessageId);
        };

        socket.destroy = function (...args) {
            console.error(
                '[TCP DEBUG] SOCKET.DESTROY CALLED',
                'local:', serverId,
                'remote:', connection.remote?.serverId,
                'state:', connection.state,
                'destroyed:', socket.destroyed
            );

            return originalSocketDestroy(...args);
        };

        socket.on('close', hadError => {
            console.error(
                '[TCP DEBUG] SOCKET CLOSED',
                serverId,
                'remote:', connection.remote?.serverId,
                'hadError:', hadError,
                'state:', connection.state
            );
        });

        socket.on('error', error => {
            console.error(
                '[TCP DEBUG] SOCKET ERROR',
                serverId,
                'remote:', connection.remote?.serverId,
                error
            );
        });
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
        const remoteChannel = networkManager.getChannel(CHANNEL_NAME);

        const modes = [
            ...new Set([
                ...channel.getModes(),
                ...(remoteChannel?.getModes() || [])
            ])
        ];

        const operators = [
            ...channel.getOperators(),
            ...(remoteChannel?.getOperators() || [])
        ].map(client => ({
            clientId: client.clientId || client.id,
            serverId: client.serverId
        }));

        return {
            serverId,
            topic: channel.getTopic(),
            modes,
            operators,

            connectedPeers: [...manager.connections]
                .filter(connection =>
                    connection.state === STATES.CONNECTED &&
                    !connection.socket.destroyed
                )
                .map(connection => connection.remote.serverId),

            connectionStates: [...manager.connections].map(connection => ({
                remoteServerId: connection.remote.serverId,
                state: connection.state,
                destroyed: connection.socket.destroyed,
                pendingAckCount: connection.pendingAcks.size,
                pendingAckTimeout: connection.pendingAckTimeout
            })),

            members: remoteChannel
                ? [...remoteChannel.clients].map(client => ({
                    clientId: client.clientId,
                    serverId: client.serverId,
                    nick: client.nick
                }))
                : [],

            servers: remoteChannel
                ? [...remoteChannel.servers]
                : []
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
                case 'drop-acks': {
                    const connection = findConnection(
                        message.remoteServerId
                    );

                    if (!connection) {
                        throw new Error(
                            `No active connection to ${message.remoteServerId}`
                        );
                    }

                    connection.dropAckResponses =
                        message.enabled === true;

                    result = {
                        remoteServerId: message.remoteServerId,
                        enabled: connection.dropAckResponses
                    };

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

                case 'snapshot':
                    result = snapshot();
                    break;

                case 'set-topic':
                    if (typeof message.topic !== 'string') {
                        throw new Error('TOPIC must be a string');
                    }

                    channel.setTopic(message.topic);

                    handleTopic(
                        manager,
                        localClient,
                        channel,
                        message.topic
                    );

                    result = true;
                    break;

                case 'enable-topic-mode': {
                    // Paikallisen kanavan +t ja Ninnin operaattorioikeus.
                    channel.addMode('t');
                    channel.addOperator(localClient);

                    // Testiprosessin oma NetworkManager käyttää erillistä
                    // kanavaoliota, joten asetetaan vastaavat oikeudet myös siihen.
                    const networkChannel =
                        networkManager.getChannel(CHANNEL_NAME);

                    if (networkChannel) {
                        networkChannel.addMode('t');
                        networkChannel.addOperator(localEntry);
                    }

                    result = true;
                    break;
                }

                case 'part':
                    handlePart(
                        manager,
                        localClient,
                        channel,
                        'integration test departure'
                    );

                    networkManager.removeClientFromChannel(
                        CHANNEL_NAME,
                        localEntry
                    );

                    channel.removeClient(localClient);

                    result = true;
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

async function waitForConnectionClosed(
    worker,
    remoteServerId,
    timeout = TIMEOUT
) {
    const started = Date.now();

    while (Date.now() - started < timeout) {
        const state = await rpc(worker, 'snapshot');

        const connection = state.connectionStates.find(
            item => item.remoteServerId === remoteServerId
        );

        if (
            !connection ||
            connection.destroyed ||
            connection.state !== STATES.CONNECTED
        ) {
            return;
        }

        await sleep(100);
    }

    throw new Error(
        `Connection to ${remoteServerId} was not closed`
    );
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

        worker.once('exit', code => {
            clearTimeout(timer);
            reject(new Error(`Worker exited during startup: ${code}`));
        });
    });
}

async function runParentTest() {
    log('THREE SERVER TCP INTEGRATION');

    const workers = new Map();
    const ports = new Map();

    try {
        for (const server of SERVERS) {
            const worker = fork(
                __filename,
                ['--worker', server.serverId],
                {
                    stdio: [
                        'ignore',
                        'inherit',
                        'inherit',
                        'ipc'
                    ]
                }
            );

            workers.set(server.serverId, worker);

            const ready = await waitWorkerReady(worker);
            ports.set(server.serverId, ready.port);

            pass(`${server.serverId} process started`);
        }

        await rpc(workers.get('iris-01'), 'connect', {
            port: ports.get('iris-02'),
            remoteServerId: 'iris-02'
        });

        await rpc(workers.get('iris-02'), 'wait-peer', {
            remoteServerId: 'iris-01'
        });

        pass('TCP S2S connection iris-01 <-> iris-02 established');

        await rpc(workers.get('iris-02'), 'connect', {
            port: ports.get('iris-03'),
            remoteServerId: 'iris-03'
        });

        await rpc(workers.get('iris-03'), 'wait-peer', {
            remoteServerId: 'iris-02'
        });

        pass('TCP S2S connection iris-02 <-> iris-03 established');

        await sleep(500);

        for (const [serverId, worker] of workers) {
            const state = await rpc(worker, 'snapshot');

            console.log(
                `[TCP DEBUG] BEFORE SEED ${serverId}`,
                JSON.stringify(state, null, 2)
            );
        }

        console.log(
            '📌 [DEBUG] RECOVERY TCP CONNECTIONS RESTORED'
        );

        console.log(
            '[DEBUG] RECOVERY STATE BEFORE RESYNC',
            JSON.stringify({
                iris01: await rpc(workers.get('iris-01'), 'snapshot'),
                iris02: await rpc(workers.get('iris-02'), 'snapshot'),
                iris03: await rpc(workers.get('iris-03'), 'snapshot')
            }, null, 2)
        );

        // iris-02 lähettää täydellisen kanavatilan naapureilleen.
        await rpc(workers.get('iris-02'), 'send-state');

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.members.length === 3
            );
        }, 'all servers receive all three channel members');

        for (const server of SERVERS) {
            const snapshot = await rpc(
                workers.get(server.serverId),
                'snapshot'
            );

            assert.equal(snapshot.members.length, 3);

            for (const expected of SERVERS) {
                assert.ok(
                    snapshot.members.some(member =>
                        member.clientId === expected.clientId &&
                        member.serverId === expected.serverId
                    ),
                    `${server.serverId} missing ${expected.nick}`
                );
            }

            pass(`${server.serverId} has all three channel members`);
        }

        // ====================================================
        // TOPIC PROPAGATION
        // ====================================================

        const INITIAL_TOPIC =
            'IRIS three-server TOPIC propagation test';

        await rpc(workers.get('iris-01'), 'set-topic', {
            topic: INITIAL_TOPIC
        });

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.topic === INITIAL_TOPIC
            );
        }, 'TOPIC propagated to all three servers');

        for (const server of SERVERS) {
            const snapshot = await rpc(
                workers.get(server.serverId),
                'snapshot'
            );

            assert.equal(
                snapshot.topic,
                INITIAL_TOPIC,
                `${server.serverId} has incorrect TOPIC`
            );

            pass(`${server.serverId} received TOPIC`);
        }

        // ====================================================
        // ACK TIMEOUT + TCP RECONNECT + CHANNEL STATE RESYNC
        // ====================================================

        log('Starting ACK timeout recovery test');

        // Estetään ACK:n lähettäminen iris-01 -> iris-02.
        await rpc(
            workers.get('iris-01'),
            'drop-acks',
            {
                remoteServerId: 'iris-02',
                enabled: true
            }
        );

        pass('ACK responses disabled on iris-01');

        await rpc(
            workers.get('iris-02'),
            'send-state'
        );

        pass('CHANNEL_STATE sent with ACK suppression enabled');

        // Odotetaan, että iris-02:lla on pending ACK.
        await waitUntil(async () => {
            const state = await rpc(
                workers.get('iris-02'),
                'snapshot'
            );

            const connection = state.connectionStates.find(
                item => item.remoteServerId === 'iris-01'
            );

            return Boolean(
                connection &&
                connection.pendingAckCount > 0
            );
        }, 'pending ACK registered on iris-02');

        const beforeTimeout = await rpc(
            workers.get('iris-02'),
            'snapshot'
        );

        console.log(
            '[ACK DEBUG] iris-02 BEFORE TIMEOUT',
            JSON.stringify(beforeTimeout.connectionStates, null, 2)
        );

        const pendingConnection = beforeTimeout.connectionStates.find(
            item => item.remoteServerId === 'iris-01'
        );

        assert.ok(
            pendingConnection,
            'iris-02 must have a connection to iris-01'
        );

        assert.ok(
            pendingConnection.pendingAckCount > 0,
            'iris-02 must have an unacknowledged frame'
        );

        pass(
            `Pending ACK confirmed: ${pendingConnection.pendingAckCount}`
        );

        // Odotetaan todellista timeoutia.
        await waitForConnectionClosed(
            workers.get('iris-02'),
            'iris-01'
        );

        pass('ACK timeout closed iris-02 -> iris-01 connection');

        await waitForConnectionClosed(
            workers.get('iris-01'),
            'iris-02'
        );

        pass('iris-01 observed TCP connection closure');

        // Palautetaan ACK-vastaukset ennen reconnectia.
        // Uusi yhteys saa normaalin ACK-käsittelyn.
        await rpc(
            workers.get('iris-01'),
            'connect',
            {
                port: ports.get('iris-02'),
                remoteServerId: 'iris-02'
            }
        );

        await rpc(
            workers.get('iris-02'),
            'wait-peer',
            {
                remoteServerId: 'iris-01'
            }
        );

        pass('TCP connection recovered after ACK timeout');

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.members.length === 3
            );
          }, 'automatic channel state recovery after ACK timeout');

        for (const server of SERVERS) {
            const snapshot = await rpc(
                workers.get(server.serverId),
                'snapshot'
            );

            assert.equal(
                snapshot.members.length,
                3,
                `${server.serverId} must have three members after recovery`
            );

            for (const expected of SERVERS) {
                assert.ok(
                    snapshot.members.some(member =>
                        member.clientId === expected.clientId &&
                        member.serverId === expected.serverId
                    ),
                    `${server.serverId} missing ${expected.nick} after recovery`
                );
            }

            pass(
                `${server.serverId} channel state restored after ACK timeout`
            );
        }

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.topic === INITIAL_TOPIC
            );
        }, 'TOPIC restored after automatic CHANNEL_STATE recovery');

        for (const server of SERVERS) {
            const snapshot = await rpc(
                workers.get(server.serverId),
                'snapshot'
            );

            assert.equal(snapshot.topic, INITIAL_TOPIC);
            pass(`${server.serverId} retained TOPIC after reconnect`);
        }

        log('ACK TIMEOUT RECOVERY: ALL PASS');

        // ====================================================
        // +t AUTHORIZATION
        // ====================================================

        await rpc(workers.get('iris-01'), 'enable-topic-mode');
        await rpc(workers.get('iris-01'), 'send-state');

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.modes.includes('t') &&
                snapshot.operators.some(operator =>
                    operator.clientId === 'ninni-id' &&
                    operator.serverId === 'iris-01'
                )
            );
        }, '+t mode and Ninni operator privilege synchronized');

        pass('+t and operator privilege synchronized');

        // Niinuska ei ole operaattori. TOPIC pitää hylätä
        // vastaanottavilla palvelimilla yhteyksiä katkaisematta.
        const REJECTED_TOPIC =
            'This TOPIC change must be rejected';

        await rpc(workers.get('iris-02'), 'set-topic', {
            topic: REJECTED_TOPIC
        });

        await sleep(500);

        for (const serverId of ['iris-01', 'iris-03']) {
            const snapshot = await rpc(
                workers.get(serverId),
                'snapshot'
            );

            assert.equal(
                snapshot.topic,
                INITIAL_TOPIC,
                `${serverId} accepted unauthorized TOPIC`
            );

            pass(`${serverId} rejected unauthorized TOPIC`);
        }

        const expectedPeers = {
            'iris-01': ['iris-02'],
            'iris-02': ['iris-01', 'iris-03'],
            'iris-03': ['iris-02']
        };

        for (const [serverId, peers] of Object.entries(expectedPeers)) {
            const snapshot = await rpc(
                workers.get(serverId),
                'snapshot'
            );

            assert.deepEqual(
                [...snapshot.connectedPeers].sort(),
                [...peers].sort(),
                `${serverId} lost an S2S connection after TOPIC rejection`
            );

            pass(`${serverId} S2S connections remained active`);
        }

        // Ninni on operaattori. Hänen TOPIC-muutoksensa pitää hyväksyä.
        const AUTHORIZED_TOPIC =
            'Authorized TOPIC change by Ninni';

        await rpc(workers.get('iris-01'), 'set-topic', {
            topic: AUTHORIZED_TOPIC
        });

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.topic === AUTHORIZED_TOPIC
            );
        }, 'authorized operator TOPIC propagated to all servers');

        for (const server of SERVERS) {
            const snapshot = await rpc(
                workers.get(server.serverId),
                'snapshot'
            );

            assert.equal(snapshot.topic, AUTHORIZED_TOPIC);
            pass(`${server.serverId} accepted operator TOPIC`);
        }

        log('TOPIC AUTHORIZATION: ALL PASS');

        // ====================================================
        // PART PROPAGATION
        // ====================================================

        await rpc(
            workers.get('iris-02'),
            'part'
        );

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.members.length === 2 &&
                !snapshot.members.some(member =>
                    member.clientId === 'niinuska-id'
                )
            );
        }, 'PART propagated to all three servers');

        for (const server of SERVERS) {
            const snapshot = await rpc(
                workers.get(server.serverId),
                'snapshot'
            );

            assert.equal(snapshot.members.length, 2);

            assert.ok(
                !snapshot.members.some(member =>
                    member.clientId === 'niinuska-id'
                )
            );

            pass(`${server.serverId} reflects Niinuska PART`);
        }

        log('THREE SERVER TCP INTEGRATION: ALL PASS');

    } finally {
        for (const worker of workers.values()) {
            if (worker.exitCode !== null) {
                continue;
            }

            try {
                await rpc(worker, 'stop');
            } catch {
                worker.kill('SIGTERM');
            }
        }
    }
}

if (process.argv[2] === '--worker') {
    runWorker().catch(error => {
        console.error('[WORKER FAIL]', error.stack || error);
        process.exit(1);
    });
} else {
    runParentTest().catch(error => {
        console.error('[FAIL]', error.stack || error);
        process.exitCode = 1;
    });
}
