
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

        // Poista vain katkenneeseen yhteyteen sidotut
        // asiakkaat ja niiden paikalliset kanavajäsenyydet.
        const emptiedChannels =
            networkManager.removeClientsByConnection(
                connection
            );

        // Siivoa yhteyteen liittyvät rekisterit.
        manager.remoteClients.removeByConnection(
            connection
        );

        manager.unregisterRemoteServer(
            connection
        );

        manager.removeConnection(
            connection
        );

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
