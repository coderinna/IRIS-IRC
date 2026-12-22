// src/commands/router.js

const { getCommand } = require('./index');

function createCommandRouter({
    serverName,
    core,
    status,
    registerClient,
    getOrCreateChannel,
    networkManager,
    getChannel,
    deleteChannel,
    getClientByNick,
    getRemoteClientByNick,
    removeClient,
    authService
}) {
    return function routeCommand(client, parsed) {
            if (!parsed) {
        return false;
    }


        const {
            command,
            params,
            trailing
        } = parsed;

        const handler = getCommand(command);

        if (!handler) {
            return false;
        }

        switch (command) {
            case 'AUTH':
                handler(
                    client,
                    params,
                    trailing,
                    authService,
                    serverName
                );
                break;

            case 'CAP':
                handler(
                    client,
                    params,
                    serverName
                );
                break;

                case 'NAMES':
    handler(
        client,
        params[0],
        getChannel,
        networkManager,
        serverName
    );
    break;

case 'NICK':
    handler(
        client,
        params[0],
        registerClient,
        getClientByNick,
        networkManager
    );
    break;

case 'WHOIS':
    handler(
        client,
        params[0],
        getClientByNick,
        getRemoteClientByNick,
        networkManager,
        serverName
    );
    break;
    
            case 'USER':
    handler(
        client,
        params[0],
        params,
        trailing,
        registerClient
    );
                break;

            case 'PING':
                handler(
                    client,
                    params,
                    trailing
                );
                break;

case 'JOIN':
    handler(
        client,
        params[0] || trailing,
        params[1],
        getOrCreateChannel,
        getChannel,
        serverName,
        networkManager
    );
    break;

            case 'PART':
                handler(
                    client,
                    params[0],
                    trailing || '',
                    getChannel,
                    deleteChannel
                );
                break;

                case 'KICK':
    handler(
        client,
        params[0],
        params[1],
        trailing,
        getChannel,
        getClientByNick,
        getRemoteClientByNick,
        serverName,
        deleteChannel
    );
    break;

case 'PRIVMSG':
    handler(
        client,
        params[0],
        trailing,
        getClientByNick,
        getChannel,
        getRemoteClientByNick
    );
    break;

case 'NOTICE':
    handler(
        client,
        params[0],
        trailing,
        getClientByNick,
        getChannel,
        getRemoteClientByNick
    );
    break;

case 'QUIT':
    handler(
        client,
        trailing || 'Quit',
        deleteChannel
    );
    break;

case 'ME':
    handler(
        client,
        params[0],
        trailing,
        getClientByNick,
        getChannel,
        getRemoteClientByNick
    );
    break;

case 'MODE':
    handler(
        client,
        params,
        getChannel,
        serverName
    );
    break;

case 'TOPIC':
    handler(
        client,
        params[0],
        trailing,
        getChannel,
        serverName
    );
    break;

case 'WHO':
    handler(
        client,
        params[0],
        getChannel,
        serverName
    );
    break;


case 'STATS':
    handler(
        client,
        status,
        core
    );
    break;

            case 'PONG':
                handler(client);
                break;

            default:
                break;
        }

        return true;
    };
}

module.exports = {
    createCommandRouter
};