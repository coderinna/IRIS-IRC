
'use strict';

const crypto = require('crypto');

const removeEmptyChannel =
    require('../../manager/handlers/remove-empty-channel');

const {
    decodePart,
    encodePart
} = require('../../messages/part');

module.exports = function handlePart(
    connection,
    frame
) {
    try {
        const part = decodePart(frame.payload);

        if (!connection.manager) {
            throw new Error('S2S manager is not available');
        }

        if (!connection.manager.networkManager) {
            throw new Error('Network manager is not available');
        }

        if (!connection.remote?.serverId) {
            throw new Error('Remote server identity is not available');
        }

        if (part.serverId !== connection.remote.serverId) {
            throw new Error(
                'PART server ID does not match remote server'
            );
        }

        const manager = connection.manager;
        const networkManager = manager.networkManager;

        const client = networkManager.getClient(
            part.serverId,
            part.clientId
        );

        if (!client) {
            throw new Error(
                `Unknown remote client: ${part.clientId}`
            );
        }

        if (client.connection !== connection) {
            throw new Error(
                'Remote client does not belong to this connection'
            );
        }

        const channel = networkManager.getChannel(part.channel);

        if (!channel) {
            throw new Error(
                `Unknown remote channel: ${part.channel}`
            );
        }

        if (
            !(channel.clients instanceof Set) ||
            !channel.clients.has(client)
        ) {
            throw new Error(
                `Remote client is not in channel: ${part.channel}`
            );
        }

        const localChannel = manager
            .getLocalChannels()
            .find(item => item.name === part.channel);

        if (localChannel) {
            const nick = client.nick || '*';
            const user = client.user || '*';
            const host = client.host || 'localhost';

            const partMessage =
                `:${nick}!${user}@${host} PART ${part.channel}` +
                (part.reason ? ` :${part.reason}` : '');

            for (const localClient of localChannel.getMembers()) {
                localClient.send(partMessage);
            }
        }

        // Päivitä tämän palvelimen kanavatila.
        networkManager.removeClientFromChannel(
            part.channel,
            client
        );

        // Välitä PART muille palvelimille.
        // Säilytä alkuperäinen messageId silmukoiden estämiseksi.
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

                const nextFrame = encodePart(
                    {
                        clientId: part.clientId,
                        channel: part.channel,
                        reason: part.reason || '',
                        serverId: part.serverId
                    },
                    messageId,
                    sequence
                );

                nextConnection.sendTrackedFrame(
                    nextFrame,
                    messageId
                );

                console.log(
                    `[IRIS] → PART ${part.clientId} ` +
                    `${part.channel} ` +
                    `via ${nextConnection.remote?.serverId}`
                );

            } catch (error) {
                console.error(
                    '[IRIS] PART propagation failed:',
                    error.message
                );
            }
        }

        // Tarkista tyhjä kanava vasta PART-levityksen jälkeen.
        // CHANNEL_REMOVE lähtee vain kanavan omistajalta.
        removeEmptyChannel(manager, part.channel);

        console.log(
            `[IRIS] ← PART ${part.clientId} ${part.channel}`
        );

        return true;

    } catch (error) {
        console.error(
            '[IRIS] Invalid PART:',
            error.message
        );

        connection.socket?.destroy();

        return false;
    }
};
