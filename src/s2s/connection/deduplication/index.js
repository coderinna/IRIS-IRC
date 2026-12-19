const isDuplicate = (
    connection,
    messageId
) => {
    const id = messageId.toString('hex');

    if (!connection.messageIds.has(id)) {
        return false;
    }

    console.log(
        `[IRIS] Duplicate message ignored: ${id}`
    );

    return true;
};

const markProcessed = (
    connection,
    messageId
) => {
    const id = messageId.toString('hex');

    if (connection.messageIds.has(id)) {
        return;
    }

    connection.messageIds.add(id);

    if (
        connection.messageIds.size >
        connection.maxMessageIds
    ) {
        const oldest =
            connection.messageIds.values().next().value;

        connection.messageIds.delete(oldest);
    }
};

module.exports = {
    isDuplicate,
    markProcessed
};