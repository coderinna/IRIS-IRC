'use strict';

module.exports = function removeClientsByConnection(
    manager,
    connection
) {
    const emptiedChannels = new Set();

    for (const [key, client] of manager.clients) {
        if (client.connection !== connection) {
            continue;
        }

        // Poista asiakkaan jäsenyydet kaikista kanavista.
        for (const [channelName, channel] of manager.channels) {
            if (!channel.clients.has(client)) {
                continue;
            }

            manager.removeClientFromChannel(
                channelName,
                client
            );

            const updatedChannel =
                manager.getChannel(channelName);

            if (
                !updatedChannel ||
                updatedChannel.clients.size === 0
            ) {
                emptiedChannels.add(channelName);
            }
        }

        manager.clients.delete(key);

        console.log(
            `[IRIS] Disconnected client route ` +
            `${client.nick || '*'} ` +
            `(${client.clientId || client.id || 'unknown'}); ` +
            `channel membership removed`
        );
    }

    return [...emptiedChannels];
};