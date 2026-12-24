'use strict';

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

    const networkManager = manager.networkManager;

    if (!networkManager) {
        console.error(
            '[IRIS] KICK event: NetworkManager is not available'
        );
        return;
    }

    // Resolve the actual NetworkManager member by stable identity.
    // The target object received by this event may be a different
    // JavaScript object from the one stored in the network channel.
    const networkChannel = networkManager.getChannel(
        channel.name
    );

    if (!networkChannel) {
        console.error(
            `[IRIS] KICK event: unknown network channel ${channel.name}`
        );
        return;
    }

    const networkTarget = [...networkChannel.clients].find(client =>
        (client.clientId || client.id) === targetClientId &&
        (client.serverId || manager.serverId) === targetServerId
    );

       if (networkTarget) {
        networkManager.removeClientFromChannel(
            channel.name,
            networkTarget
        );

        console.log(
            `[IRIS] KICK applied locally: ${target.nick} ` +
            `removed from ${channel.name}`
        );
    } else {
        console.log(
            `[IRIS] KICK already applied locally: ${target.nick} ` +
            `is no longer in ${channel.name}`
        );
    }

    console.log(
        `[IRIS] Broadcasting KICK: ${kicker.nick} → ` +
        `${target.nick} (${channel.name})`
    );

    // Forward the KICK to all connected peers.
    for (const connection of manager.connections) {
        if (
            connection.state !== 'connected' ||
            !connection.socket ||
            connection.socket.destroyed
        ) {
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

            connection.sendTrackedFrame(
                frame,
                messageId
            );

            console.log(
                `[IRIS] → KICK ${target.nick} ` +
                `(${channel.name}) via ${connection.remote?.serverId}`
            );

        } catch (error) {
            console.error(
                '[IRIS] KICK event failed:',
                error.message
            );
        }
    }
};