
'use strict';

// src/tests/channel-sync/three-server-kick-test.js
const handleKickCommand = require('../../commands/kick');

const assert = require('node:assert/strict');
const net = require('node:net');
const { fork } = require('node:child_process');
const crypto = require('node:crypto');

const NetworkManager = require('../../s2s/network-manager/network-manager');
const S2SManager = require('../../s2s/manager/manager');
const Channel = require('../../channel');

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

const events = require('../../events');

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

const CHANNEL_NAME = '#three-server-kick';
const TIMEOUT = 20000;

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitFor(
    condition,
    timeout = TIMEOUT,
    message = 'Condition not reached'
) {
    const started = Date.now();

    while (Date.now() - started < timeout) {
        if (await condition()) {
            return;
        }

        await delay(50);
    }

    throw new Error(message);
}

function createLocalClient(server) {
    return {
        id: server.clientId,
        nick: server.nick,
        user: server.nick.toLowerCase(),
        host: 'localhost',
        serverId: server.serverId,
        channels: new Set(),
        sent: [],
        send(message) {
            this.sent.push(message);
        }
    };
}


function createWorker(serverId) {
    const server = SERVERS.find(
        item => item.serverId === serverId
    );

    if (!server) {
        throw new Error(`Unknown server: ${serverId}`);
    }

    const networkManager = new NetworkManager();
    const trustRegistry = new TrustRegistry();

    // Luota muihin palvelimiin.
    for (const remote of SERVERS) {
        if (remote.serverId === serverId) {
            continue;
        }

        trustRegistry.addServer({
            serverId: remote.serverId,
            secret: remote.secret,
            permissions: {
                connect: true,
                introduce: true,
                route: true,
                sync: true
            }
        });
    }

    // Varmista TrustRegistry-rekisteröinnit.
    for (const remote of SERVERS) {
        if (remote.serverId === serverId) {
            continue;
        }

        const trusted = trustRegistry.getServer(
            remote.serverId
        );

        if (!trusted || trusted.secret !== remote.secret) {
            throw new Error(
                `TrustRegistry validation failed: ${serverId} -> ${remote.serverId}`
            );
        }
    }

    const localClient = {
        id: server.clientId,
        nick: server.nick,
        user: server.nick.toLowerCase(),
        host: 'localhost',
        serverId,
        channels: new Set(),
        sent: [],
        send(message) {
            this.sent.push(message);
        }
    };

    const localClients = new Map([
        [localClient.id, localClient]
    ]);

    const channel = new Channel(CHANNEL_NAME, serverId);
    channel.addClient(localClient);

    if (serverId === 'iris-01') {
        channel.addOperator(localClient);
    }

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
        version: '1.0.0',
        role: 'server',
        capabilities: [
            'message-id',
            'multiserver',
            'channel-sync'
        ],
        pendingAckTimeout: 5000,
        authToken: server.secret,
        manager,
        networkManager,
        trustRegistry,
        networkPolicy: DEFAULT_NETWORK_POLICY,
        serverPolicy: DEFAULT_SERVER_POLICY
    };

    // Rekisteröi paikallinen käyttäjä NetworkManageriin.
    // Älä käytä S2S:n handleClient-käsittelijää:
    // se on tarkoitettu etäasiakkaiden rekisteröintiin.
    const localEntry = {
        id: localClient.id,
        clientId: localClient.id,
        serverId,
        nick: localClient.nick,
        user: localClient.user,
        host: localClient.host,
        channels: new Set(),
        sent: [],
        send(message) {
            this.sent.push(message);
        }
    };

    networkManager.addClient(localEntry);

    networkManager.addClientToChannel(
        CHANNEL_NAME,
        localEntry
    );
    

    const listener = net.createServer(socket => {
        const connection = new S2SConnection(
            socket,
            connectionOptions
        );

        manager.addConnection(connection);
        connection.start();
    });

    let listeningPort = null;

    function findConnection(remoteServerId) {
        return [...manager.connections].find(connection => {
            return (
                connection.remote?.serverId === remoteServerId &&
                connection.state === STATES.CONNECTED
            );
        });
    }

    async function connectTo(remotePort, remoteServerId) {
        const socket = net.createConnection({
            host: '127.0.0.1',
            port: remotePort
        });

        const connection = new S2SConnection(
            socket,
            connectionOptions
        );

        manager.addConnection(connection);
        connection.start();

        await waitFor(
            () => Boolean(findConnection(remoteServerId)),
            TIMEOUT,
            `${serverId} failed to connect to ${remoteServerId}`
        );
    }

    function seedRemoteClients() {
        for (const remote of SERVERS) {
            if (remote.serverId === serverId) {
                continue;
            }

            const nextHop = serverId === 'iris-02'
                ? remote.serverId
                : 'iris-02';

            const connection = findConnection(nextHop);

            if (!connection) {
                throw new Error(
                    `${serverId}: missing route to ${remote.serverId} via ${nextHop}`
                );
            }

            let remoteClient = networkManager.getClient(
                remote.serverId,
                remote.clientId
            );

                  if (!remoteClient) {
                remoteClient = {
                    id: remote.clientId,
                    clientId: remote.clientId,
                    serverId: remote.serverId,
                    nick: remote.nick,
                    user: remote.nick.toLowerCase(),
                    host: 'localhost',
                    channels: new Set(),
                    sent: [],
                    send(message) {
                        this.sent.push(message);
                    }
                };

                networkManager.addClient(remoteClient);
            }

            // Varmista testiasiakkaan viestinvälitys.
            if (!Array.isArray(remoteClient.sent)) {
                remoteClient.sent = [];
            }

            if (typeof remoteClient.send !== 'function') {
                remoteClient.send = function (message) {
                    this.sent.push(message);
                };
            }

            // Päivitä aina seuraava S2S-hyppy.
            // Tämä vastaa vastaanottajan connection-validointia.
            remoteClient.connection = connection;
            
            if (typeof remoteClient.send !== 'function') {
    remoteClient.sent = remoteClient.sent || [];
    remoteClient.send = function (message) {
        this.sent.push(message);
    };
}
            else {
                remoteClient.connection = connection;
            }
        }
    }

    function addAllClientsToChannel() {
        for (const remote of SERVERS) {
            const client = networkManager.getClient(
                remote.serverId,
                remote.clientId
            );

            if (!client) {
                throw new Error(
                    `${serverId}: client not registered: ${remote.clientId}`
                );
            }

            networkManager.addClientToChannel(
                CHANNEL_NAME,
                client
            );
        }
    }

  function sendChannelState() {
    addAllClientsToChannel();

    const networkChannel = networkManager.getChannel(
        CHANNEL_NAME
    );

    // Ninnin operaattorioikeuden pitää olla myös
    // NetworkManagerin kanavassa ennen tilannekuvaa.
const kicker = networkManager.getClient('iris-01', 'ninni-id');

if (!kicker) {
    throw new Error(
        `KICK operator is missing from NetworkManager on ${serverId}`
    );
}

networkChannel.addOperator(kicker);
    const members = [...networkChannel.clients].map(client => ({
        clientId: client.clientId || client.id,
        serverId: client.serverId,
        nick: client.nick,
        user: client.user,
        host: client.host
    }));

  const state = networkChannel.getState();

state.operators = [...networkChannel.operators].map(client => ({
    serverId: client.serverId,
    clientId: client.clientId || client.id
}));

state.voiced = [...networkChannel.voiced].map(client => ({
    serverId: client.serverId,
    clientId: client.clientId || client.id
}));

    for (const connection of manager.connections) {
        if (connection.state !== STATES.CONNECTED) {
            continue;
        }

        const messageId = crypto.randomBytes(16);
        const sequence = connection.nextSendSequence();

        const frame = encodeChannelState(
            {
                channel: CHANNEL_NAME,
                state,
                servers: networkChannel.getServers(),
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
        const networkChannel = networkManager.getChannel(
            CHANNEL_NAME
        );

        const members = networkChannel
            ? [...networkChannel.clients].map(client => ({
                id: client.clientId || client.id,
                nick: client.nick,
                serverId: client.serverId
            }))
            : [];

        const localMembers = channel
            .getMembers()
            .map(client => ({
                id: client.id,
                nick: client.nick,
                serverId: client.serverId
            }));

        return {
            serverId,

            connectedPeers: [...manager.connections]
                .filter(connection => {
                    return connection.state === STATES.CONNECTED;
                })
                .map(connection => connection.remote?.serverId)
                .filter(Boolean),

            pendingAckCount: [...manager.connections]
                .reduce((sum, connection) => {
                    return sum + (
                        connection.pendingAcks?.size || 0
                    );
                }, 0),

            members,
            localMembers,
            localSent: localClient.sent,

            localClientPresent: Boolean(
                networkManager.getClient(
                    serverId,
                    localClient.id
                )
            )
        };
    }

    async function stop() {
        for (const connection of manager.connections) {
            connection.socket?.destroy();
        }

        await new Promise(resolve => {
            if (!listener.listening) {
                resolve();
                return;
            }

            listener.close(resolve);
        });
    }

    return {
        server,
        manager,
        networkManager,
        localClient,
        channel,
        listener,

        get port() {
            return listeningPort;
        },

        async listen() {
            await new Promise((resolve, reject) => {
                listener.once('error', reject);

                listener.listen(0, '127.0.0.1', () => {
                    listener.removeListener('error', reject);
                    listeningPort = listener.address().port;
                    resolve();
                });
            });
        },

        connectTo,
        findConnection,
        seedRemoteClients,
        sendChannelState,
        snapshot,
        stop
    };
}


// -----------------------------------------------------------------------------
// Worker process
// -----------------------------------------------------------------------------

async function runWorker() {
    const serverId = process.argv[3];
    let worker;

    try {
        worker = createWorker(serverId);
        await worker.listen();

        process.send({
            type: 'ready',
            serverId,
            port: worker.port
        });

        process.on('message', async message => {
            try {
                switch (message.command) {
                    case 'connect':
                        await worker.connectTo(
                            message.port,
                            message.remoteServerId
                        );
                        process.send({
                            id: message.id,
                            result: true
                        });
                        break;

                    case 'seed':
                        worker.seedRemoteClients();
                        process.send({
                            id: message.id,
                            result: true
                        });
                        break;

                    case 'send-state':
                        worker.sendChannelState();
                        process.send({
                            id: message.id,
                            result: true
                        });
                        break;

                    case 'snapshot':
                        process.send({
                            id: message.id,
                            result: worker.snapshot()
                        });
                        break;

case 'kick': {
    if (serverId !== 'iris-01') {
        throw new Error('KICK must originate from iris-01');
    }

    const kicker = worker.networkManager.getClient(
        'iris-01',
        'ninni-id'
    );

    const target = worker.networkManager.getClient(
        'iris-03',
        'nipukka-id'
    );

    const channel = worker.networkManager.getChannel(
        CHANNEL_NAME
    );

    if (!kicker || !target || !channel) {
        throw new Error('KICK test state is incomplete');
    }

    for (const client of channel.clients) {
        if (typeof client.send !== 'function') {
            client.sent = client.sent || [];
            client.send = function (message) {
                this.sent.push(message);
            };
        }
    }
    // KICK-komennon käyttämän verkkokanavan pitää tunnistaa
    // alkuperäinen käyttäjä operaattoriksi.
    channel.addOperator(kicker);

    const result = handleKickCommand(
        kicker,
        CHANNEL_NAME,
        target.nick,
        'Integration test KICK',
        name => name === CHANNEL_NAME ? channel : null,
        nick => nick === kicker.nick ? kicker : null,
        nick => nick === target.nick ? target : null,
        `${serverId}.local`,
        () => {}
    );

    process.send({
        id: message.id,
        result: result !== false
    });

    break;
}

                    case 'stop':
                        await worker.stop();
                        process.send({
                            id: message.id,
                            result: true
                        });
                        setTimeout(() => process.exit(0), 50);
                        break;

                    default:
                        throw new Error(
                            `Unknown worker command: ${message.command}`
                        );
                }
            } catch (error) {
                process.send({
                    id: message.id,
                    error: error.message
                });
            }
        });

    } catch (error) {
        process.send({
            type: 'fatal',
            error: error.message
        });

        process.exit(1);
    }
}

// -----------------------------------------------------------------------------
// Parent process helpers
// -----------------------------------------------------------------------------

function startWorker(server) {
    return new Promise((resolve, reject) => {
        const child = fork(
            __filename,
            ['--worker', server.serverId],
            {
                stdio: ['ignore', 'inherit', 'inherit', 'ipc']
            }
        );

        const timeout = setTimeout(() => {
            reject(
                new Error(`Worker startup timeout: ${server.serverId}`)
            );
        }, TIMEOUT);

        child.on('message', message => {
            if (message.type === 'ready') {
                clearTimeout(timeout);
                resolve({
                    child,
                    server,
                    port: message.port
                });
            }

            if (message.type === 'fatal') {
                clearTimeout(timeout);
                reject(new Error(message.error));
            }
        });

        child.once('error', error => {
            clearTimeout(timeout);
            reject(error);
        });

        child.once('exit', code => {
            if (code !== 0) {
                clearTimeout(timeout);
                reject(
                    new Error(
                        `${server.serverId} exited unexpectedly: ${code}`
                    )
                );
            }
        });
    });
}

let rpcSequence = 0;

function rpc(worker, command, args = {}) {
    const id = ++rpcSequence;

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            worker.child.removeListener('message', onMessage);
            reject(
                new Error(
                    `RPC timeout: ${worker.server.serverId} ${command}`
                )
            );
        }, TIMEOUT);

        function onMessage(message) {
            if (message.id !== id) {
                return;
            }

            clearTimeout(timeout);
            worker.child.removeListener('message', onMessage);

            if (message.error) {
                reject(new Error(message.error));
                return;
            }

            resolve(message.result);
        }

        worker.child.on('message', onMessage);

        worker.child.send({
            id,
            command,
            ...args
        });
    });
}

