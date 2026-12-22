
// node server.js - nodemon server.js

const net = require('net');
const tls = require('tls');
const fs = require('fs');

const config = require('./config/config');
const Core = require('./src/core');
const Client = require('./src/client/client');
const { parseLine } = require('./src/utilities/parser.js');
const events = require('./src/events');
const connectS2S = require('./src/s2s/connector/connect.js');
const { createCommandRouter } = require('./src/commands/router');
const S2SManager = require('./src/s2s/manager/manager.js');
const NetworkManager = require('./src/s2s/network-manager/network-manager.js');
const S2SListener = require('./src/s2s/listener/server.js');

const {
    TrustRegistry
} = require('./src/s2s/security');

const { server: serverConfig } = config;

// --------------------------------------------------
// IRC CLIENT CONFIGURATION
// --------------------------------------------------

const PORT = Number(process.env.PORT || serverConfig.port);
const HOST = serverConfig.host;

const TLS_PORT = Number(process.env.TLS_PORT || 6697);
const TLS_HOST = process.env.TLS_HOST || HOST;

const TLS_CERT_PATH = process.env.TLS_CERT_PATH || null;
const TLS_KEY_PATH = process.env.TLS_KEY_PATH || null;

const SERVER_NAME = serverConfig.name;

// --------------------------------------------------
// S2S CONFIGURATION - UNCHANGED
// --------------------------------------------------

const S2S_PEER_HOST = process.env.S2S_PEER_HOST || null;

const S2S_PEER_PORT = process.env.S2S_PEER_PORT
    ? Number(process.env.S2S_PEER_PORT)
    : null;

const S2S_PORT = Number(process.env.S2S_PORT || 7001);
const S2S_HOST = process.env.S2S_HOST || '127.0.0.1';

const S2S_SERVER_ID = process.env.SERVER_ID || 'iris-01';

const S2S_SERVER_NAME =
    process.env.SERVER_NAME || `${S2S_SERVER_ID}.local`;

const S2S_SERVER_VERSION =
    process.env.SERVER_VERSION || 'iris-irc/0.1';

const S2S_SERVER_ROLE =
    process.env.SERVER_ROLE || 'hub';

const S2S_AUTH_TOKEN =
    process.env.S2S_AUTH_TOKEN || 'dev-secret';

// --------------------------------------------------
// CORE
// --------------------------------------------------

const core = new Core(SERVER_NAME);

const status = require('./src/services/status');

require('./src/services/logger');
require('./src/services/metrics');

const networkManager = new NetworkManager();

// --------------------------------------------------
// S2S TRUST
// --------------------------------------------------

const trustRegistry = new TrustRegistry();

const S2S_PEER_SERVER_ID =
    process.env.S2S_PEER_SERVER_ID || 'iris-01';

trustRegistry.addServer({
    serverId: S2S_PEER_SERVER_ID,
    secret: S2S_AUTH_TOKEN,
    permissions: {
        connect: true,
        introduce: true,
        route: true,
        sync: true
    }
});

// --------------------------------------------------
// S2S MANAGER
// --------------------------------------------------

const s2sManager = new S2SManager({
    serverId: S2S_SERVER_ID,
    serverName: S2S_SERVER_NAME,
    trustRegistry,
    networkManager,

    getLocalClientByNick:
        core.getClientByNick.bind(core),

    getLocalClientById:
        core.getClientById.bind(core),

    getLocalChannels:
        core.getChannels.bind(core)
});

// --------------------------------------------------
// IRC COMMAND ROUTER
// --------------------------------------------------

const routeCommand = createCommandRouter({
    serverName: SERVER_NAME,
    core,
    status,

    registerClient:
        core.registerClient.bind(core),

    getOrCreateChannel:
        core.getOrCreateChannel.bind(core),

    getChannel:
        core.getChannel.bind(core),

    deleteChannel:
        core.deleteChannel.bind(core),

    getClientByNick:
        core.getClientByNick.bind(core),

    getRemoteClientByNick:
        s2sManager.remoteClients.getByNick.bind(
            s2sManager.remoteClients
        ),

    removeClient:
        core.removeClient.bind(core),

    networkManager,
    events
});

// --------------------------------------------------
// SHARED IRC CLIENT CONNECTION HANDLER
// --------------------------------------------------

