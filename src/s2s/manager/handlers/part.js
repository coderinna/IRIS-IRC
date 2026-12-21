
'use strict';

const crypto = require('crypto');

const removeEmptyChannel = require('./remove-empty-channel');
const {
    encodePart
} = require('../../messages/part');

module.exports = function handlePart(
    manager,
    client,
    channel,
    reason = ''
) {
    if (!client || !client.id || !channel) {
        return;
    }

    const networkManager = manager.networkManager;

    // Päivitä S2S-verkon jäsenyys ennen viestien lähettämistä.
    // Paikallisen IRC-kanavan jäsenyys on jo poistettu
    // part-komennon käsittelyssä.
    if (networkManager) {
        const networkClient = networkManager.getClient(
            manager.serverId,
            client.id
        );

        if (networkClient) {
            const networkChannel = networkManager.getChannel(
                channel.name
            );

            if (
                networkChannel &&
                networkChannel.clients instanceof Set &&
                networkChannel.clients.has(networkClient)
            ) {
                networkManager.removeClientFromChannel(
                    channel.name,
                    networkClient
                );
            }
        }
    }

    console.log(
        `[IRIS] Broadcasting PART: ${client.nick} ← ${channel.name}`
    );

    // PART lähetetään ennen mahdollista CHANNEL_REMOVE-viestiä.
    for (const connection of manager.connections) {
        if (connection.state !== 'connected') {
            continue;
        }

        try {
            const messageId = crypto.randomBytes(16);
            const sequence = connection.nextSendSequence();

            const frame = encodePart({
                clientId: client.id,
                channel: channel.name,
                reason,
                serverId: manager.serverId
            }, messageId, sequence);

            connection.sendTrackedFrame(frame, messageId);

            console.log(
                `[IRIS] → PART ${client.nick} ← ${channel.name} via ${connection.remote.serverId}`
            );
        } catch (error) {
            console.error(
                '[IRIS] PART event failed:',
                error.message
            );
        }
    }

    // Poista kanava vasta PART-levityksen jälkeen.
    // Apufunktio tarkistaa tyhjyyden ja omistajuuden.
    removeEmptyChannel(manager, channel.name);
};
