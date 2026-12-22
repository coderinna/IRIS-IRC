
'use strict';

const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const Core = require('../../core');
const events = require('../../events');
const NetworkManager = require('../../s2s/network-manager/network-manager');
const { createCommandRouter } = require('../../commands/router');

const {
    createClientConnectionHandler,
    createIrcServers
} = require('../../client/irc-server');

const SERVER_NAME = 'irc.iris.local';
const SERVER_ID = 'integration-test';

const CERT_PATH = path.resolve(
    process.cwd(),
    'certs/irc-server.crt'
);

const KEY_PATH = path.resolve(
    process.cwd(),
    'certs/irc-server.key'
);

let passed = 0;
let failed = 0;

function test(name, callback) {
    return Promise.resolve()
        .then(callback)
        .then(() => {
            passed++;
            console.log(`[PASS] ${name}`);
        })
        .catch(error => {
            failed++;
            console.error(`[FAIL] ${name}`);
            console.error(error.stack || error.message);
        });
}

function createTestEnvironment() {
    const core = new Core(SERVER_NAME);
    const networkManager = new NetworkManager();

    const routeCommand = createCommandRouter({
        serverName: SERVER_NAME,
        core,
        status: {},
        registerClient: core.registerClient.bind(core),
        getOrCreateChannel: core.getOrCreateChannel.bind(core),
        getChannel: core.getChannel.bind(core),
        deleteChannel: core.deleteChannel.bind(core),
        getClientByNick: core.getClientByNick.bind(core),
        getRemoteClientByNick: () => null,
        removeClient: core.removeClient.bind(core),
        networkManager,
        events
    });

    const onConnection = createClientConnectionHandler({
        core,
        events,
        serverId: SERVER_ID,
        routeCommand
    });

    return {
        core,
        onConnection
    };
}

function listen(server) {
    return new Promise((resolve, reject) => {
        const onError = error => {
            server.removeListener('listening', onListening);
            reject(error);
        };

        const onListening = () => {
            server.removeListener('error', onError);
            resolve(server.address().port);
        };

        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(0, '127.0.0.1');
    });
}

function closeServer(server) {
    if (!server || !server.listening) {
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        server.close(error => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });
}

function connectTcp(port) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({
            host: '127.0.0.1',
            port
        });

        socket.setEncoding('utf8');

        socket.once('connect', () => resolve(socket));
        socket.once('error', reject);
    });
}

function connectTls(port) {
    return new Promise((resolve, reject) => {
        const socket = tls.connect({
            host: '127.0.0.1',
            port,
            ca: fs.readFileSync(CERT_PATH),
            servername: 'irc.iris.local',
            rejectUnauthorized: true
        });

        socket.setEncoding('utf8');

        socket.once('secureConnect', () => resolve(socket));
        socket.once('error', reject);
    });
}

function connectTlsWithoutTrustedCertificate(port) {
    return new Promise((resolve, reject) => {
        const socket = tls.connect({
            host: '127.0.0.1',
            port,
            servername: 'irc.iris.local',
            rejectUnauthorized: true
        });

        socket.once('secureConnect', () => {
            socket.destroy();
            reject(new Error(
                'TLS connection unexpectedly trusted an untrusted certificate'
            ));
        });

        socket.once('error', error => {
            resolve(error);
        });
    });
}

function waitForRegistration(socket, nick) {
    return new Promise((resolve, reject) => {
        let output = '';

        const timeout = setTimeout(() => {
            cleanup();
            reject(new Error(
                `Registration timeout for ${nick}. Received: ${output}`
            ));
        }, 5000);

        function cleanup() {
            clearTimeout(timeout);
            socket.removeListener('data', onData);
            socket.removeListener('error', onError);
        }

        function onError(error) {
            cleanup();
            reject(error);
        }

        function onData(data) {
            output += data;

            if (
                output.includes(` 001 ${nick} `) &&
                output.includes(` 376 ${nick} `)
            ) {
                cleanup();
                resolve(output);
            }
        }

        socket.on('data', onData);
        socket.once('error', onError);

        socket.write(
            `NICK ${nick}\r\n` +
            `USER ${nick} 0 * :Integration test\r\n`
        );
    });
}

