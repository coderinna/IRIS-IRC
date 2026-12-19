
const startPendingAckCleanup = connection => {
    if (connection.pendingAckCleanupInterval) {
        return;
    }

    connection.pendingAckCleanupInterval = setInterval(() => {
        const now = Date.now();

        for (const [messageId, pending] of connection.pendingAcks) {
            if (now - pending.createdAt < connection.pendingAckTimeout) {
                continue;
            }

            console.error(
                `[IRIS] S2S ACK timeout: ${messageId} ` +
                `type=0x${pending.type.toString(16)} ` +
                `sequence=${pending.sequence}`
            );

            // An unacknowledged frame means delivery is uncertain.
            // Do not silently discard it and leave the connection active.
            connection.pendingAcks.clear();

            if (
                connection.state !== 'closed' &&
                connection.state !== 'closing'
            ) {
                connection.destroy();
            }

            break;
        }
    }, 5_000);
};

module.exports = startPendingAckCleanup;
