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
    networkManager,
    serverName
) {
    if (!target) {
        return;
    }

    // Paikallinen client
    const localClient =
        getClientByNick(target);

    if (localClient) {
        client.send(
            whoisUser(
                serverName,
                client.nick,
                localClient.nick,
                localClient.user,
                'localhost'
            )
        );

        client.send(
            whoisServer(
                serverName,
                client.nick,
                localClient.nick,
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

    // Remote client
    const remoteClient =
        networkManager?.getClients()
            .find(
                remote =>
                    remote.nick &&
                    remote.nick.toLowerCase() ===
                    target.toLowerCase()
            );

    if (remoteClient) {
        client.send(
            whoisUser(
                serverName,
                client.nick,
                remoteClient.nick,
                remoteClient.user,
                remoteClient.host || 'localhost'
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

    // Nicknamea ei löydy
    client.send(
        noSuchNick(
            serverName,
            client.nick,
            target
        )
    );
}

module.exports = handleWhois;