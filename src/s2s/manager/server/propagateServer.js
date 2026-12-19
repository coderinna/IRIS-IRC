'use strict';

// src/s2s/manager/server/propagateServer.js

const { STATES } = require('../../connection/states.js');

module.exports = function propagateServer(
    manager,
    server,
    excludeConnection = null
) {
    if (!server?.serverId) {
        return false;
    }

    let propagated = 0;

    console.log(
        `[IRIS] Propagating server ${server.serverId} ` +
        `from ${manager.serverId}`
    );

    for (const connection of manager.connections) {
        if (
            !connection ||
            connection === excludeConnection ||
            connection.state !== STATES.CONNECTED ||
            !connection.remote?.serverId ||
            connection.remote.serverId === server.serverId
        ) {
            continue;
        }

        const sent = connection.sendServer(
            {
                serverId: server.serverId,
                serverName: server.serverName,
                serverVersion: server.serverVersion,
                serverRole: server.role,
                parentServerId: manager.serverId,

                // Vastaanottaja näkee ilmoittavan palvelimen
                // suorana parentinaan (hop 1).
                hopCount: 2
            },
            'introduce'
        );

        if (sent) {
            propagated++;
        }
    }

    console.log(
        `[IRIS] Propagated ${server.serverId} ` +
        `to ${propagated} connection(s)`
    );

    return propagated;
};