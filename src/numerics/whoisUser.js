const numeric = require('./numeric.js');

module.exports = function whoisUser(
    serverName,
    requesterNick,
    targetNick,
    user,
    host
) {
    return numeric(
        serverName,
        '311',
        requesterNick,
        `${targetNick} ${user || '*'} ${host || 'localhost'} * :${targetNick}`
    );
};
