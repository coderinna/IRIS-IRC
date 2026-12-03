function addServer(s2s, {
    serverId,
    secret,
    permissions = {}
}) {
    if (!serverId || typeof serverId !== 'string') {
        throw new Error('Invalid server ID');
    }

    if (!secret || typeof secret !== 'string') {
        throw new Error('Invalid server secret');
    }

    if (s2s.servers.has(serverId)) {
        throw new Error(
            `Server already trusted: ${serverId}`
        );
    }

    s2s.servers.set(serverId, {
        serverId,
        secret,
        permissions: {
            connect: permissions.connect ?? true,
            introduce: permissions.introduce ?? false,
            route: permissions.route ?? true,
            sync: permissions.sync ?? true
        }
    });

    return true;
}

module.exports = addServer;