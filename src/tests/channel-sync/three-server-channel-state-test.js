
const assert = require('assert');
const crypto = require('crypto');

const NetworkManager =
    require('../../s2s/network-manager/network-manager');

const handleChannelState =
    require('../../s2s/connection/handlers/channel-state');

const {
    encodeChannelState
} = require('../../s2s/messages/channel-state');

const {
    HEADER_SIZE
} = require('../../s2s/protocol/frame/frame');

const CHANNEL_NAME = '#three-server-test';

function createClient(serverId, clientId, nick) {
    return {
        serverId,
        clientId,
        id: clientId,
        nick,
        user: nick.toLowerCase(),
        host: 'localhost',
        channels: new Set()
    };
}

function sendChannelState(networkManager, remoteServerId, data) {
    const encoded = encodeChannelState(
        data,
        crypto.randomBytes(16)
    );

    return handleChannelState(
        {
            manager: {
                networkManager
            },
            remote: {
                serverId: remoteServerId
            }
        },
        {
            payload: encoded.subarray(HEADER_SIZE)
        }
    );
}

function assertChannel(networkManager, expectedMembers) {
    const channel = networkManager.getChannel(CHANNEL_NAME);

    assert(channel, 'Kanavan pitää olla olemassa');

    assert.strictEqual(
        channel.clients.size,
        expectedMembers.length,
        'Kanavan jäsenmäärä ei täsmää'
    );

    for (const expected of expectedMembers) {
        const found = [...channel.clients].some(client =>
            client.clientId === expected.clientId &&
            client.serverId === expected.serverId
        );

        assert(
            found,
            `Käyttäjä ${expected.nick} puuttuu palvelimelta ${expected.serverId}`
        );
    }

    assert.deepStrictEqual(
        [...channel.servers].sort(),
        ['iris-01', 'iris-02', 'iris-03']
    );

    return channel;
}

function runTest() {
    console.log('[IRIS TEST] THREE SERVER CHANNEL STATE');

    const networkManager = new NetworkManager();

    // Kolme käyttäjää, jokainen eri palvelimella.
    const clients = [
        createClient('iris-01', 'client-ninni', 'Ninni'),
        createClient('iris-02', 'client-niinuska', 'Niinuska'),
        createClient('iris-03', 'client-nipukka', 'Nipukka')
    ];

    // Rekisteröi käyttäjät ja käytä rekisterin palauttamia olioita.
    const registeredClients = clients.map(client => {
        const registered = networkManager.addClient(client);

        assert(registered, `Rekisteröinti epäonnistui: ${client.nick}`);

        console.log(
            `[PASS] ${registered.nick} registered on ${registered.serverId}`
        );

        return registered;
    });

    // Varmista, että kaikki kolme löytyvät rekisteristä.
    for (const client of registeredClients) {
        assert.strictEqual(
            networkManager.getClient(
                client.serverId,
                client.clientId
            ),
            client
        );
    }

    console.log('[PASS] All three remote clients registered');

    const members = registeredClients.map(client => ({
        clientId: client.clientId,
        nick: client.nick,
        serverId: client.serverId
    }));

    const channelState = {
        channel: CHANNEL_NAME,
        topic: 'Three server synchronization test',
        ownerServerId: 'iris-01',
        servers: [
            'iris-01',
            'iris-02',
            'iris-03'
        ],
        members,
        state: {
            state: 'active',
            modes: [],
            key: null,
            limit: null,
            operators: [],
            voiced: []
        }
    };

    // Ensimmäinen CHANNEL_STATE.
    const result = sendChannelState(
        networkManager,
        'iris-01',
        channelState
    );

    assert.strictEqual(result, true);

    console.log('[PASS] CHANNEL_STATE received');

    const channel = assertChannel(
        networkManager,
        members
    );

    console.log('[PASS] All three users present');
    console.log('[PASS] All three servers present');

    assert.strictEqual(
        channel.ownerServerId,
        'iris-01'
    );

    console.log('[PASS] Channel ownership preserved');

    assert.strictEqual(
        channel.topic,
        channelState.topic
    );

    console.log('[PASS] Channel topic preserved');

    // Lähetä sama tila uudelleen.
    const secondResult = sendChannelState(
        networkManager,
        'iris-01',
        channelState
    );

    assert.strictEqual(secondResult, true);

    assertChannel(
        networkManager,
        members
    );

    console.log('[PASS] Repeated CHANNEL_STATE does not duplicate members');

    console.log(
        '[IRIS TEST] THREE SERVER CHANNEL STATE: ALL PASS'
    );
}

try {
    runTest();
} catch (error) {
    console.error('[FAIL]', error.message);
    console.error(error.stack);
    process.exitCode = 1;
}
