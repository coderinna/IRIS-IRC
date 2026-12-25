const {
    decodeChannelState,
    encodeChannelState
} = require('../../messages/channel-state');

module.exports = function handleChannelState(
    connection,
    frame
) {
    let channel = null;
    let createdChannel = false;
    let previousState = null;
    const clientChannelSnapshots = new Map();

    try {
        // --------------------------------------------------
        // 1. Decode and validate infrastructure
        // --------------------------------------------------

        const channelState = decodeChannelState(
            frame.payload
        );

        if (!connection.manager?.networkManager) {
            throw new Error(
                'Network manager is not available'
            );
        }

        if (!connection.remote?.serverId) {
            throw new Error(
                'Remote server identity is not available'
            );
        }

        const networkManager =
            connection.manager.networkManager;

        if (
            !channelState ||
            typeof channelState.channel !== 'string' ||
            !channelState.channel
        ) {
            throw new Error(
                'CHANNEL_STATE invalid channel name'
            );
        }

        if (!Array.isArray(channelState.members)) {
            throw new Error(
                'CHANNEL_STATE members must be an array'
            );
        }

        if (!Array.isArray(channelState.servers)) {
            throw new Error(
                'CHANNEL_STATE servers must be an array'
            );
        }

        if (
            channelState.topic !== null &&
            channelState.topic !== undefined &&
            typeof channelState.topic !== 'string'
        ) {
            throw new Error(
                'CHANNEL_STATE invalid topic'
            );
        }

        if (
            channelState.ownerServerId !== null &&
            channelState.ownerServerId !== undefined &&
            typeof channelState.ownerServerId !== 'string'
        ) {
            throw new Error(
                'CHANNEL_STATE invalid ownerServerId'
            );
        }

        // --------------------------------------------------
        // 2. Validate server list
        // --------------------------------------------------

        const resolvedServers = new Set();

        for (const serverId of channelState.servers) {
            if (
                typeof serverId !== 'string' ||
                !serverId
            ) {
                throw new Error(
                    'CHANNEL_STATE invalid server entry'
                );
            }

            if (resolvedServers.has(serverId)) {
                throw new Error(
                    `CHANNEL_STATE duplicate server: ${serverId}`
                );
            }

            resolvedServers.add(serverId);
        }

        // --------------------------------------------------
        // 3. Resolve and validate members
        // --------------------------------------------------

        const resolvedMembers = [];
        const memberSet = new Set();
        const memberIds = new Set();

        for (const member of channelState.members) {
            if (
                !member ||
                typeof member.serverId !== 'string' ||
                !member.serverId ||
                typeof member.clientId !== 'string' ||
                !member.clientId
            ) {
                throw new Error(
                    'CHANNEL_STATE invalid member entry'
                );
            }

            const memberKey =
                `${member.serverId}:${member.clientId}`;

            if (memberIds.has(memberKey)) {
                throw new Error(
                    `CHANNEL_STATE duplicate member: ${memberKey}`
                );
            }

            memberIds.add(memberKey);

            const remoteClient = networkManager.getClient(
                member.serverId,
                member.clientId
            );

            if (!remoteClient) {
                throw new Error(
                    `CHANNEL_STATE unknown client ${member.clientId} server=${member.serverId}`
                );
            }

            resolvedMembers.push(remoteClient);
            memberSet.add(remoteClient);

            resolvedServers.add(member.serverId);
        }

        // --------------------------------------------------
        // 4. Validate channel state
        // --------------------------------------------------

        const state = channelState.state;

        if (
            typeof state !== 'string' &&
            (
                typeof state !== 'object' ||
                state === null ||
                Array.isArray(state)
            )
        ) {
            throw new Error(
                'CHANNEL_STATE invalid state'
            );
        }

        const stateObject =
            typeof state === 'object'
                ? state
                : null;

        const resolvedOperators = [];
        const resolvedVoiced = [];

        function resolvePrivileges(
            entries,
            label
        ) {
            if (entries === undefined) {
                return [];
            }

            if (!Array.isArray(entries)) {
                throw new Error(
                    `CHANNEL_STATE ${label} must be an array`
                );
            }

            const resolved = [];
            const seen = new Set();

            for (const entry of entries) {
                if (
                    !entry ||
                    typeof entry.serverId !== 'string' ||
                    !entry.serverId ||
                    typeof entry.clientId !== 'string' ||
                    !entry.clientId
                ) {
                    throw new Error(
                        `CHANNEL_STATE invalid ${label} entry`
                    );
                }

                const key =
                    `${entry.serverId}:${entry.clientId}`;

                if (seen.has(key)) {
                    throw new Error(
                        `CHANNEL_STATE duplicate ${label}: ${key}`
                    );
                }

                seen.add(key);

                const client = networkManager.getClient(
                    entry.serverId,
                    entry.clientId
                );

                if (!client || !memberSet.has(client)) {
                    throw new Error(
                        `CHANNEL_STATE ${label} client is not a channel member: ${entry.clientId}`
                    );
                }

                resolved.push(client);
            }

            return resolved;
        }

        if (stateObject) {
            resolvedOperators.push(
                ...resolvePrivileges(
                    stateObject.operators,
                    'operator'
                )
            );

            resolvedVoiced.push(
                ...resolvePrivileges(
                    stateObject.voiced,
                    'voiced'
                )
            );

            if (
                stateObject.modes !== undefined &&
                (
                    !Array.isArray(stateObject.modes) ||
                    stateObject.modes.some(
                        mode => typeof mode !== 'string'
                    )
                )
            ) {
                throw new Error(
                    'CHANNEL_STATE modes must be an array of strings'
                );
            }

            if (
                stateObject.key !== undefined &&
                stateObject.key !== null &&
                typeof stateObject.key !== 'string'
            ) {
                throw new Error(
                    'CHANNEL_STATE invalid key'
                );
            }

            if (
                stateObject.limit !== undefined &&
                stateObject.limit !== null &&
                (
                    !Number.isInteger(stateObject.limit) ||
                    stateObject.limit <= 0
                )
            ) {
                throw new Error(
                    'CHANNEL_STATE invalid limit'
                );
            }
        }

        // --------------------------------------------------
        // 5. Prepare complete replacement state
        // --------------------------------------------------

        const nextState = stateObject
            ? stateObject.state || 'active'
            : state || 'active';

        const nextModes = new Set(
            stateObject?.modes || []
        );

        const nextKey =
            stateObject?.key || null;

        const nextLimit =
            stateObject?.limit || null;

        const nextOperators = new Set(
            resolvedOperators
        );

        const nextVoiced = new Set(
            resolvedVoiced
        );

        // --------------------------------------------------
        // 6. Resolve channel
        // --------------------------------------------------

        channel = networkManager.getChannel(
            channelState.channel
        );

        if (!channel) {
            channel = networkManager.addChannel({
                name: channelState.channel,
                topic: channelState.topic,
                ownerServerId: channelState.ownerServerId
            });

            createdChannel = true;
        }

        if (
            !channel ||
            !(channel.clients instanceof Set) ||
            !(channel.servers instanceof Set)
        ) {
            throw new Error(
                'CHANNEL_STATE invalid local channel structure'
            );
        }

        // --------------------------------------------------
        // 7. Snapshot current state for rollback
        // --------------------------------------------------

        previousState = {
            topic: channel.topic,
            ownerServerId: channel.ownerServerId,
            state: channel.state,
            modes: channel.modes,
            key: channel.key,
            limit: channel.limit,
            clients: new Set(channel.clients),
            servers: new Set(channel.servers),
            operators: new Set(channel.operators || []),
            voiced: new Set(channel.voiced || [])
        };

        const affectedClients = new Set([
            ...channel.clients,
            ...resolvedMembers
        ]);

        for (const client of affectedClients) {
            if (client.channels instanceof Set) {
                clientChannelSnapshots.set(
                    client,
                    new Set(client.channels)
                );
            }
        }

       // --------------------------------------------------
// 8. Commit merged channel state
// --------------------------------------------------

// CHANNEL_STATE is a partial network view.
// Never delete members that are not present in the
// incoming snapshot. JOIN/PART/QUIT/KICK handle
// membership changes explicitly.

for (const client of resolvedMembers) {
    channel.clients.add(client);

    if (client.channels instanceof Set) {
        client.channels.add(channel);
    }
}

// Rebuild server membership from the merged client set.
// Do not replace it with the sender's potentially
// incomplete server list.
channel.servers = new Set(
    [...channel.clients]
        .map(client => client.serverId)
        .filter(Boolean)
);

channel.operators = new Set([
    ...(channel.operators || []),
    ...nextOperators
]);

channel.voiced = new Set([
    ...(channel.voiced || []),
    ...nextVoiced
]);

channel.topic = channelState.topic ?? channel.topic;

channel.ownerServerId =
    channelState.ownerServerId ||
    channel.ownerServerId;

channel.state = nextState;
channel.modes = nextModes;
channel.key = nextKey;
channel.limit = nextLimit;

// Update network manager state.
networkManager.updateChannelState(
    channelState.channel
);

        // --------------------------------------------------
        // 9. Success
        // --------------------------------------------------

        console.log(
            `[IRIS] ← CHANNEL_STATE ` +
            `${channelState.channel} ` +
            `members=${resolvedMembers.length} ` +
            `servers=${resolvedServers.size} ` +
            `operators=${resolvedOperators.length} ` +
            `voiced=${resolvedVoiced.length}`
        );

      // --------------------------------------------------
// 9. Propagate CHANNEL_STATE to the remaining peers
// --------------------------------------------------

for (const nextConnection of connection.manager.connections) {
    if (
        nextConnection === connection ||
        nextConnection.state !== 'connected' ||
        nextConnection.socket.destroyed
    ) {
        continue;
    }

    try {
        const messageId = frame.messageId;
        const sequence = nextConnection.nextSendSequence();

        const nextFrame = encodeChannelState(
            {
                channel: channelState.channel,
                topic: channelState.topic,
                state: channelState.state,
                ownerServerId: channelState.ownerServerId,
                servers: channelState.servers,
                members: channelState.members
            },
            messageId,
            sequence
        );

        nextConnection.sendTrackedFrame(
            nextFrame,
            messageId
        );

    } catch (error) {
        console.error(
            '[IRIS] CHANNEL_STATE propagation failed:',
            error.message
        );
    }
}

return true;

    } catch (error) {
        // --------------------------------------------------
        // 10. Rollback
        // --------------------------------------------------

        if (channel && previousState) {
            channel.topic = previousState.topic;
            channel.ownerServerId =
                previousState.ownerServerId;

            channel.state = previousState.state;
            channel.modes = previousState.modes;
            channel.key = previousState.key;
            channel.limit = previousState.limit;

            channel.clients = new Set(
                previousState.clients
            );

            channel.servers = new Set(
                previousState.servers
            );

            channel.operators = new Set(
                previousState.operators
            );

            channel.voiced = new Set(
                previousState.voiced
            );

            for (
                const [client, channels]
                of clientChannelSnapshots
            ) {
                if (client.channels instanceof Set) {
                    client.channels = new Set(channels);
                }
            }
        } else if (createdChannel && channel) {
            // Remove newly created channel if commit failed.
            connection.manager.networkManager.channels.delete(
                channel.name
            );
        }

        console.error(
            '[IRIS] Invalid CHANNEL_STATE:',
            error.message
        );

        if (connection?.socket) {
            connection.socket.destroy();
        }

        return false;
    }
};
