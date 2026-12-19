// src/s2s/manager/server/registerRemoteServer.js

const {
    STATES
} = require('../../connection/states.js');

module.exports = function registerRemoteServer(
    manager,
    connection
) {
    if (!connection?.remote?.serverId) {
        return false;
    }

    const serverId =
        connection.remote.serverId;

    if (serverId === manager.serverId) {
        return false;
    }

    const existing =
        manager.networkManager.getServer(serverId);

    if (existing) {
        const previousConnection =
            existing.connection;

        const previousConnectionActive =
            previousConnection &&
            previousConnection !== connection &&
            previousConnection.state === STATES.CONNECTED &&
            previousConnection.socket &&
            !previousConnection.socket.destroyed;

        if (previousConnectionActive) {
            console.error(
                `[IRIS] Server collision: ${serverId}`
            );

            return false;
        }

        manager.networkManager.setConnection(
            serverId,
            connection
        );

        manager.networkManager.setStatus(
            serverId,
            'online'
        );

        const previousNetworkServer =
            manager.networkState.getServer(serverId);

        manager.networkState.addServer({
            ...previousNetworkServer,

            serverId,

            serverName:
                connection.remote.serverName ||
                previousNetworkServer?.serverName ||
                serverId,

            role:
                connection.remote.serverRole ||
                previousNetworkServer?.role ||
                'server',

            local: false,

            connection,

            parentServerId:
                previousNetworkServer?.parentServerId ||
                manager.serverId,

            hopCount:
                previousNetworkServer?.hopCount ?? 1
        });

        console.log(
            `[IRIS] Server reconnected: ${serverId}`
        );

        return true;
    }

    const server =
        manager.networkManager.addServer({
            serverId,

            serverName:
                connection.remote.serverName,

            role:
                connection.remote.serverRole,

            parentServerId:
                manager.serverId,

            hopCount: 1
        });

    manager.networkManager.setConnection(
        server.serverId,
        connection
    );

    manager.networkManager.setStatus(
        server.serverId,
        'online'
    );

    manager.networkState.addServer({
        serverId: server.serverId,
        serverName: server.serverName,
        role: server.role,
        local: false,
        connection,
        parentServerId: server.parentServerId,
        hopCount: server.hopCount
    });

    console.log(
        `[IRIS] Topology: ` +
        `${server.parentServerId} → ` +
        `${server.serverId} ` +
        `(hop ${server.hopCount})`
    );

    manager.propagateServer(
        server,
        connection
    );

    return true;
};