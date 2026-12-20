
function addChannelClient(channel, client) {
    if (!client || !client.id || !client.serverId) {
        return false;
    }

    const existingClient = [...channel.clients].find(
        member =>
            member.id === client.id &&
            member.serverId === client.serverId
    );

    if (existingClient) {
        return false;
    }

    channel.clients.add(client);

    if (client.channels instanceof Set) {
        client.channels.add(channel);
    }

    channel.servers.add(client.serverId);

    return true;
}

module.exports = addChannelClient;
