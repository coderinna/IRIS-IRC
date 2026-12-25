// src/s2s/connections/connection.js
// tämä tiedosto refaktroidaan hirveä möykky!

const crypto = require('crypto');

const FrameParser = require('../protocol/parser/parser.js');
const {
    authorizeAction
} = require('../security');
const handleChannelRemove =
    require('./handlers/channel-remove');
const handleTopic = require('./handlers/topic');
const handleMode = require('./handlers/mode');
const lifecycle = require('./lifecycle/index.js');
const transport = require('./transport/index.js');
const acknowledgements =   require('./ack-nowledgements/index.js');
const heartbeat =  require('./heartbeat/index.js');
const validation =   require('./validation/index.js');
const deduplication =   require('./deduplication/index.js');
const stateValidation =  require('./state-validation/index.js');
const messages =
    require('./messages/index.js');
const outboundValidation =  require('./outbound-validation/index.js');
const {
    encodeChannelState
} = require('../messages/channel-state');

const {
    encodeClient
} = require('../messages/client');


const {   STATES } = require('./states.js');

const {
    TYPES,
    encodeFrame
} = require('../protocol/frame/frame.js');

const MAX_SEQUENCE =
    0xffffffffffffffffn;

const handleClient = require('./handlers/client');
const handleNick = require('./handlers/nick');
const handleJoin = require('./handlers/join');
const handlePart = require('./handlers/part');
const handleQuit = require('./handlers/quit');

const handleKick = require('./handlers/kick');
const handleMessage = require('./handlers/message');
    const handleNotice = require('./handlers/notice');
const handlePing = require('./handlers/ping.js');
const handlePong = require('./handlers/pong.js');
const handleAck = require('./handlers/ack.js');
const handleHello = require('./handlers/hello.js');
const handleAuth = require('./handlers/auth.js');
const handleServer = require('./handlers/server.js');
const handleReady = require('./handlers/ready.js');
const handleChannelState =
    require('./handlers/channel-state.js');

