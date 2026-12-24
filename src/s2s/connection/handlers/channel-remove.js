
'use strict';

const {
    decodeChannelRemove,
    encodeChannelRemove
} = require('../../messages/channel-remove');

module.exports = function handleChannelRemove(
    connection,
    frame
) {
    try {
        const removal = decodeChannelRemove(frame.payload);

        const manager = connection.manager;
        const networkManager = manager?.networkManager;
        const remoteServerId = connection.remote?.serverId;

        if (!networkManager) {
            throw new Error(
                'Network manager is not available'
            );
        }

        if (!remoteServerId) {
            throw new Error(
                'Remote server identity is not available'
            );
        }

        // Välittömän lähettäjän pitää vastata
        // autentikoitua S2S-yhteyden vastapuolta.
        if (removal.senderServerId !== remoteServerId) {
            throw new Error(
                'CHANNEL_REMOVE sender does not match authenticated peer'
            );
        }

        const channel = networkManager.getChannel(
            removal.channel
        );

        if (channel) {
            // Alkuperäisen poistajan pitää olla kanavan omistaja.
            if (channel.ownerServerId !== removal.serverId) {
                throw new Error(
                    `CHANNEL_REMOVE origin is not channel owner: ${removal.channel}`
                );
            }

            // Kanavaa ei saa poistaa jäsenyyksien ollessa voimassa.
            if (
                !(channel.clients instanceof Set) ||
                channel.clients.size !== 0
            ) {
                throw new Error(
                    `CHANNEL_REMOVE rejected for non-empty channel: ${removal.channel}`
                );
            }

            if (!networkManager.removeChannel(removal.channel)) {
                throw new Error(
                    `CHANNEL_REMOVE could not remove channel: ${removal.channel}`
                );
            }

            console.log(
                `[IRIS] ← CHANNEL_REMOVE ${removal.channel} ` +
                `origin=${removal.serverId} sender=${remoteServerId}`
            );
        } else {
            // Idempotentti: kanava on jo voitu poistaa.
            console.log(
                `[IRIS] ← CHANNEL_REMOVE already absent: ` +
                `${removal.channel} origin=${removal.serverId}`
            );
        }

        // Välitä poistotapahtuma muille yhteyksille.
        // Omistaja ja messageId säilyvät.
        // Vain välittömän lähettäjän tunnus vaihtuu.
        for (const nextConnection of manager.connections) {
            if (
                nextConnection === connection ||
                nextConnection.state !== 'connected'
            ) {
                continue;
            }

            try {
                const messageId = frame.messageId;
                const sequence = nextConnection.nextSendSequence();

                const nextFrame = encodeChannelRemove(
                    {
                        ...removal,
                        senderServerId: manager.serverId
                    },
                    messageId,
                    sequence
                );

                nextConnection.sendTrackedFrame(
                    nextFrame,
                    messageId
                );

            } catch (error) {
                console.error(
                    '[IRIS] CHANNEL_REMOVE propagation failed:',
                    error.message
                );
            }
        }

        return true;

    } catch (error) {
        console.error(
            '[IRIS] Invalid CHANNEL_REMOVE:',
            error.message
        );

        if (connection?.socket) {
            connection.socket.destroy();
        }

        return false;
    }
};
