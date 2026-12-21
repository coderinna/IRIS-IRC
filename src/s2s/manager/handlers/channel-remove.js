
const crypto = require('crypto');

const {
    encodeChannelRemove
} = require('../../messages/channel-remove');

module.exports = function handleChannelRemove(
    manager,
    channelName,
    messageId = crypto.randomBytes(16)
) {
    if (!manager?.networkManager || !channelName) {
        return false;
    }

    const networkManager = manager.networkManager;
    const channel = networkManager.getChannel(channelName);

    if (!channel) {
        return false;
    }

    // Never remove a channel that still has members.
    if (channel.clients.size !== 0) {
        return false;
    }

    const removed = networkManager.removeChannel(channelName);

    if (!removed) {
        return false;
    }

    console.log(
        `[IRIS] CHANNEL_REMOVE ${channelName} ` +
        `origin=${manager.serverId}`
    );

    for (const connection of manager.connections) {
        if (
            connection.state !== 'connected' ||
            !connection.socket ||
            connection.socket.destroyed
        ) {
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
                '[IRIS] CHANNEL_REMOVE propagation failed:',
                error.message
            );
        }
    }

    return true;
};
