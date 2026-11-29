const numeric = require('./numeric.js');

module.exports = function whoisServer(
    serverName,
    requesterNick,
    targetNick,
    targetServer
) {
    return numeric(
        serverName,
        '312',
        requesterNick,
        `${targetNick} ${targetServer} :IRIS IRC Server`
    );
};
