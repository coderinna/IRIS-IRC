// src/client/irc-server.js

'use strict';

const net = require('net');
const tls = require('tls');
const fs = require('fs');

const Client = require('./client');
const { parseLine } = require('../utilities/parser.js');

function createClientConnectionHandler({
    core,
    events,
    serverId,
    routeCommand
}) {
    if (!core || !events || !serverId || typeof routeCommand !== 'function') {
        throw new TypeError(
            'core, events, serverId and routeCommand are required'
        );
    }

    return function handleClientConnection(socket) {
        const client = new Client(
            socket,
            core,
            events,
            serverId
        );

        socket.setNoDelay(true);

        socket.on('data', data => {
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
    };
}

function createIrcServers({
    host = '0.0.0.0',
    port = 6667,
    tlsHost = host,
    tlsPort = 6697,
    certPath = null,
    keyPath = null,
    onConnection
}) {
    if (typeof onConnection !== 'function') {
        throw new TypeError('onConnection must be a function');
    }

    if (Boolean(certPath) !== Boolean(keyPath)) {
        throw new Error(
            'Both TLS certificate and key paths are required'
        );
    }

    const tcpServer = net.createServer(onConnection);

    let tlsServer = null;

    if (certPath && keyPath) {
        const tlsOptions = {
            cert: fs.readFileSync(certPath),
            key: fs.readFileSync(keyPath),
            minVersion: 'TLSv1.2'
        };

        tlsServer = tls.createServer(
            tlsOptions,
            onConnection
        );
    }

    return {
        tcpServer,
        tlsServer,
        host,
        port,
        tlsHost,
        tlsPort
    };
}

module.exports = {
    createClientConnectionHandler,
    createIrcServers
};