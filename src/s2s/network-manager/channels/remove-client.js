module.exports = function removeClient(
    networkManager,
    channelName,
    client
) {
    const channel =
        networkManager.channels.get(channelName);

    if (!channel) {
        return false;
    }

    const removed = channel.removeClient(client);

    if (!removed) {
        return false;
    }

    channel.removeOperator(client);
    channel.removeVoice(client);

    networkManager.updateChannelState(channelName);

    return true;
};