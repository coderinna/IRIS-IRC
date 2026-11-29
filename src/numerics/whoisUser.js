const numeric = require('./numeric.js');

module.exports = function whoisUser(
    serverName,
    requesterNick,
    targetNick,
    user,
    host,
    realname
) {
    return numeric(
        serverName,
        '311',
        requesterNick,
        `${targetNick} ${user || '*'} ${host || 'localhost'} * :${realname || targetNick}`
    );
};