async function runTransportTest({
    name,
    createConnection,
    tlsEnabled
}) {
    const environment = createTestEnvironment();

    const servers = createIrcServers({
        host: '127.0.0.1',
        port: 0,
        tlsHost: '127.0.0.1',
        tlsPort: 0,
        certPath: tlsEnabled ? CERT_PATH : null,
        keyPath: tlsEnabled ? KEY_PATH : null,
        onConnection: environment.onConnection
    });

    let socket;

    try {
        const port = await listen(
            tlsEnabled ? servers.tlsServer : servers.tcpServer
        );

        socket = await createConnection(port);

        const output = await waitForRegistration(
            socket,
            name
        );

        assert(output.includes(` 001 ${name} `));
        assert(output.includes(` 376 ${name} `));

        const registeredClient = [...environment.core.clients]
            .find(client => client.nick === name);

        assert(registeredClient);
        assert.strictEqual(registeredClient.registered, true);
        assert.strictEqual(registeredClient.isGuest, true);

    } finally {
        if (socket && !socket.destroyed) {
            socket.destroy();
        }

        await closeServer(servers.tcpServer);
        await closeServer(servers.tlsServer);
    }
}

async function testTlsDisabledWithoutCertificates() {
    const servers = createIrcServers({
        onConnection: () => {}
    });

    assert(servers.tcpServer);
    assert.strictEqual(servers.tlsServer, null);
}

async function testIncompleteTlsConfiguration() {
    assert.throws(
        () => createIrcServers({
            certPath: CERT_PATH,
            keyPath: null,
            onConnection: () => {}
        }),
        /Both TLS certificate and key paths are required/
    );

    assert.throws(
        () => createIrcServers({
            certPath: null,
            keyPath: KEY_PATH,
            onConnection: () => {}
        }),
        /Both TLS certificate and key paths are required/
    );
}

async function testInvalidCertificatePath() {
    const invalidCertPath = path.resolve(
        process.cwd(),
        'certs/does-not-exist.crt'
    );

    assert.throws(
        () => createIrcServers({
            certPath: invalidCertPath,
            keyPath: KEY_PATH,
            onConnection: () => {}
        }),
        error => error.code === 'ENOENT'
    );
}

async function testUntrustedTlsCertificate() {
    const servers = createIrcServers({
        host: '127.0.0.1',
        tlsHost: '127.0.0.1',
        certPath: CERT_PATH,
        keyPath: KEY_PATH,
        onConnection: () => {}
    });

    let socket;

    try {
        servers.tlsServer.on('tlsClientError', () => {});

        const port = await listen(servers.tlsServer);

        const error = await connectTlsWithoutTrustedCertificate(port);

        assert(error instanceof Error);
        assert(
            error.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
            error.code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
            error.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
            `Unexpected TLS error: ${error.code || error.message}`
        );

    } finally {
        if (socket && !socket.destroyed) {
            socket.destroy();
        }

        await closeServer(servers.tlsServer);
    }
}

async function main() {
    console.log('\nIRIS-IRC TCP/TLS integration tests\n');

    await test(
        'TCP connection and IRC guest registration',
        () => runTransportTest({
            name: 'TcpIntegration',
            createConnection: connectTcp,
            tlsEnabled: false
        })
    );

    await test(
        'TLS handshake and IRC guest registration',
        () => runTransportTest({
            name: 'TlsIntegration',
            createConnection: connectTls,
            tlsEnabled: true
        })
    );

    await test(
        'TLS disabled when certificates are omitted',
        testTlsDisabledWithoutCertificates
    );

    await test(
        'Incomplete TLS certificate configuration is rejected',
        testIncompleteTlsConfiguration
    );

    await test(
        'Invalid TLS certificate path is rejected',
        testInvalidCertificatePath
    );

    await test(
        'TLS rejects an untrusted server certificate',
        testUntrustedTlsCertificate
    );

    console.log('\n========================================');
    console.log(
        `[RESULT] TCP/TLS integration tests: ${passed}/${passed + failed}`
    );
    console.log('========================================\n');

    if (failed > 0) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});