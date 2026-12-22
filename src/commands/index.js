
// keskitetty komento keskus
const handleKick = require('./kick');
const handleStats = require('./stats');
const handleNotice = require('./notice');
const handleCap = require('./cap');
const handleNick = require('./nick');
const handleUser = require('./user');
const handlePing = require('./ping');
const handleJoin = require('./join');
const handlePart = require('./part');
const handleAuth = require('./auth');
const handlePrivmsg = require('./privmsg');
const handleQuit = require('./quit');
const handleMode = require('./mode');
const handleWho = require('./who');
const handleNames = require('./names');
const handleTopic = require('./topic');
const handleWhois = require('./whois');
const handleMe = require('./me');

const commands = {
    STATS: handleStats,
    CAP: handleCap,
    AUTH: handleAuth,
    NICK: handleNick,
    USER: handleUser,
    PING: handlePing,
    PONG: () => {},
    JOIN: handleJoin,
    PART: handlePart,
    PRIVMSG: handlePrivmsg,
    QUIT: handleQuit,
    MODE: handleMode,
    WHO: handleWho,
    WHOIS: handleWhois,
    NOTICE: handleNotice,
    NAMES: handleNames,
    TOPIC: handleTopic,
    ME: handleMe,
    KICK: handleKick,
};

function getCommand(command) {
    return commands[command.toUpperCase()];
}

module.exports = {
    commands,
    getCommand
};