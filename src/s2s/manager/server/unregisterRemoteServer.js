
'use strict';

function unregisterRemoteServer(manager, connection) {
    if (
        !manager?.networkManager ||
        !manager?.networkState ||
        !connection?.remote?.serverId
    ) {
        return false;
    }

    const serverId = connection.remote.serverId;
    const networkManager = manager.networkManager;
    const networkState = manager.networkState;

    const server = networkManager.getServer(serverId);
    const stateServer = networkState.getServer(serverId);

    if (!server && !stateServer) {
        return false;
    }

    // Vanhan yhteyden sulkeutuminen ei saa poistaa
    // uudempaan yhteysobjektiin sidottua palvelinta.
    if (
        (server?.connection && server.connection !== connection) ||
        (stateServer?.connection && stateServer.connection !== connection)
    ) {
        return false;
    }

    let cleared = false;

    // Tyhjennä kaikki NetworkManager-tietueet,
    // jotka käyttävät sulkeutuvaa yhteyttä.
    for (const entry of networkManager.getServers()) {
        if (entry.connection !== connection) {
            continue;
        }

        networkManager.setConnection(entry.serverId, null);
        networkManager.setStatus(entry.serverId, 'offline');

        cleared = true;
    }

    // Tyhjennä vastaavasti NetworkState-tietueet.
    // Topologiatiedot säilyvät ennallaan.
    for (const entry of networkState.values()) {
        if (entry.connection !== connection) {
            continue;
        }

        networkState.addServer({
            ...entry,
            connection: null,
            status: 'offline'
        });

        cleared = true;
    }

    if (cleared) {
        console.log(
            `[IRIS] Marked disconnected server offline: ${serverId}`
        );
    }

    return cleared;
}

module.exports = unregisterRemoteServer;
