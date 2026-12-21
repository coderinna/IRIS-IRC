
const events = require('../events');

function handleKick(
    client,
    channelName,
    targetNick,
    reason,
    getChannel,
    getClientByNick,
    getRemoteClientByNick,
    serverName,
    deleteChannel
) {
    if (!channelName || !targetNick) {
        client.send(
            `:${serverName} 461 ${client.nick} KICK :Not enough parameters`
        );
        return;
    }

    const channel = getChannel(channelName);

    if (!channel) {
        client.send(
            `:${serverName} 403 ${client.nick} ${channelName} :No such channel`
        );
        return;
    }

    if (!channel.hasClient(client)) {
        client.send(
            `:${serverName} 442 ${client.nick} ${channel.name} :You're not on that channel`
        );
        return;
    }

    if (!channel.isOperator(client)) {
        client.send(
            `:${serverName} 482 ${client.nick} ${channel.name} :You're not channel operator`
        );
        return;
    }

    const target = [...channel.clients].find(
        member =>
            member.nick?.toLowerCase() === targetNick.toLowerCase()
    );

    if (!target) {
        const exists =
            getClientByNick?.(targetNick) ||
            getRemoteClientByNick?.(targetNick);

        if (exists) {
            client.send(
                `:${serverName} 441 ${client.nick} ${targetNick} ${channel.name} :They aren't on that channel`
            );
        } else {
            client.send(
                `:${serverName} 401 ${client.nick} ${targetNick} :No such nick`
            );
        }

        return;
    }

    const kickReason = reason || client.nick;

    const message =
        `:${client.mask} KICK ${channel.name} ${target.nick}` +
        ` :${kickReason}`;

    // KICK välitetään kanavan jäsenille ennen jäsenyyden poistoa.
    channel.broadcast(message);

    // Poista jäsenyys sekä siihen liittyvät oikeudet.
    const removed = channel.removeClient(target);

    if (!removed) {
        return;
    }

    channel.removeOperator(target);
    channel.removeVoice(target);

    events.emit('channel:kicked', {
        client: target,
        kicker: client,
        channel,
        reason: kickReason
    });

    if (channel.isEmpty()) {
        deleteChannel(channel.name);
    }
}

module.exports = handleKick;
