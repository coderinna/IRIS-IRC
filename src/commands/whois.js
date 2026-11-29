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
                localClient
            )
        );

        client.send(
            whoisServer(
                serverName,
                client.nick,
                serverName,
                localClient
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
                remoteClient
            )
        );

        client.send(
            whoisServer(
                serverName,
                client.nick,
                remoteClient.serverName ||
                remoteClient.server ||
                serverName,
                remoteClient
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

    // Tuntematon nickname
    client.send(
        noSuchNick(
            serverName,
            client.nick,
            target
        )
    );
}

module.exports = handleWhois;