class S2SConnection {
    constructor(socket, options = {}) {
        this.socket = socket;

                this.manager =
            options.manager || null;

            this.trustRegistry =
    options.trustRegistry ||
    this.manager?.trustRegistry ||
    null;

this.networkPolicy =
    options.networkPolicy ||
    this.manager?.networkPolicy ||
    null;

this.serverPolicy =
    options.serverPolicy ||
    this.manager?.serverPolicy ||
    null;

        this.networkManager =
            options.networkManager ||
            this.manager?.networkManager ||
            null;


        this.serverId =
            options.serverId || 'iris-01';

        this.serverName =
            options.serverName || 'iris.local';

        this.serverVersion =
            options.serverVersion || 'iris-irc/0.1';

        this.serverRole =
            options.serverRole || 'hub';

        this.capabilities =
            options.capabilities || [
                'message-id',
                'multiserver',
                'channel-sync'
            ];

   this.authToken =
    options.authToken || null;

        this.state = STATES.CONNECTING;

        this.parser = new FrameParser();

this.maxChunkSize = 64 * 1024;
this.sendQueue = [];
this.sending = false;
this.maxSendQueue = 1000;


lifecycle.startHandshakeTimeout(this);

        this.remote = {
            serverId: null,
            serverName: null,
            serverVersion: null,
            serverRole: null,
            capabilities: []
        };

      this.messageIds = new Set();
this.maxMessageIds = 100_000;
this.pendingAcks = new Map();
this.maxPendingAcks = 10_000;

this.pendingAckTimeout =
    options.pendingAckTimeout ?? 30_000;
this.pendingAckCleanupInterval = null;

this.unknownAckCount = 0;
this.unknownAckWindowStartedAt = 0;
this.maxUnknownAcks = 20;
this.unknownAckWindow = 10_000;

this.rateLimit = {
    startedAt: Date.now(),
    windowMs: 10_000,
    frames: 0,
    maxFrames: 1_000
};

this.heartbeatInterval = null;
this.heartbeatTimeout = null;
this.heartbeatIntervalMs = 10_000;
this.heartbeatTimeoutMs = 5_000;

this.sendSequence = 0n;
this.receiveSequence = 0n;

        this.handlers = {
            [TYPES.CHANNEL_REMOVE]:
    frame => handleChannelRemove(this, frame),
    [TYPES.HELLO]: frame => handleHello(this, frame),
    [TYPES.READY]: frame => handleReady(this, frame),
    [TYPES.CLIENT]: frame => handleClient(this, frame),
    [TYPES.NICK]: frame => handleNick(this, frame),
    [TYPES.JOIN]: frame => handleJoin(this, frame),
    [TYPES.PART]: frame => handlePart(this, frame),
    [TYPES.QUIT]: frame => handleQuit(this, frame),
    [TYPES.KICK]: frame => handleKick(this, frame),
    [TYPES.MESSAGE]: frame => handleMessage(this, frame),
    [TYPES.NOTICE]: frame => handleNotice(this, frame),
[TYPES.PING]: frame => handlePing(this, frame),
[TYPES.PONG]: frame => handlePong(this, frame),
[TYPES.ACK]: frame => handleAck(this, frame),
[TYPES.AUTH]: frame => handleAuth(this, frame),
[TYPES.MODE]: frame => handleMode(this, frame),
[TYPES.SERVER]: frame => handleServer(this, frame),
[TYPES.TOPIC]: frame => handleTopic(this, frame),
[TYPES.CHANNEL_STATE]:
    frame => handleChannelState(
        this,
        frame
    ),
};

        this.setupSocket();
    }

setupSocket() {
    const originalDestroy =
        this.socket.destroy.bind(this.socket);

    this.socket.destroy = (...args) => {
        console.error(
            '[IRIS DEBUG] SOCKET DESTROY',
            JSON.stringify({
                local: this.manager?.serverId || this.serverId,
                remote: this.remote?.serverId || 'unknown',
                state: this.state,
                authenticated: this.authenticated,
                destroyed: this.socket.destroyed
            })
        );

        console.error(
            new Error(
                '[IRIS DEBUG] socket.destroy() call stack'
            ).stack
        );

        return originalDestroy(...args);
    };

    transport.setupSocket(this);
}

cleanup() {
    lifecycle.cleanup(this);
}

destroy() {
    lifecycle.destroy(this);
}

syncClients() {
    if (!this.manager?.networkManager) {
        throw new Error(
            'Network manager is not available'
        );
    }

    const clients =
        this.manager.networkManager.getClients();

    console.log(
        `[IRIS] → CLIENT STATE SYNC ` +
        `remote=${this.remote.serverId || 'unknown'} ` +
        `clients=${clients.length}`
    );

    for (const client of clients) {
        const messageId =
            crypto.randomBytes(16);

        const sequence =
            this.nextSendSequence();

        const frame =
            encodeClient(
                {
                    clientId:
                        client.clientId,

                    nick:
                        client.nick,

                    user:
                        client.user || '',

                    host:
                        client.host || '',

                    serverId:
                        client.serverId
                },
                messageId,
                sequence
            );

        this.sendTrackedFrame(
            frame,
            messageId
        );

        console.log(
            `[IRIS] → CLIENT STATE ` +
            `${client.serverId}:${client.clientId} ` +
            `${client.nick} ` +
            `remote=${this.remote.serverId || 'unknown'}`
        );
    }
}


syncChannels() {
    if (
        !this.manager?.getLocalChannels ||
        !this.manager?.networkManager
    ) {
        throw new Error(
            'Network channel provider is not available'
        );
    }

    const networkManager =
        this.manager.networkManager;

    const localChannels =
        this.manager.getLocalChannels();

    console.log(
        `[IRIS] → CHANNEL STATE SYNC ` +
        `remote=${this.remote.serverId || 'unknown'} ` +
        `channels=${localChannels.length}`
    );

    for (const localChannel of localChannels) {
        const channel =
            networkManager.getChannel(localChannel.name);

        if (!channel) {
            console.warn(
                `[IRIS] CHANNEL_STATE skipped: ` +
                `${localChannel.name} is not in network state`
            );
            continue;
        }

        const members = [...channel.clients].map(client => ({
            clientId: client.clientId || client.id,
            nick: client.nick,
            serverId: client.serverId
        }));

        const servers = [...channel.servers];

        const channelState =
            localChannel.getState();

        const operators = [
            ...(channel.operators || [])
        ].map(client => ({
            clientId: client.clientId || client.id,
            serverId: client.serverId
        }));

        const voiced = [
            ...(channel.voiced || [])
        ].map(client => ({
            clientId: client.clientId || client.id,
            serverId: client.serverId
        }));

        for (const member of members) {
            if (!member.clientId || !member.serverId) {
                throw new Error(
                    `Invalid CHANNEL_STATE member identity: ${JSON.stringify(member)}`
                );
            }
        }

        const messageId =
            crypto.randomBytes(16);

        const sequence =
            this.nextSendSequence();

        const frame = encodeChannelState(
            {
                channel: localChannel.name,
                topic: channel.topic ?? localChannel.getTopic(),
                state: {
                    ...channelState,
                    operators,
                    voiced,
                    modes: [...(channel.modes || [])],
                    key: channel.key ?? null,
                    limit: channel.limit ?? null
                },
                ownerServerId:
                    channel.ownerServerId ||
                    localChannel.getOwnerServerId(),
                servers,
                members
            },
            messageId,
            sequence
        );

        this.sendTrackedFrame(
            frame,
            messageId
        );

        console.log(
            `[IRIS] → CHANNEL_STATE ` +
            `${localChannel.name} ` +
            `members=${members.length} ` +
            `servers=${servers.length} ` +
            `operators=${operators.length} ` +
            `voiced=${voiced.length} ` +
            `remote=${this.remote.serverId || 'unknown'}`
        );
    }
}


nextSendSequence() {
    if (
        this.sendSequence >
        MAX_SEQUENCE
    ) {
        throw new Error(
            'IRIS outbound sequence exhausted'
        );
    }

    const sequence =
        this.sendSequence;

    this.sendSequence++;

    console.log(
        `[IRIS] → NEXT SEQUENCE ${sequence} remote=${this.remote.serverId || 'unknown'}`
    );

    return sequence;
}

startPendingAckCleanup() {
    acknowledgements.startPendingAckCleanup(this);
}

trackPendingAck(messageId, frame) {
    return acknowledgements.trackPendingAck(
        this,
        messageId,
        frame
    );
}

sendTrackedFrame(frame, messageId) {
    return acknowledgements.sendTrackedFrame(
        this,
        frame,
        messageId
    );
}

startHeartbeat() {
    heartbeat.startHeartbeat(this);
}

start() {
    lifecycle.start(this);
}

sendHello() {
    return messages.sendHello(this);
}

sendAuth() {
    return messages.sendAuth(this);
}

sendServer(server = null) {
    return messages.sendServer(
        this,
        server
    );
}

sendReady() {
    return messages.sendReady(this);
}

sendAck(acknowledgedMessageId) {
    return messages.sendAck(
        this,
        acknowledgedMessageId
    );
}


sendFrame(frame, action = null) {
    console.log( `[IRIS] → SEND FRAME type=0x${frame.readUInt8(1).toString(16)} sequence=${frame.readBigUInt64BE(8)}` );

    if (
        !outboundValidation.validateOutgoingFrame(
            this,
            frame,
            action
        )
    ) {
        return false;
    }

    return transport.sendFrame(this, frame);
}

flushSendQueue() {
    transport.flushSendQueue(this);
}

handleData(chunk) {
    transport.handleData(
        this,
        chunk
    );
}

handleFrame(frame) {
    console.log(
        `[IRIS] ← FRAME type=0x${frame.type.toString(16)} ` +
        `messageId=${frame.messageId?.toString('hex') || 'none'}`
    );

    if (
        !validation.validateIncomingFrame(
            this,
            frame
        )
    ) {
        return;
    }

    const ACK_REQUIRED_TYPES = [
        TYPES.CHANNEL_REMOVE,
        TYPES.CLIENT,
        TYPES.NICK,
        TYPES.JOIN,
        TYPES.PART,
        TYPES.QUIT,
        TYPES.KICK,
        TYPES.MESSAGE,
        TYPES.MODE,
        TYPES.TOPIC,
        TYPES.CHANNEL_STATE
    ];

    if (
        deduplication.isDuplicate(
            this,
            frame.messageId
        )
    ) {
        if (ACK_REQUIRED_TYPES.includes(frame.type)) {
            this.sendAck(frame.messageId);
        }

        return;
    }

    if (
        !stateValidation.validateState(
            this,
            frame
        )
    ) {
        return;
    }

    const handler = this.handlers[frame.type];

    if (!handler) {
        console.log(
            `[IRIS] Unknown frame type: ` +
            `0x${frame.type.toString(16)}`
        );

        return;
    }

    const authorization = authorizeAction({
        connection: this,
        frameType: frame.type
    });

    if (!authorization.authorized) {
        console.warn(
            `[IRIS] S2S authorization rejected: ` +
            `server=${this.remote.serverId} ` +
            `frame=0x${frame.type.toString(16)} ` +
            `reason=${authorization.reason}`
        );

        return;
    }

    console.log(
        `[IRIS] DISPATCH FRAME ` +
        `action=${authorization.action} ` +
        `type=0x${frame.type.toString(16)}`
    );

    const handled = handler(frame);

    if (handled !== true) {
        return;
    }

    deduplication.markProcessed(
        this,
        frame.messageId
    );

    if (ACK_REQUIRED_TYPES.includes(frame.type)) {
        this.sendAck(frame.messageId);
    }
}


}

module.exports = {
    S2SConnection,
    STATES
};