
'use strict';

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

            // Poista yhteyden asiakkaat ja kerää tyhjentyneet kanavat.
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

            // Omistajapalvelin käynnistää CHANNEL_REMOVE-tapahtuman.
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
