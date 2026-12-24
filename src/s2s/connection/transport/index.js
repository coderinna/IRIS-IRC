
'use strict';
const crypto = require('crypto');

const {
    encodeQuit
} = require('../../messages/quit.js');
const { STATES } = require('../states.js');

const sendFrame =
    require('./sendFrame.js');

const flushSendQueue =
    require('./flushSendQueue.js');

const handleData =
    require('./handleData.js');

const removeEmptyChannel =
    require('../../manager/handlers/remove-empty-channel.js');


function setupSocket(connection) {
    connection.socket.on('data', chunk => {
        console.log(
            `[IRIS] ← TCP DATA ` +
            `local=${connection.socket.localPort} ` +
            `remote=${connection.socket.remotePort} ` +
            `bytes=${chunk.length} ` +
            `firstByte=0x${chunk[0]?.toString(16)}`
        );

        connection.handleData(chunk);
    });

  connection.socket.on('close', () => {
    if (connection.manager) {
        const manager = connection.manager;
        const networkManager = manager.networkManager;

        // Ota asiakkaat talteen ennen niiden poistamista.
        const disconnectedClients = [
            ...networkManager.clients.values()
        ].filter(client => client.connection === connection);

        // Poista asiakkaat paikallisesti ja kerää tyhjentyneet kanavat.
        const emptiedChannels =
            networkManager.removeClientsByConnection(
                connection
            );

        // Siivoa muut yhteyteen liittyvät rekisterit.
        manager.remoteClients.removeByConnection(
            connection
        );

        manager.unregisterRemoteServer(
            connection
        );

        manager.removeConnection(
            connection
        );

        // Ilmoita yhteyden kautta poistuneista asiakkaista muille.
        for (const client of disconnectedClients) {
            const clientId = client.clientId || client.id;
            const serverId = client.serverId;

            if (!clientId || !serverId) {
                console.error(
                    '[IRIS] Cannot propagate disconnect QUIT: ' +
                    'missing client or server identity'
                );
                continue;
            }

            const messageId = crypto.randomBytes(16);

            for (const nextConnection of manager.connections) {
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

                    const frame = encodeQuit(
                        {
                            clientId,
                            reason: 'S2S connection lost',
                            serverId
                        },
                        messageId,
                        sequence
                    );

                    nextConnection.sendTrackedFrame(
                        frame,
                        messageId
                    );

                    console.log(
                        `[IRIS] → Disconnect QUIT ${clientId} ` +
                        `via ${nextConnection.remote?.serverId}`
                    );

                } catch (error) {
                    console.error(
                        '[IRIS] Disconnect QUIT propagation failed:',
                        error.message
                    );
                }
            }
        }

        // Omistajapalvelin poistaa tyhjentyneen kanavan.
        for (const channelName of emptiedChannels) {
            removeEmptyChannel(
                manager,
                channelName
            );
        }
    }

    connection.cleanup();

    console.log(
        `[IRIS] Connection closed: ${
            connection.remote.serverId || 'unknown'
        }`
    );
});

    connection.socket.on('error', error => {
        console.error(
            '[IRIS] Socket error:',
            error.message
        );
    });
}


module.exports = {
    setupSocket,
    sendFrame,
    flushSendQueue,
    handleData
};
