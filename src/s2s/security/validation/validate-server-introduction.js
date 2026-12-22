
module.exports = function validateServerIntroduction({
    server,
    trustRegistry,
    networkPolicy,
    serverPolicy
}) {
    if (!server?.serverId) {
        return {
            valid: false,
            reason: 'SERVER_ID_MISSING'
        };
    }

    if (!server.serverRole) {
        return {
            valid: false,
            reason: 'SERVER_ROLE_MISSING'
        };
    }

    if (
        !trustRegistry ||
        typeof trustRegistry.getServer !== 'function' ||
        typeof trustRegistry.hasPermission !== 'function'
    ) {
        return {
            valid: false,
            reason: 'TRUST_REGISTRY_MISSING'
        };
    }

    if (
        !networkPolicy ||
        !Array.isArray(networkPolicy.allowedServerRoles)
    ) {
        return {
            valid: false,
            reason: 'NETWORK_POLICY_INVALID'
        };
    }

    if (
        !serverPolicy ||
        serverPolicy.allowServerIntroduction !== true ||
        !Array.isArray(serverPolicy.allowedServerRoles)
    ) {
        return {
            valid: false,
            reason: 'LOCAL_POLICY_DENIED'
        };
    }

    const trustedServer =
        trustRegistry.getServer(server.serverId);

    if (!trustedServer) {
        return {
            valid: false,
            reason: 'SERVER_NOT_TRUSTED'
        };
    }

    if (
        !trustRegistry.hasPermission(
            server.serverId,
            'introduce'
        )
    ) {
        return {
            valid: false,
            reason: 'INTRODUCTION_PERMISSION_DENIED'
        };
    }

    if (
        networkPolicy.allowedServerRoles.length > 0 &&
        !networkPolicy.allowedServerRoles.includes(
            server.serverRole
        )
    ) {
        return {
            valid: false,
            reason: 'NETWORK_ROLE_NOT_ALLOWED'
        };
    }

    if (
        serverPolicy.allowedServerRoles.length > 0 &&
        !serverPolicy.allowedServerRoles.includes(
            server.serverRole
        )
    ) {
        return {
            valid: false,
            reason: 'LOCAL_ROLE_NOT_ALLOWED'
        };
    }

    return {
        valid: true,
        serverId: server.serverId
    };
};
