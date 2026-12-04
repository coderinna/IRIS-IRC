function removeChannelClient(channel, client) {
    if (!channel.clients.has(client)) {
        return false;
    }

    channel.clients.delete(client);

    if (client.channels instanceof Set) {
        client.channels.delete(channel);
    }

    if (client.serverId) {
        const hasServerMembers =
            [...channel.clients].some(
                member =>
                    member.serverId === client.serverId
            );

        if (!hasServerMembers) {
            channel.servers.delete(client.serverId);
        }
    }

    return true;
}

module.exports = removeChannelClient;