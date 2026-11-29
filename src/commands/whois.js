// src/commands/whois.js

const noSuchNick =
    require('../numerics/noSuchNick');

const whoisUser =
    require('../numerics/whoisUser');

const whoisServer =
    require('../numerics/whoisServer');

const endOfWhois =
    require('../numerics/endOfWhois');

function handleWhois(
    client,
    target,
    getClientByNick,
    getRemoteClientByNick,
    networkManager,
    serverName
) {
    if (!target) {
        return;
    }

    const localClient =
        getClientByNick(target);

    if (localClient) {
        client.send(
            whoisUser(
                serverName,
                client.nick,
                localClient.nick,
                localClient.user,
                localClient.host || 'localhost',
                localClient.realname
            )
        );

        client.send(
            whoisServer(
                serverName,
                client.nick,
                localClient.nick,
                localClient.serverName ||
                serverName
            )
        );

        client.send(
            endOfWhois(
                serverName,
                client.nick,
                target
            )
        );

        return;
    }

    const remoteClient =
        getRemoteClientByNick?.(target);

    if (remoteClient) {
        client.send(
            whoisUser(
                serverName,
                client.nick,
                remoteClient.nick,
                remoteClient.user,
                remoteClient.host || 'localhost',
                remoteClient.realname
            )
        );

        client.send(
            whoisServer(
                serverName,
                client.nick,
                remoteClient.nick,
                remoteClient.serverName ||
                remoteClient.server ||
                serverName
            )
        );
        client.send(
            endOfWhois(
                serverName,
                client.nick,
                target
            )
        );

        return;
    }

    client.send(
        noSuchNick(
            serverName,
            client.nick,
            target
        )
    );
}

module.exports = handleWhois;