const numeric = require('./numeric.js');

module.exports = function endOfWhois(
    serverName,
    requesterNick,
    targetNick
) {
    return numeric(
        serverName,
        '318',
        requesterNick,
        `${targetNick} :End of /WHOIS list`
    );
};
