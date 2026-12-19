'use strict';

// src/s2s/manager/server/registerRemoteServer.js

const { STATES } = require('../../connection/states.js');

function isActiveConnection(connection) {
    return Boolean(
        connection &&
        connection.state === STATES.CONNECTED &&
        connection.socket &&
        !connection.socket.destroyed
    );
}

module.exports = function registerRemoteServer(manager, connection) {
    if (
        !manager?.networkManager ||
        !manager?.networkState ||
        !connection?.remote?.serverId
    ) {
        return false;
    }

    const serverId = connection.remote.serverId;

    if (serverId === manager.serverId) {
        return false;
    }

    const existing = manager.networkManager.getServer(serverId);
    const previousState = manager.networkState.getServer(serverId);

    // Kumpikaan rekisteri ei saa sisältää toista aktiivista yhteyttä.
    for (const previous of [
        existing?.connection,
        previousState?.connection
    ]) {
        if (
            previous &&
            previous !== connection &&
            isActiveConnection(previous)
        ) {
            console.error(`[IRIS] Server collision: ${serverId}`);
            return false;
        }
    }

    let server = existing;

    if (!server) {
        server = manager.networkManager.addServer({
            serverId,
            serverName: connection.remote.serverName || serverId,
            role: connection.remote.serverRole || 'server',
            parentServerId: manager.serverId,
            hopCount: 1
        });
    } else {
        server.serverName =
            connection.remote.serverName ||
            server.serverName ||
            serverId;

        server.role =
            connection.remote.serverRole ||
            server.role ||
            'server';

        manager.networkManager.updateTopology(
            serverId,
            manager.serverId,
            1
        );
    }

    manager.networkManager.setConnection(serverId, connection);
    manager.networkManager.setStatus(serverId, 'online');

    manager.networkState.addServer({
        ...previousState,
        serverId,
        serverName: server.serverName,
        role: server.role,
        local: false,
        connection,
        parentServerId: manager.serverId,
        hopCount: 1
    });

    console.log(`[IRIS] Server registered/reconnected: ${serverId}`);

    manager.propagateServer(
        server,
        connection
    );

    return true;
};