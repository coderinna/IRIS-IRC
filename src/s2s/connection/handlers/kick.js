// src/s2s/connection/handlers/kick.js

const crypto = require('crypto');

const {
    decodeKick,
    encodeKick
} = require('../../messages/kick');

module.exports = function handleKick(
    connection,
    frame
) {
    try {
        const kick = decodeKick(frame.payload);

        if (!connection.manager) {
            throw new Error('S2S manager is not available');
        }

        if (!connection.manager.networkManager) {
            throw new Error('Network manager is not available');
        }

        if (!connection.remote?.serverId) {
            throw new Error('Remote server identity is not available');
        }

        const manager = connection.manager;
        const networkManager = manager.networkManager;

        // Tunnista KICKin alkuperäinen suorittaja.
        const kicker = networkManager.getClient(
            kick.kickerServerId,
            kick.kickerClientId
        );

        if (!kicker) {
            throw new Error(
                `Unknown KICK operator: ${kick.kickerClientId}`
            );
        }

        if (kicker.serverId !== kick.kickerServerId) {
            throw new Error(
                'KICK operator server ID does not match origin'
            );
        }

        if (kicker.connection !== connection) {
            throw new Error(
                'KICK operator does not belong to this connection'
            );
        }

        // Tunnista KICKin kohde.
        const target = networkManager.getClient(
            kick.targetServerId,
            kick.targetClientId
        );

        if (!target) {
            throw new Error(
                `Unknown KICK target: ${kick.targetClientId}`
            );
        }

        if (target.serverId !== kick.targetServerId) {
            throw new Error(
                'KICK target server ID does not match origin'
            );
        }

        if (
            kick.kickerServerId === kick.targetServerId &&
            kick.kickerClientId === kick.targetClientId
        ) {
            throw new Error('KICK operator cannot kick itself');
        }

        const channel = networkManager.getChannel(
            kick.channel
        );

        if (!channel) {
            throw new Error(
                `Unknown KICK channel: ${kick.channel}`
            );
        }

        if (!channel.clients.has(kicker)) {
            throw new Error(
                'KICK operator is not a channel member'
            );
        }

        if (!channel.isOperator(kicker)) {
            throw new Error(
                'KICK operator lacks channel operator privileges'
            );
        }

        if (!channel.clients.has(target)) {
            throw new Error(
                'KICK target is not a channel member'
            );
        }

        // Ilmoita paikallisille jäsenille ennen jäsenyyden poistoa.
        const localChannel = manager
            .getLocalChannels()
            .find(item => item.name === kick.channel);

        if (localChannel) {
            const nick = kicker.nick || '*';
            const user = kicker.user || '*';
            const host = kicker.host || 'localhost';

            const kickMessage =
                `:${nick}!${user}@${host} ` +
                `KICK ${kick.channel} ${target.nick || '*'} ` +
                `:${kick.reason || kicker.nick || 'Kicked'}`;

            for (const localClient of localChannel.getMembers()) {
                localClient.send(kickMessage);
            }
        }

// Paikallinen Channel voi sisältää eri Client-olion kuin
// NetworkManager. Etsi jäsen yksilöllisillä tunnisteilla.
if (
    localChannel &&
    kick.targetServerId === manager.serverId
) {
    const targetClientId = target.clientId || target.id;

    const localTarget = [...localChannel.clients].find(
        member =>
            member.serverId === target.serverId &&
            (member.clientId || member.id) === targetClientId
    );

    if (localTarget) {
        localChannel.removeClient(localTarget);
        localChannel.removeOperator(localTarget);
        localChannel.removeVoice(localTarget);
    }
}

// Poista kohteen jäsenyys verkkokanavasta ja siihen liittyvät oikeudet.
networkManager.removeClientFromChannel(
    kick.channel,
    target
);

        // Säilytä alkuperäinen messageId deduplikointia varten.
        const messageId =
            frame.messageId || crypto.randomBytes(16);

        // Välitä KICK muille palvelimille paitsi lähettäjälle.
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

                const nextFrame = encodeKick(
                    {
                        kickerClientId: kick.kickerClientId,
                        kickerServerId: kick.kickerServerId,
                        targetClientId: kick.targetClientId,
                        targetServerId: kick.targetServerId,
                        channel: kick.channel,
                        reason: kick.reason || ''
                    },
                    messageId,
                    sequence
                );

                nextConnection.sendTrackedFrame(
                    nextFrame,
                    messageId
                );

                console.log(
                    `[IRIS] → KICK ${kick.targetClientId} ` +
                    `${kick.channel} ` +
                    `via ${nextConnection.remote?.serverId}`
                );

            } catch (error) {
                console.error(
                    '[IRIS] KICK propagation failed:',
                    error.message
                );
            }
        }

        console.log(
            `[IRIS] ← KICK ${kick.targetClientId} ` +
            `${kick.channel} by ${kick.kickerClientId}`
        );

        return true;

    } catch (error) {
        console.error(
            '[IRIS] Invalid KICK:',
            error.message
        );

        connection.socket?.destroy();

        return false;
    }
};