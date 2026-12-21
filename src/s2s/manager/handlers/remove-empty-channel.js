
'use strict';

const crypto = require('crypto');

const {
    encodeChannelRemove
} = require('../../messages/channel-remove');

module.exports = function removeEmptyChannel(
    manager,
    channelName
) {
    const networkManager = manager?.networkManager;

    if (!networkManager || !channelName) {
        return false;
    }

    const channel = networkManager.getChannel(channelName);

    if (!channel) {
        return false;
    }

    if (
        !(channel.clients instanceof Set) ||
        channel.clients.size !== 0
    ) {
        return false;
    }

    // Only the channel owner originates CHANNEL_REMOVE.
    if (channel.ownerServerId !== manager.serverId) {
        return false;
    }

    const messageId = crypto.randomBytes(16);

    // Queue the removal event before deleting local state.
    for (const connection of manager.connections) {
        if (connection.state !== 'connected') {
            continue;
        }

        try {
            const sequence = connection.nextSendSequence();

            const frame = encodeChannelRemove(
                {
                    channel: channelName,
                    serverId: manager.serverId
                },
                messageId,
                sequence
            );

            connection.sendTrackedFrame(frame, messageId);

        } catch (error) {
            console.error(
                '[IRIS] CHANNEL_REMOVE send failed:',
                error.message
            );
        }
    }

    const removed = networkManager.removeChannel(channelName);

    if (removed) {
        console.log(
            `[IRIS] CHANNEL_REMOVE ${channelName} ` +
            `origin=${manager.serverId}`
        );
    }

    return removed;
};
