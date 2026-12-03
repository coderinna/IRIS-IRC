const crypto = require('crypto');

function verifyServerSecret(s2s, serverId, receivedSecret) {
    const server = s2s.getServer(serverId);

    if (!server || typeof receivedSecret !== 'string') {
        return false;
    }

    const expected = Buffer.from(
        server.secret,
        'utf8'
    );

    const received = Buffer.from(
        receivedSecret,
        'utf8'
    );

    if (expected.length !== received.length) {
        return false;
    }

    return crypto.timingSafeEqual(
        expected,
        received
    );
}

module.exports = verifyServerSecret;