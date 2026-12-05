
const { STATES } = require('../../connection/states.js');

module.exports = function unregisterRemoteServer(
    manager,
    connection
) {
    if (
        !manager?.networkManager ||
        !manager?.networkState ||
        !connection?.remote?.serverId
    ) {
        return false;
    }

    const serverId = connection.remote.serverId;

    const networkServer =
        manager.networkManager.getServer(serverId);

    const stateServer =
        manager.networkState.getServer(serverId);

    if (!networkServer && !stateServer) {
        return false;
    }

    // Vanhan yhteyden sulkeutuminen ei saa muuttaa
    // uudempaan yhteysobjektiin sidottua palvelintietuetta.
    const hasReplacementConnection = [
        networkServer,
        stateServer
    ].some(
        server =>
            server?.connection &&
            server.connection !== connection
    );

    if (hasReplacementConnection) {
        return false;
    }

    // Päivitä NetworkManager.
    if (networkServer) {
        manager.networkManager.setConnection(
            serverId,
            null
        );

        manager.networkManager.setStatus(
            serverId,
            'offline'
        );
    }

    // Päivitä myös NetworkState, jota getRoute() käyttää.
    if (stateServer) {
        stateServer.connection = null;
        stateServer.status = 'offline';
    }

    console.log(
        `[IRIS] Marked disconnected server offline: ${serverId}`
    );

    return true;
};
