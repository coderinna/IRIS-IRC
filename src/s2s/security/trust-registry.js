
const verifyServerSecret = require('./helpers/verify-server-secret.js');
const addServer = require('./helpers/add-server.js');

class TrustRegistry {
    constructor() {
        this.servers = new Map();
    }

  addServer(options) {
    return addServer(this, options);
}

    removeServer(serverId) {
        return this.servers.delete(serverId);
    }

    getServer(serverId) {
        return this.servers.get(serverId) || null;
    }

    isTrusted(serverId) {
        return this.servers.has(serverId);
    }

    hasPermission(serverId, permission) {
        const server = this.getServer(serverId);

        if (!server) {
            return false;
        }

        return server.permissions[permission] === true;
    }

verifySecret(serverId, receivedSecret) {
    return verifyServerSecret(
        this,
        serverId,
        receivedSecret
    );
}
}

module.exports = TrustRegistry;