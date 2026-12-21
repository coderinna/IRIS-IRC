const trackPendingAck =
    require('./trackPendingAck.js');

const FRAME_ACTIONS = {
    0x1B: 'sync',
    0x1A: 'route',
    0x10: 'sync',
    0x17: 'sync',
    0x11: 'route',
    0x12: 'route',
    0x13: 'route',
    0x14: 'route',
    0x15: 'route',
    0x16: 'route',
    0x18: 'route',
    0x19: 'route'
};

const sendTrackedFrame = (
    connection,
    frame,
    messageId
) => {
    if (
        !Buffer.isBuffer(messageId) ||
        messageId.length !== 16
    ) {
        throw new TypeError(
            'IRIS tracked frame messageId must be a 16-byte Buffer'
        );
    }

    if (!Buffer.isBuffer(frame) || frame.length < 32) {
        return false;
    }

    const id = messageId.toString('hex');
    const frameType = frame.readUInt8(1);
    const action = FRAME_ACTIONS[frameType] || null;

    if (
        !trackPendingAck(
            connection,
            messageId,
            frame,
            action
        )
    ) {
        return false;
    }

    try {
        const sent = connection.sendFrame(
            frame,
            action
        );

        if (!sent) {
            connection.pendingAcks.delete(id);
        }

        return sent;
    } catch (error) {
        connection.pendingAcks.delete(id);
        throw error;
    }
};

module.exports = sendTrackedFrame;