function handleClientConnection(socket) {
    const client = new Client(
        socket,
        core,
        events,
        S2S_SERVER_ID
    );

    socket.setNoDelay(true);

    socket.on('data', data => {
        console.log(
            '🔥 [IRC] RAW:',
            JSON.stringify(data.toString())
        );

        const lines = data.toString().split(/\r?\n/);

        for (const line of lines) {
            if (!line) continue;

            try {
                const parsed = parseLine(line);

                if (!parsed) continue;

                routeCommand(client, parsed);

            } catch (error) {
                console.error(
                    '[IRC] Command error:',
                    error.message
                );
            }
        }
    });

    socket.on('error', error => {
        console.error(
            '[IRC] Client socket error:',
            error.message
        );
    });
}

// --------------------------------------------------
// STANDARD IRC TCP SERVER - PORT 6667
// --------------------------------------------------

const server = net.createServer(handleClientConnection);

// --------------------------------------------------
// IRC TLS SERVER - PORT 6697
// --------------------------------------------------

let tlsServer = null;

if (TLS_CERT_PATH && TLS_KEY_PATH) {
    try {
        const tlsOptions = {
            cert: fs.readFileSync(TLS_CERT_PATH),
            key: fs.readFileSync(TLS_KEY_PATH),
            minVersion: 'TLSv1.2'
        };

        tlsServer = tls.createServer(
            tlsOptions,
            handleClientConnection
        );

        tlsServer.on('tlsClientError', error => {
            console.error(
                '[IRC TLS] Handshake error:',
                error.message
            );
        });

        tlsServer.on('error', error => {
            console.error(
                '[IRC TLS] Server error:',
                error.message
            );
        });

    } catch (error) {
        console.error(
            '[IRC TLS] Failed to load TLS certificate:',
            error.message
        );

        process.exit(1);
    }
} else if (TLS_CERT_PATH || TLS_KEY_PATH) {
    console.error(
        '[IRC TLS] Both TLS_CERT_PATH and TLS_KEY_PATH are required.'
    );

    process.exit(1);
}

// --------------------------------------------------
// START IRC TCP SERVER
// --------------------------------------------------

server.on('error', error => {
    console.error('[IRC TCP] Server error:', error.message);
    process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
    console.log('══════════════════════════════════════════════════════════════');
    console.log('\x1b[36m%s\x1b[0m', '  ___  ____   ___  ____  ');
    console.log('\x1b[36m%s\x1b[0m', ' |_ _| |  _ \\ |_ _|/ ___| ');
    console.log('\x1b[36m%s\x1b[0m', '  | |  | |_) | | | \\___ \\  ');
    console.log('\x1b[36m%s\x1b[0m', '  | |  |  _ <  | |  ___) | ');
    console.log('\x1b[36m%s\x1b[0m', ' |___|_| |_|\\_\\|___||____/  ');
    console.log('🌸 ✨  I R I S   I R C D  ✨🌸');
    console.log('⚙️  IRC Daemon, v1.0.0 Stable');
    console.log(`🚀  IRC TCP: ${HOST}:${PORT}`);

    if (tlsServer) {
        tlsServer.listen(TLS_PORT, TLS_HOST, () => {
            console.log(
                `🔐 IRC TLS: ${TLS_HOST}:${TLS_PORT}`
            );
        });
    } else {
        console.log(
            '[IRC TLS] Disabled - certificate and key not configured.'
        );
    }

    console.log('══════════════════════════════════════════════════════════════');
});

// --------------------------------------------------
// S2S LISTENER - UNCHANGED
// --------------------------------------------------

const s2sListener = new S2SListener({
    host: S2S_HOST,
    port: S2S_PORT,
    serverId: S2S_SERVER_ID,
    serverName: S2S_SERVER_NAME,
    serverVersion: S2S_SERVER_VERSION,
    serverRole: S2S_SERVER_ROLE,
    capabilities: [
        'message-id',
        'multiserver',
        'channel-sync'
    ],
    authToken: S2S_AUTH_TOKEN,
    manager: s2sManager
});

s2sListener.start();

// --------------------------------------------------
// OPTIONAL OUTBOUND S2S CONNECTION
// --------------------------------------------------

if (S2S_PEER_HOST && S2S_PEER_PORT) {
    connectS2S({
        manager: s2sManager,
        networkManager,
        host: S2S_PEER_HOST,
        port: S2S_PEER_PORT,
        serverId: S2S_SERVER_ID,
        serverName: S2S_SERVER_NAME,
        serverVersion: S2S_SERVER_VERSION,
        serverRole: S2S_SERVER_ROLE,
        capabilities: [
            'message-id',
            'multiserver',
            'channel-sync'
        ],
        authToken: S2S_AUTH_TOKEN
    });
}