function restoreChannelState(channel, state) {
    if (!state) {
        return;
    }

    channel.state = state.state || 'active';

    channel.modes = new Set(
        Array.isArray(state.modes) ? state.modes : []
    );

    channel.key = state.key || null;

    channel.limit =
        Number.isInteger(state.limit) && state.limit > 0
            ? state.limit
            : null;

    // Restore operator privileges
    channel.operators = new Set(
        (Array.isArray(state.operators) ? state.operators : [])
            .map(entry =>
                [...channel.clients].find(client =>
                    client.id === entry.clientId &&
                    client.serverId === entry.serverId
                )
            )
            .filter(Boolean)
    );

    // Restore voice privileges
    channel.voiced = new Set(
        (Array.isArray(state.voiced) ? state.voiced : [])
            .map(entry =>
                [...channel.clients].find(client =>
                    client.id === entry.clientId &&
                    client.serverId === entry.serverId
                )
            )
            .filter(Boolean)
    );
}

module.exports = restoreChannelState;