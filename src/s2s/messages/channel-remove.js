
'use strict';

const {
    TYPES,
    encodeFrame
} = require('../protocol/frame/frame.js');

const {
    encodeFields,
    decodeFields
} = require('../protocol/tlv/tlv.js');

const FIELDS = {
    CHANNEL: 0x01,
    SERVER_ID: 0x02
};

function encodeChannelRemove(
    { channel, serverId },
    messageId,
    sequence = 0n
) {
    if (
        typeof channel !== 'string' ||
        !channel.trim() ||
        typeof serverId !== 'string' ||
        !serverId.trim()
    ) {
        throw new Error(
            'IRIS CHANNEL_REMOVE requires channel and serverId'
        );
    }

    if (
        !Buffer.isBuffer(messageId) ||
        messageId.length !== 16
    ) {
        throw new TypeError(
            'IRIS CHANNEL_REMOVE messageId must be a 16-byte Buffer'
        );
    }

    const payload = encodeFields([
        {
            type: FIELDS.CHANNEL,
            value: channel
        },
        {
            type: FIELDS.SERVER_ID,
            value: serverId
        }
    ]);

    return encodeFrame({
        type: TYPES.CHANNEL_REMOVE,
        messageId,
        sequence,
        payload
    });
}

function decodeChannelRemove(payload) {
    const fields = decodeFields(payload);

    const result = {
        channel: null,
        serverId: null
    };

    const seen = new Set();

    for (const field of fields) {
        if (
            field.type !== FIELDS.CHANNEL &&
            field.type !== FIELDS.SERVER_ID
        ) {
            continue;
        }

        if (seen.has(field.type)) {
            throw new Error(
                `IRIS CHANNEL_REMOVE duplicate field: 0x${field.type.toString(16)}`
            );
        }

        seen.add(field.type);

        const value = field.value.toString('utf8');

        if (field.type === FIELDS.CHANNEL) {
            result.channel = value;
        } else {
            result.serverId = value;
        }
    }

    if (
        typeof result.channel !== 'string' ||
        !result.channel.trim() ||
        typeof result.serverId !== 'string' ||
        !result.serverId.trim()
    ) {
        throw new Error(
            'IRIS CHANNEL_REMOVE missing required fields'
        );
    }

    return result;
}

module.exports = {
    FIELDS,
    encodeChannelRemove,
    decodeChannelRemove
};
