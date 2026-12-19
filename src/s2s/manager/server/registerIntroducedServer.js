'use strict';

// src/s2s/manager/server/registerIntroducedServer.js

const { STATES } = require('../../connection/states.js');

function isActiveConnection(connection) {
    return Boolean(
        connection &&
        connection.state === STATES.CONNECTED &&
        connection.socket &&
        !connection.socket.destroyed
    );
}

module.exports = function registerIntroducedServer(
    manager,
    connection,
    server
) {
    if (
        !manager?.networkManager ||
        !manager?.networkState ||
        !connection?.remote?.serverId ||
        !server?.serverId ||
        !server?.parentServerId
    ) {
        return false;
    }

    const serverId = server.serverId;
    const parentServerId = server.parentServerId;
    const remoteServerId = connection.remote.serverId;

    if (
        serverId === manager.serverId ||
        serverId === remoteServerId
    ) {
        return false;
    }

    // Ilmoittavan yhteyden täytyy olla ilmoitetun parentin yhteys.
    if (parentServerId !== remoteServerId) {
        console.error(
            `[IRIS] Invalid topology parent: ` +
            `${serverId} → ${parentServerId}`
        );
        return false;
    }

    // Parentin pitää olla tunnettu molemmissa rekistereissä.
    const parentNetwork =
        manager.networkManager.getServer(parentServerId);

    const parentState =
        manager.networkState.getServer(parentServerId);

    if (!parentNetwork || !parentState) {
        console.error(
            `[IRIS] Unknown topology parent: ${parentServerId}`
        );
        return false;
    }

    // Parentin täytyy olla juuri tämän yhteyden takana.
    if (
        parentNetwork.connection !== connection ||
        parentState.connection !== connection
    ) {
        console.error(
            `[IRIS] Invalid parent connection: ${parentServerId}`
        );
        return false;
    }

    const parentHopCount = parentState.hopCount;

    if (
        !Number.isInteger(parentHopCount) ||
        parentHopCount < 1 ||
        parentNetwork.hopCount !== parentHopCount
    ) {
        console.error(
            `[IRIS] Invalid parent topology: ${parentServerId}`
        );
        return false;
    }

    const expectedHopCount = parentHopCount + 1;

    if (server.hopCount !== expectedHopCount) {
        console.error(
            `[IRIS] Invalid hopCount for ${serverId}: ` +
            `received=${server.hopCount}, expected=${expectedHopCount}`
        );
        return false;
    }

    const existing =
        manager.networkManager.getServer(serverId);

    const previousState =
        manager.networkState.getServer(serverId);

    // Tarkista molempien rekisterien vanhat yhteydet.
    for (const previous of [
        existing?.connection,
        previousState?.connection
    ]) {
        if (
            previous &&
            previous !== connection &&
            isActiveConnection(previous)
        ) {
            console.error(
                `[IRIS] Server collision: ${serverId}`
            );
            return false;
        }
    }

    let entry = existing;

    if (!entry) {
        entry = manager.networkManager.addServer({
            serverId,
            serverName: server.serverName || serverId,
            role: server.serverRole || 'server',
            parentServerId,
            hopCount: server.hopCount
        });
    } else {
        entry.serverName =
            server.serverName ||
            entry.serverName ||
            serverId;

        entry.role =
            server.serverRole ||
            entry.role ||
            'server';

        manager.networkManager.updateTopology(
            serverId,
            parentServerId,
            server.hopCount
        );
    }

    manager.networkManager.setConnection(serverId, connection);
    manager.networkManager.setStatus(serverId, 'online');

    manager.networkState.addServer({
        ...previousState,
        serverId,
        serverName:
            server.serverName ||
            previousState?.serverName ||
            entry.serverName,
        role:
            server.serverRole ||
            previousState?.role ||
            entry.role,
        local: false,
        connection,
        parentServerId,
        hopCount: server.hopCount
    });

    console.log(
        `[IRIS] Server registered/reconnected: ${serverId} ` +
        `(parent=${parentServerId}, hop=${server.hopCount})`
    );

    // Päivitetty topologia levitetään muille yhteyksille.
    manager.propagateServer(
        entry,
        connection
    );

    return true;
};