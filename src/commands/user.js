function handleUser(
    client,
    username,
    params,
    trailing,
    registerClient
) {
    console.log('[USER]', {
        username,
        params,
        trailing
    });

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