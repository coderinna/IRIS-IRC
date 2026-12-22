
'use strict';

async function handleAuth(
    client,
    params,
    trailing,
    authService,
    serverName
) {
    const target = client.nick || '*';

    if (client.registered) {
        client.send(
            `:${serverName} 462 ${target} :You are already registered`
        );
        return;
    }

    if (client.socket.encrypted !== true) {
        client.send(
            `:${serverName} NOTICE ${target} :TLS is required for account authentication`
        );
        return;
    }

    if (
        !params ||
        params.length !== 1 ||
        typeof trailing !== 'string' ||
        trailing.length === 0
    ) {
        client.send(
            `:${serverName} 461 ${target} AUTH :Not enough parameters`
        );
        return;
    }

    if (!authService) {
        client.send(
            `:${serverName} 464 ${target} :Authentication failed`
        );
        return;
    }

    try {
        const result = await authService.authenticate(
            client,
            params[0],
            trailing
        );

        if (!result.success) {
            client.send(
                `:${serverName} 464 ${target} :Authentication failed`
            );
            return;
        }

        client.send(
            `:${serverName} 900 ${target} ${result.account.username} :You are now logged in`
        );
    } catch {
        client.send(
            `:${serverName} 464 ${target} :Authentication failed`
        );
    }
}

module.exports = handleAuth;
