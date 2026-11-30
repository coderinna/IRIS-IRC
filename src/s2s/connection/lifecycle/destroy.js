function destroy(connection) {
    if (connection.socket.destroyed) {
        return;
    }

    console.error(
        '[IRIS DEBUG] CONNECTION DESTROY',
        JSON.stringify({
            local: connection.manager?.serverId,
            remote: connection.remote?.serverId,
            state: connection.state,
            authenticated: connection.authenticated
        })
    );

    console.error(
        new Error('[IRIS DEBUG] destroy() call stack').stack
    );

    connection.socket.destroy();
}

module.exports =
    destroy;