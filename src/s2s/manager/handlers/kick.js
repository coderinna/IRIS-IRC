// src/s2s/manager/handlers/kick.js

const crypto = require('crypto');

const {
    encodeKick
} = require('../../messages/kick');

module.exports = function handleKick(
    manager,
    target,
    kicker,
    channel,
    reason = ''
) {
    if (!manager || !target || !kicker || !channel) {
        return;
    }

    const kickerClientId =
        kicker.clientId || kicker.id;

    const kickerServerId =
        kicker.serverId || manager.serverId;

    const targetClientId =
        target.clientId || target.id;

    const targetServerId =
        target.serverId || manager.serverId;

    if (
        !kickerClientId ||
        !kickerServerId ||
        !targetClientId ||
        !targetServerId ||
        !channel.name
    ) {
        console.error(
            '[IRIS] KICK event missing identity information'
        );
        return;
    }

    console.log(
        `[IRIS] Broadcasting KICK: ${kicker.nick} → ${target.nick} (${channel.name})`
    );

    for (const connection of manager.connections) {
        if (connection.state !== 'connected') {
            continue;
        }

        try {
            const messageId = crypto.randomBytes(16);
            const sequence = connection.nextSendSequence();

            const frame = encodeKick({
                kickerClientId,
                kickerServerId,
                targetClientId,
                targetServerId,
                channel: channel.name,
                reason
            }, messageId, sequence);

            console.log('[KICK TRACE] ORIGIN SEND', {
    local: manager.serverId,
    kickerServerId,
    targetServerId,
    connections: [...manager.connections].map(c => ({
        remote: c.remote?.serverId,
        state: c.state
    }))
});

            connection.sendTrackedFrame(
                frame,
                messageId
            );

            console.log(
                `[IRIS] → KICK ${target.nick} (${channel.name}) via ${connection.remote.serverId}`
            );
        } catch (error) {
            console.error(
                '[IRIS] KICK event failed:',
                error.message
            );
        }
    }
};