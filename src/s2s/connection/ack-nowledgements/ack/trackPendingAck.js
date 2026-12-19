const {
    decodeHeader,
    HEADER_SIZE
} = require('../../../protocol/frame/frame.js');

const trackPendingAck = (
    connection,
    messageId,
    frame,
    action = null
) => {
    if (
        !Buffer.isBuffer(messageId) ||
        messageId.length !== 16
    ) {
        throw new TypeError(
            'IRIS pending ACK messageId must be a 16-byte Buffer'
        );
    }

    if (
        !Buffer.isBuffer(frame) ||
        frame.length < HEADER_SIZE
    ) {
        throw new TypeError(
            'IRIS pending ACK frame must be a valid Buffer'
        );
    }

    const id = messageId.toString('hex');

    if (connection.pendingAcks.has(id)) {
        console.error(
            `[IRIS] Duplicate pending ACK messageId: ${id}`
        );

        connection.socket.destroy();
        return false;
    }

    if (
        connection.pendingAcks.size >=
        connection.maxPendingAcks
    ) {
        console.error(
            '[IRIS] S2S pending ACK limit exceeded'
        );

        connection.socket.destroy();
        return false;
    }

    const header = decodeHeader(frame);

    const payload = Buffer.from(
        frame.subarray(
            HEADER_SIZE,
            HEADER_SIZE + header.payloadLength
        )
    );

    const now = Date.now();

    connection.pendingAcks.set(id, {
        createdAt: now,
        lastSentAt: now,
        attempts: 1,
        type: header.type,
        sequence: header.sequence,
        version: header.version,
        flags: header.flags,
        payload,
        action
    });

    return true;
};

module.exports = trackPendingAck;