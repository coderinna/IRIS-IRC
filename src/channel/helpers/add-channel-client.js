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
    client.channels.add(channel);

    channel.servers.add(client.serverId);

    return true;
}

module.exports = addChannelClient;