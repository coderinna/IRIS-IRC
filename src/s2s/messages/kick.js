
const {
    TYPES,
    encodeFrame
} = require('../protocol/frame/frame.js');

const {
    encodeFields,
    decodeFields
} = require('../protocol/tlv/tlv.js');

const FIELDS = Object.freeze({
    KICKER_CLIENT_ID: 0x01,
    KICKER_SERVER_ID: 0x02,
    TARGET_CLIENT_ID: 0x03,
    TARGET_SERVER_ID: 0x04,
    CHANNEL: 0x05,
    REASON: 0x06
});

function encodeKick({
    kickerClientId,
    kickerServerId,
    targetClientId,
    targetServerId,
    channel,
    reason = ''
}, messageId, sequence = 0n) {
    if (!kickerClientId || !kickerServerId) {
        throw new Error('IRIS KICK requires kicker identity');
    }

    if (!targetClientId || !targetServerId) {
        throw new Error('IRIS KICK requires target identity');
    }

    if (!channel) {
        throw new Error('IRIS KICK requires channel');
    }

    if (
        !Buffer.isBuffer(messageId) ||
        messageId.length !== 16
    ) {
        throw new TypeError(
            'IRIS KICK messageId must be a 16-byte Buffer'
        );
    }

    const payload = encodeFields([
        {
            type: FIELDS.KICKER_CLIENT_ID,
            value: kickerClientId
        },
        {
            type: FIELDS.KICKER_SERVER_ID,
            value: kickerServerId
        },
        {
            type: FIELDS.TARGET_CLIENT_ID,
            value: targetClientId
        },
        {
            type: FIELDS.TARGET_SERVER_ID,
            value: targetServerId
        },
        {
            type: FIELDS.CHANNEL,
            value: channel
        },
        {
            type: FIELDS.REASON,
            value: reason
        }
    ]);

    return encodeFrame({
        type: TYPES.KICK,
        messageId,
        sequence,
        payload
    });
}

function decodeKick(payload) {
    const fields = decodeFields(payload);

    const kick = {
        kickerClientId: null,
        kickerServerId: null,
        targetClientId: null,
        targetServerId: null,
        channel: null,
        reason: ''
    };

    const seen = new Set();

    for (const field of fields) {
        if (seen.has(field.type)) {
            throw new Error(
                `IRIS KICK duplicate field: 0x${field.type.toString(16)}`
            );
        }

        seen.add(field.type);

        const value = field.value.toString('utf8');

        switch (field.type) {
            case FIELDS.KICKER_CLIENT_ID:
                kick.kickerClientId = value;
                break;

            case FIELDS.KICKER_SERVER_ID:
                kick.kickerServerId = value;
                break;

            case FIELDS.TARGET_CLIENT_ID:
                kick.targetClientId = value;
                break;

            case FIELDS.TARGET_SERVER_ID:
                kick.targetServerId = value;
                break;

            case FIELDS.CHANNEL:
                kick.channel = value;
                break;

            case FIELDS.REASON:
                kick.reason = value;
                break;

            default:
                break;
        }
    }

    for (const field of [
        'kickerClientId',
        'kickerServerId',
        'targetClientId',
        'targetServerId',
        'channel'
    ]) {
        if (!kick[field]) {
            throw new Error(`IRIS KICK missing ${field}`);
        }
    }

    return kick;
}

module.exports = {
    FIELDS,
    encodeKick,
    decodeKick
};
