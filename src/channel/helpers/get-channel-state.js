function getChannelState(channel) {
    return {
        state: channel.state,
        modes: channel.getModes(),
        key: channel.key,
        limit: channel.limit,

        operators: channel.getOperators().map(client => ({
            clientId: client.id,
            serverId: client.serverId
        })),

        voiced: [...channel.voiced].map(client => ({
            clientId: client.id,
            serverId: client.serverId
        }))
    };
}

module.exports = getChannelState;