async function stopWorkers(workers) {
    await Promise.all(
        workers.map(async worker => {
            try {
                await rpc(worker, 'stop');
            } catch {
                worker.child.kill('SIGTERM');
            }
        })
    );

    await Promise.all(
        workers.map(worker => {
            return new Promise(resolve => {
                if (worker.child.exitCode !== null) {
                    resolve();
                    return;
                }

                worker.child.once('exit', resolve);
                setTimeout(() => {
                    worker.child.kill('SIGKILL');
                    resolve();
                }, 3000);
            });
        })
    );
}

// -----------------------------------------------------------------------------
// Integration test
// -----------------------------------------------------------------------------

async function runTest() {
    console.log('========================================');
    console.log(' IRIS THREE-SERVER KICK TCP TEST');
    console.log('========================================');

    const workers = [];

    try {
        for (const server of SERVERS) {
            workers.push(await startWorker(server));
        }

        const [a, b, c] = workers;

        // A <-> B
        await rpc(a, 'connect', {
            port: b.port,
            remoteServerId: 'iris-02'
        });

        // B <-> C
        await rpc(b, 'connect', {
            port: c.port,
            remoteServerId: 'iris-03'
        });

        await waitFor(async () => {
            const [sa, sb, sc] = await Promise.all([
                rpc(a, 'snapshot'),
                rpc(b, 'snapshot'),
                rpc(c, 'snapshot')
            ]);

            return (
                sa.connectedPeers.includes('iris-02') &&
                sb.connectedPeers.includes('iris-01') &&
                sb.connectedPeers.includes('iris-03') &&
                sc.connectedPeers.includes('iris-02')
            );
        }, TIMEOUT, 'Three-server topology did not become ready');

        // Rekisteröi etäasiakkaat ja niiden reitit.
        for (const worker of workers) {
            await rpc(worker, 'seed');
        }

        // Synkronoi kanavan jäsenet kaikille palvelimille.
        for (const worker of workers) {
            await rpc(worker, 'send-state');
        }

        await waitFor(async () => {
            const snapshots = await Promise.all(
                workers.map(worker => rpc(worker, 'snapshot'))
            );

            return snapshots.every(snapshot => {
                return snapshot.members.length === 3;
            });
        }, TIMEOUT, 'Channel membership did not synchronize');

        console.log('[PASS] Three-server TCP topology established');
        console.log('[PASS] All three clients synchronized');

        // Varmista ennen KICKiä, että C:n paikallinen käyttäjä on kanavassa.
        const beforeC = await rpc(c, 'snapshot');

        assert(
            beforeC.localMembers.some(member => member.id === 'nipukka-id'),
            'C local user must be a channel member before KICK'
        );

        // KICK A:lta C:n käyttäjään B:n kautta.
        await rpc(a, 'kick');

        // Odota, että KICK on käsitelty kaikilla kolmella palvelimella.
        await waitFor(async () => {
            const snapshots = await Promise.all(
                workers.map(worker => rpc(worker, 'snapshot'))
            );

            return snapshots.every(snapshot => {
                return !snapshot.members.some(
                    member => member.id === 'nipukka-id'
                );
            });
        }, TIMEOUT, 'KICK did not propagate to all servers');

        const [afterA, afterB, afterC] = await Promise.all(
            workers.map(worker => rpc(worker, 'snapshot'))
        );

        // Kohde poistettu jokaisen palvelimen verkkokanavasta.
        for (const snapshot of [afterA, afterB, afterC]) {
            assert(
                !snapshot.members.some(member => member.id === 'nipukka-id'),
                `${snapshot.serverId}: kicked user remains in network channel`
            );
        }

        console.log('[PASS] KICK propagated A -> B -> C');
        console.log('[PASS] Kicked client removed from all network channel states');

        // C:n paikallinen käyttäjä poistuu myös paikallisesta kanavasta.
        assert(
            !afterC.localMembers.some(member => member.id === 'nipukka-id'),
            'C local channel must no longer contain the kicked user'
        );

        console.log('[PASS] C local channel membership removed');

        // Kaikki palvelimet säilyttävät yhteytensä.
        assert(
            afterA.connectedPeers.includes('iris-02'),
            'A-B connection must remain active'
        );

        assert(
            afterB.connectedPeers.includes('iris-01') &&
            afterB.connectedPeers.includes('iris-03'),
            'B must retain both connections'
        );

        assert(
            afterC.connectedPeers.includes('iris-02'),
            'B-C connection must remain active'
        );

        console.log('[PASS] All S2S connections remain active');

        // KICK-ilmoituksen pitää saapua C:n paikalliselle käyttäjälle.
        // Kohde on KICKin jälkeen poistettu kanavasta, joten ilmoitus
        // lähetetään paikallisille jäljelle jääneille jäsenille.
        assert(
            afterC.localSent.some(message => {
                return message.includes('KICK #three-server-kick Nipukka');
            }),
            'C local user should receive KICK notification'
        );

        console.log('[PASS] KICK notification delivered to C local user');

        // KICKin pitää olla käsitelty myös B:ssä, eikä se saa kiertää takaisin.
        assert.equal(
            afterA.members.length,
            2,
            'A should retain two channel members'
        );

        assert.equal(
            afterB.members.length,
            2,
            'B should retain two channel members'
        );

        assert.equal(
            afterC.members.length,
            2,
            'C should retain two channel members'
        );

        console.log('[PASS] No duplicate KICK membership changes');
        console.log('');
        console.log('RESULT: THREE-SERVER KICK TEST PASSED');

    } finally {
        await stopWorkers(workers);
    }
}

// -----------------------------------------------------------------------------
// Entry point
// -----------------------------------------------------------------------------

if (process.argv[2] === '--worker') {
    runWorker();
} else {
    runTest().catch(error => {
        console.error('');
        console.error('RESULT: THREE-SERVER KICK TEST FAILED');
        console.error(error);
        process.exitCode = 1;
    });
}
