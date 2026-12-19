// src/s2s/connection/handlers/quit.js

const crypto = require('crypto');

const {
    decodeQuit,
    encodeQuit
} = require('../../messages/quit');

module.exports = function handleQuit(
    connection,
    frame
) {
    try {
        const quit = decodeQuit(frame.payload);

        if (!connection.manager) {
            throw new Error('S2S manager is not available');
        }

        if (!connection.manager.networkManager) {
            throw new Error('Network manager is not available');
        }

        if (!connection.remote?.serverId) {
            throw new Error('Remote server identity is not available');
        }

        if (quit.serverId !== connection.remote.serverId) {
            throw new Error(
                'QUIT server ID does not match remote server'
            );
        }

        const manager = connection.manager;
        const networkManager = manager.networkManager;

        const client = networkManager.getClient(
            quit.serverId,
            quit.clientId
        );

        if (!client) {
            throw new Error(
                `Unknown remote client: ${quit.clientId}`
            );
        }

        if (client.connection !== connection) {
            throw new Error(
                'Remote client does not belong to this connection'
            );
        }

        const channels = [...networkManager.getChannels()];
        const localClients = new Set();

        // Kerää paikalliset vastaanottajat ennen jäsenyyksien poistamista.
        for (const channel of channels) {
            if (!channel.clients.has(client)) {
                continue;
            }

            const localChannel = manager
                .getLocalChannels()
                .find(item => item.name === channel.name);

            if (!localChannel) {
                continue;
            }

            for (const localClient of localChannel.getMembers()) {
                localClients.add(localClient);
            }
        }

        const quitMessage =
            `:${client.nick || '*'}!` +
            `${client.user || '*'}@${client.host || 'localhost'} ` +
            `QUIT :${quit.reason || ''}`;

        for (const localClient of localClients) {
            localClient.send(quitMessage);
        }

        // Poista asiakas kaikista paikallisista kanavista.
        for (const channel of channels) {
            if (!channel.clients.has(client)) {
                continue;
            }

            networkManager.removeClientFromChannel(
                channel.name,
                client
            );
        }

        // Poista asiakas tämän palvelimen rekisteristä.
        networkManager.removeClient(
            quit.serverId,
            quit.clientId
        );

        // Välitä QUIT muille palvelimille.
        // Alkuperäinen messageId säilytetään deduplikointia varten.
        const messageId =
            frame.messageId || crypto.randomBytes(16);

        for (const nextConnection of manager.connections) {
            if (nextConnection === connection) {
                continue;
            }

            if (
                nextConnection.state !== 'connected' ||
                !nextConnection.socket ||
                nextConnection.socket.destroyed
            ) {
                continue;
            }

            try {
                const sequence =
                    nextConnection.nextSendSequence();

                const nextFrame = encodeQuit(
                    {
                        clientId: quit.clientId,
                        reason: quit.reason || '',
                        serverId: quit.serverId
                    },
                    messageId,
                    sequence
                );

                nextConnection.sendTrackedFrame(
                    nextFrame,
                    messageId
                );

                console.log(
                    `[IRIS] → QUIT ${quit.clientId} ` +
                    `via ${nextConnection.remote?.serverId}`
                );

            } catch (error) {
                console.error(
                    '[IRIS] QUIT propagation failed:',
                    error.message
                );
            }
        }

        console.log(
            `[IRIS] ← QUIT ${quit.clientId} ${quit.reason || ''}`
        );

        return true;

    } catch (error) {
        console.error(
            '[IRIS] Invalid QUIT:',
            error.message
        );

        connection.socket?.destroy();

        return false;
    }
};