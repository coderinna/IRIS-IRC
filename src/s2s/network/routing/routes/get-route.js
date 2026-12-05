// src/s2s/network/routing/routes/get-route.js
// src/s2s/network/routing/routes/get-route.js

const {
    STATES
} = require('../../../connection/states.js');

function isActiveConnection(connection) {
    return Boolean(
        connection &&
        connection.state === STATES.CONNECTED &&
        connection.socket &&
        !connection.socket.destroyed
    );
}

module.exports = function getRoute(
    resolver,
    serverId
) {
    if (!serverId) {
        return null;
    }

    const manager = resolver.manager;

    if (serverId === manager.serverId) {
        return null;
    }

    const server =
        manager.networkState.getServer(serverId);

    if (!server) {
        return null;
    }

    // Direct connection
    if (isActiveConnection(server.connection)) {
        return server.connection;
    }

    // Parent connection
    const parentServerId =
        server.parentServerId;

    if (!parentServerId) {
        return null;
    }

    const parent =
        manager.networkState.getServer(
            parentServerId
        );

    if (!parent) {
        return null;
    }

    if (!isActiveConnection(parent.connection)) {
        return null;
    }

    return parent.connection;
};