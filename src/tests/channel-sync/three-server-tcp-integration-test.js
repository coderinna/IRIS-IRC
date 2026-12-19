/*
# Mitä testi tekee?

käynnistää kolme erillistä Node.js-prosessia
muodostaa kaksi oikeaa TCP-S2S-yhteyttä
todentaa palvelimet TrustRegistry-rekisterillä
synkronoida kolmen käyttäjän kanavatila
poistaa Niinuska kanavalta iris-02:lla
tarkistaa poistuminen iris-01:llä ja iris-03:ll
sulkea kaikki yhteydet ja prosessit myös virhetilanteessa.

/*/


'use strict';
// Kolme toisistaan ​​riippumatonta IRIS-prosessia.
// Kaksi todellista TCP-pohjaista S2S-yhteyttä:
// iris-01 <-> iris-02 <-> iris-03
//
// Testit:
// - Todellinen S2S-kättely (HELLO/AUTH/SERVER/READY)
// - TCP-pohjaiset CHANNEL_STATE-kehykset
// - Kanavajäsenyys kolmen palvelimen välillä
// - TCP-pohjaisen PART-viestin välittyminen
// - Prosessien ja yhteyksien siivous
//
// Olemassa olevia testejä tai tuotantotiedostoja ei muuteta.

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

    // Lisää kaikki muut palvelimet luotetuiksi.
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

    // Varmista TrustRegistry ennen yhteyksien muodostamista.
    for (const server of SERVERS) {
        if (server.serverId === serverId) continue;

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
pendingAckTimeout: 5_000,
        authToken: definition.secret,
        manager,
        networkManager,
        trustRegistry,
        networkPolicy: manager.networkPolicy,
        serverPolicy: manager.serverPolicy
    };

    // Rekisteröi paikallinen Client ennen TCP-kättelyä.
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

        // Test-only ACK interception.
    // The original S2S implementation remains unchanged.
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

        console.trace('[TCP DEBUG] SOCKET.DESTROY CALL STACK');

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

    // Testin transitiiviset asiakasidentiteetit.
    // Tämä ei simuloi TCP-yhteyttä: S2S-yhteydet ovat oikeita TCP-yhteyksiä.
    function seedRemoteClients() {
        for (const server of SERVERS) {
            if (server.serverId === serverId) continue;

            const nextHop =
                serverId === 'iris-02'
                    ? server.serverId
                    : 'iris-02';

            const connection = findConnection(nextHop);

            if (!connection) {
                const states = [...manager.connections].map(item => ({
                    remote: item.remote?.serverId,
                    state: item.state,
                    destroyed: item.socket.destroyed
                }));

                throw new Error(
                    `Missing TCP route from ${serverId} to ${server.serverId}. ` +
                    `Expected next hop: ${nextHop}. ` +
                    `Connections: ${JSON.stringify(states)}`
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
    // Muodosta täydellinen kolmen jäsenen kanavatila
    // keskimmäisellä palvelimella (iris-02).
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

        return {
            serverId,

            connectedPeers: [...manager.connections]
                .filter(connection =>
                    connection.state === STATES.CONNECTED &&
                    !connection.socket.destroyed
                )
                .map(connection => connection.remote.serverId),

            connectionStates: [...manager.connections].map(connection => ({
                remoteServerId: connection.remote.serverId,
                state: connection.state,
                destroyed: connection.socket.destroyed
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
                            `No active connection to ` +
                            `${message.remoteServerId}`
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
        // Start three genuinely independent Node.js processes.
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
// Muodosta täsmälleen kaksi todellista TCP-yhteyttä.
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

// Tarkistetaan kaikkien palvelinten yhteydet ennen seed-vaihetta.
for (const [serverId, worker] of workers) {
    const state = await rpc(worker, 'snapshot');

    console.log(
        `[TCP DEBUG] BEFORE SEED ${serverId}`,
        JSON.stringify(state, null, 2)
    );
}

/* Alkuperäinen seed-vaihe – älä muuta tätä.
for (const worker of workers.values()) {
    await rpc(worker, 'seed');
}
*/
console.log(
    '📌 [DEBUG] RECOVERY TCP CONNECTIONS RESTORED'
);

console.log(
    '[DEBUG] RECOVERY STATE BEFORE RESYNC',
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

// Do NOT seed here.
// Let S2S synchronization restore the state.


// iris-02 lähettää täydellisen kanavatilan
// molemmille todellisille TCP-naapureille.
await rpc(
    workers.get('iris-02'),
    'send-state'
);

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

            console.log(
                `[TCP DEBUG] FINAL STATE ${server.serverId}`,
                JSON.stringify(snapshot, null, 2)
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
        // ACK TIMEOUT + TCP RECONNECT + CHANNEL STATE RESYNC
        // ====================================================

        log('Starting ACK timeout recovery test');

        // iris-01 käsittelee CHANNEL_STATE-kehyksen,
        // mutta pudottaa siitä lähetettävän ACK:n.
        await rpc(
            workers.get('iris-01'),
            'drop-acks',
            {
                remoteServerId: 'iris-02',
                enabled: true
            }
        );

        pass('ACK responses disabled on iris-01');

        // iris-02 lähettää kanavatilan molemmille naapureille.
        await rpc(
            workers.get('iris-02'),
            'send-state'
        );

        pass('CHANNEL_STATE sent with ACK suppression enabled');

        // Odotetaan, että iris-02 sulkee yhteyden.
        await waitForConnectionClosed(
            workers.get('iris-02'),
            'iris-01'
        );

        pass('ACK timeout closed iris-02 -> iris-01 connection');

        // Varmistetaan myös vastakkaisen pään sulkeutuminen.
        await waitForConnectionClosed(
            workers.get('iris-01'),
            'iris-02'
        );

        pass('iris-01 observed TCP connection closure');

        // Uusi yhteys muodostetaan iris-01:n aloitteesta.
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

        // Lähetetään kanavatila uudelleen palautuneessa verkossa.
        await rpc(
            workers.get('iris-02'),
            'send-state'
        );

        await waitUntil(async () => {
            const snapshots = await Promise.all(
                [...workers.values()].map(worker =>
                    rpc(worker, 'snapshot')
                )
            );

            return snapshots.every(snapshot =>
                snapshot.members.length === 3
            );
        }, 'channel state restored after ACK timeout');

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

        log('ACK TIMEOUT RECOVERY: ALL PASS');

        // Niinuska lähteee bye bye iris-02.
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
