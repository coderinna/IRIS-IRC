
'use strict';

// src/s2s/network-manager/clients/removeClientsByConnection.js

module.exports = function removeClientsByConnection(
    manager,
    connection
) {
    const affectedChannels = new Set();

    for (const [key, client] of manager.clients) {
        if (client.connection !== connection) {
            continue;
        }

        // Poista asiakas kaikista verkkokanavista.
        for (const [channelName, channel] of manager.channels) {
            if (!channel.clients.has(client)) {
                continue;
            }

            manager.removeClientFromChannel(
                channelName,
                client
            );

            // Kerää vain kanavat, jotka todella tyhjenivät.
            if (channel.clients.size === 0) {
                affectedChannels.add(channelName);
            }
        }

        // Poista asiakas verkkorekisteristä.
        manager.clients.delete(key);

        console.log(
            `[IRIS] Removed disconnected client ` +
            `${client.nick || '*'} ` +
            `(${client.clientId || client.id || 'unknown'})`
        );
    }

    return [...affectedChannels];
};
