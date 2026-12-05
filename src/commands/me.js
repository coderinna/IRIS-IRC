// src/commands/me.js

const handlePrivmsg = require('./privmsg');

function handleMe(
    client,
    target,
    message,
    getClientByNick,
    getChannel,
    getRemoteClientByNick
) {
    if (!message || !message.trim()) {
        return;
    }

    const action = `\x01ACTION ${message.replace(/\x01/g, '')}\x01`;

    handlePrivmsg(
        client,
        target,
        action,
        getClientByNick,
        getChannel,
        getRemoteClientByNick
    );
}

module.exports = handleMe;