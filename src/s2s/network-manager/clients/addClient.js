// src/s2s/network-manager/clients/addClient.js

module.exports = function addClient(manager, client) {
    if (
        !client ||
        !client.serverId ||
        !client.clientId
    ) {
        throw new Error(
            'Invalid remote client definition'
        );
    }

    const key = `${client.serverId}:${client.clientId}`;

    if (manager.clients.has(key)) {
        throw new Error(
            `Remote client already exists: ${key}`
        );
    }

    manager.clients.set(key, client);

    return client;
};