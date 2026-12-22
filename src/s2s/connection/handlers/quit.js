
'use strict';

const crypto = require('crypto');

const {
    decodeQuit,
    encodeQuit
} = require('../../messages/quit');

const removeEmptyChannel =
    require('../../manager/handlers/remove-empty-channel');

module.exports = function handleQuit(
    connection,
    frame
) {
    try {
        const quit = decodeQuit(frame.payload);

        if (!connection.manager) {
            throw new Error(
                'S2S manager is not available'
            );
        }

        if (!connection.manager.networkManager) {
            throw new Error(
                'Network manager is not available'
            );
        }

        if (!connection.remote?.serverId) {
            throw new Error(
                'Remote server identity is not available'
            );
        }

        const manager = connection.manager;
        const networkManager = manager.networkManager;

        // Resolve the client using its original server identity.
        const client = networkManager.getClient(
            quit.serverId,
            quit.clientId
        );

        if (!client) {
            throw new Error(
                `Unknown remote client: ${quit.clientId}`
            );
        }

        // Verify that the registered client belongs to the claimed origin.
        if (client.serverId !== quit.serverId) {
            throw new Error(
                'QUIT client server ID does not match origin'
            );
        }

        // Verify that the client was registered through this connection.
        if (client.connection !== connection) {
            throw new Error(
                'Remote client does not belong to this connection'
            );
        }

        const channels = [...networkManager.getChannels()];
        const localClients = new Set();
        const affectedChannels = [];

        // Collect local recipients and affected channels before removal.
        for (const channel of channels) {
            if (!channel.clients.has(client)) {
                continue;
            }

            affectedChannels.push(channel.name);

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

        // Notify local clients sharing a channel with the remote client.
        for (const localClient of localClients) {
            localClient.send(quitMessage);
        }

        // Remove the remote client from all network channels.
        for (const channel of channels) {
            if (!channel.clients.has(client)) {
                continue;
            }

            networkManager.removeClientFromChannel(
                channel.name,
                client
            );
        }

        // Remove the client from this server's client registry.
        networkManager.removeClient(
            quit.serverId,
            quit.clientId
        );

        // Preserve the original message ID for deduplication.
        const messageId =
            frame.messageId || crypto.randomBytes(16);

        // Forward QUIT to all connected peers except the sender.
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

        // Remove channels that became empty after QUIT.
        // Only the owning server will originate CHANNEL_REMOVE.
        for (const channelName of affectedChannels) {
            removeEmptyChannel(
                manager,
                channelName
            );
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