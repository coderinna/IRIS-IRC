// src/s2s/connection/handlers/client.js

const crypto = require('node:crypto');

const {
    decodeClient,
    encodeClient
} = require('../../messages/client');

module.exports = function handleClient(
    connection,
    frame
) {
    try {
        const client =
            decodeClient(frame.payload);

        if (!connection.manager) {
            throw new Error(
                'S2S manager is not available'
            );
        }

        if (!connection.remote?.serverId) {
            throw new Error(
                'Remote server identity is not available'
            );
        }

const existingRemoteClient =
    connection.manager.remoteClients.get(
        client.serverId,
        client.clientId
    );

console.log(
    `⚠️ [IRIS DEBUG] CLIENT SOURCE ` +
    `remote=${connection.remote?.serverId} ` +
    `client=${client.serverId}:${client.clientId} ` +
    `nick=${client.nick}`
);

let remoteClient;
let isNewClient = false;

if (existingRemoteClient) {
    const existingConnection =
        existingRemoteClient.connection;

    const existingRouteActive =
        existingConnection &&
        existingConnection.state === 'connected' &&
        existingConnection.socket &&
        !existingConnection.socket.destroyed;

    if (
        existingConnection !== connection &&
        existingRouteActive
    ) {
        // Asiakas on jo saavutettavissa toimivaa reittiä pitkin.
        // Säilytetään olemassa oleva reitti eikä hylätä
        // uudelleenyhteyden synkronointia.
        remoteClient = existingRemoteClient;

        console.log(
            `[IRIS] CLIENT route preserved ` +
            `${client.serverId}:${client.clientId} ` +
            `via=${existingConnection.remote?.serverId}`
        );
    } else {
        // Vanha reitti ei ole enää käytettävissä.
        // Otetaan uusi yhteys asiakkaan reitiksi.
        remoteClient =
            connection.manager.remoteClients.update(
                client.serverId,
                client.clientId,
                {
                    nick: client.nick,
                    user: client.user || '',
                    host: client.host || '',
                    connection
                }
            );

        console.log(
            `[IRIS] CLIENT route updated ` +
            `${client.serverId}:${client.clientId} ` +
            `via=${connection.remote.serverId}`
        );
    }
} else {
    remoteClient =
        connection.manager.remoteClients.register({
            clientId: client.clientId,
            serverId: client.serverId,
            nick: client.nick,
            user: client.user || '',
            host: client.host || '',
            connection
        });

    connection.manager.networkManager.addClient(
        remoteClient
    );

    isNewClient = true;

    console.log(
        `[IRIS] CLIENT REGISTERED ` +
        `clientId=${remoteClient.clientId} ` +
        `nick=${remoteClient.nick} ` +
        `serverId=${remoteClient.serverId}`
    );
}

        console.log(
            `[IRIS] ← CLIENT ` +
            `${client.serverId}:` +
            `${client.clientId} ` +
            `${client.nick}`
        );

        /*
         * Forward CLIENT to every other connected
         * S2S link, except the link it came from.
         */
        if (isNewClient) {
            for (
                const nextConnection
                of connection.manager.connections
            ) {
                if (
                    nextConnection === connection
                ) {
                    continue;
                }

                if (
                    nextConnection.state !==
                    'connected'
                ) {
                    continue;
                }

                const messageId =
                    crypto.randomBytes(16);

                const sequence =
                    nextConnection.nextSendSequence();

                const nextFrame =
                    encodeClient(
                        {
                            clientId:
                                client.clientId,

                            nick:
                                client.nick,

                            user:
                                client.user || '',

                            host:
                                client.host || '',

                            serverId:
                                client.serverId
                        },
                        messageId,
                        sequence
                    );

                nextConnection.sendTrackedFrame(
                    nextFrame,
                    messageId
                );

                console.log(
                    `[IRIS] → CLIENT ` +
                    `${client.nick} ` +
                    `via ${nextConnection.remote?.serverId}`
                );
            }
        }

        return true;

    } catch (error) {
        console.error(
            '[IRIS] Invalid CLIENT:',
            error.message
        );

        if (connection?.socket) {
            connection.socket.destroy();
        }

        return false;
    }
};