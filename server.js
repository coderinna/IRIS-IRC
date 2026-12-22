
'use strict';

// --------------------------------------------------
// IMPORTS
// --------------------------------------------------

const {
    createClientConnectionHandler,
    createIrcServers
} = require('./src/client/irc-server');

const config = require('./config/config');
const Core = require('./src/core');
const events = require('./src/events');

const connectS2S = require('./src/s2s/connector/connect.js');
const { createCommandRouter } = require('./src/commands/router');

const S2SManager = require('./src/s2s/manager/manager.js');
const NetworkManager = require('./src/s2s/network-manager/network-manager.js');
const S2SListener = require('./src/s2s/listener/server.js');

const {
    TrustRegistry
} = require('./src/s2s/security');

// Authentication
const AccountStore = require('./src/auth/account-store');
const PasswordService = require('./src/auth/password-service');
const AuthService = require('./src/auth/auth-service');

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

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

const S2S_PEER_SERVER_ID =
    process.env.S2S_PEER_SERVER_ID || 'iris-01';

// --------------------------------------------------
// CORE
// --------------------------------------------------

const core = new Core(SERVER_NAME);

const status = require('./src/services/status');

require('./src/services/logger');
require('./src/services/metrics');

const networkManager = new NetworkManager();

// --------------------------------------------------
// IRC ACCOUNT AUTHENTICATION
// --------------------------------------------------

const accountStore = new AccountStore();

const passwordService = new PasswordService();

const authService = new AuthService({
    accountStore,
    passwordService,
    maxAttempts: 5
});

// --------------------------------------------------
// S2S TRUST
// --------------------------------------------------

const trustRegistry = new TrustRegistry();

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
    events,
    authService
});

// --------------------------------------------------
// SHARED IRC CLIENT CONNECTION HANDLER
// --------------------------------------------------

const handleClientConnection = createClientConnectionHandler({
    core,
    events,
    serverId: S2S_SERVER_ID,
    routeCommand
});

// --------------------------------------------------
// IRC TCP AND TLS SERVERS
// --------------------------------------------------

const {
    tcpServer: server,
    tlsServer
} = createIrcServers({
    host: HOST,
    port: PORT,
    tlsHost: TLS_HOST,
    tlsPort: TLS_PORT,
    certPath: TLS_CERT_PATH,
    keyPath: TLS_KEY_PATH,
    onConnection: handleClientConnection
});

// --------------------------------------------------
// IRC SERVER ERROR HANDLERS
// --------------------------------------------------

server.on('error', error => {
    console.error(
        '[IRC TCP] Server error:',
        error.message
    );

    process.exitCode = 1;
});

if (tlsServer) {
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

        process.exitCode = 1;
    });
}

// --------------------------------------------------
// S2S LISTENER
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

// --------------------------------------------------
// SERVER STARTUP
// --------------------------------------------------

async function startServer() {
    try {
        // Account database must be ready before accepting clients.
        await accountStore.initialize();

        console.log(
            '[IRC AUTH] Account store initialized.'
        );

        // --------------------------------------------------
        // START IRC TCP
        // --------------------------------------------------

        server.listen(PORT, HOST, () => {
            console.log('══════════════════════════════════════════════════════════════');

            console.log(
                '\x1b[36m%s\x1b[0m',
                '  ___  ____   ___  ____  '
            );

            console.log(
                '\x1b[36m%s\x1b[0m',
                ' |_ _| |  _ \\ |_ _|/ ___| '
            );

            console.log(
                '\x1b[36m%s\x1b[0m',
                '  | |  | |_) | | | \\___ \\  '
            );

            console.log(
                '\x1b[36m%s\x1b[0m',
                '  | |  |  _ <  | |  ___) | '
            );

            console.log(
                '\x1b[36m%s\x1b[0m',
                ' |___|_| |_|\\_\\|___||____/  '
            );

            console.log('🌸 ✨  I R I S   I R C D  ✨🌸');
            console.log('⚙️  IRC Daemon, v1.0.0 Stable');
            console.log(`🚀  IRC TCP: ${HOST}:${PORT}`);

            // --------------------------------------------------
            // START IRC TLS
            // --------------------------------------------------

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
        // START S2S LISTENER
        // --------------------------------------------------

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
    } catch (error) {
        console.error(
            '[IRC STARTUP] Initialization failed:',
            error.message
        );

        process.exitCode = 1;
    }
}

// --------------------------------------------------
// START APPLICATION
// --------------------------------------------------

startServer();
