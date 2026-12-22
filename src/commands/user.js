function handleUser(
    client,
    username,
    params,
    trailing,
    registerClient
) {

    if (!username) {
        return;
    }

    client.user = username;

    if (trailing) {
        client.realname = trailing;
    }

    registerClient(client);
}

module.exports = handleUser;