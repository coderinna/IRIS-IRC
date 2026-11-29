// node src/tests/channel-sync/channel-state-resync-test.js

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

function createClient(
    serverId,
    clientId,
    nick
) {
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

function sendChannelState(
    networkManager,
    remoteServerId,
    data
) {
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

function assertChannel(
    networkManager,
    name,
    expectedOwner,
    expectedServers,
    expectedMembers
) {
    const channel =
        networkManager.getChannel(name);

    assert(channel, `${name} pitää olla olemassa`);

    assert.strictEqual(
        channel.ownerServerId,
        expectedOwner,
        `${name}: omistaja ei täsmää`
    );

    assert.deepStrictEqual(
        [...channel.servers].sort(),
        [...expectedServers].sort(),
        `${name}: palvelimet eivät täsmää`
    );

    assert.strictEqual(
        channel.clients.size,
        expectedMembers,
        `${name}: jäsenmäärä ei täsmää`
    );

    return channel;
}


/*
 * ------------------------------------------------------------
 * VERKKO
 * ------------------------------------------------------------
 */

const networkManager =
    new NetworkManager();

const iris01 = 'iris-01';
const iris02 = 'iris-02';

const ninni = createClient(
    iris01,
    'client-ninni',
    'Ninni'
);

const niinuska = createClient(
    iris02,
    'client-niinuska',
    'Niinuska'
);

const nipukka = createClient(
    iris01,
    'client-nipukka',
    'Nipukka'
);

const miina = createClient(
    iris02,
    'client-miina',
    'Miina'
);

networkManager.addClient(ninni);
networkManager.addClient(niinuska);
networkManager.addClient(nipukka);
networkManager.addClient(miina);


/*
 * ------------------------------------------------------------
 * ALKUPERÄINEN KANAVATILA
 * ------------------------------------------------------------
 */

networkManager.addChannel({
    name: '#ninni-test-channel',
    topic: 'Ninnin testikanava'
});

networkManager.addChannel({
    name: '#miina-test-channel',
    topic: 'Miinan testikanava'
});

networkManager.addClientToChannel(
    '#ninni-test-channel',
    ninni
);

networkManager.addClientToChannel(
    '#ninni-test-channel',
    niinuska
);

networkManager.addClientToChannel(
    '#miina-test-channel',
    nipukka
);

networkManager.addClientToChannel(
    '#miina-test-channel',
    miina
);

assertChannel(
    networkManager,
    '#ninni-test-channel',
    iris01,
    [iris01, iris02],
    2
);

assertChannel(
    networkManager,
    '#miina-test-channel',
    iris01,
    [iris01, iris02],
    2
);

console.log(
    '[PASS] Kahden kanavan alkuperäinen tila muodostettu'
);


/*
 * ------------------------------------------------------------
 * CHANNEL_STATE-SYNKRONOINTI
 * ------------------------------------------------------------
 */

const ninniChannelState = {
    channel: '#ninni-test-channel',
    topic: 'Ninnin testikanava',
    ownerServerId: iris01,
    servers: [
        iris01,
        iris02
    ],
    members: [
        {
            serverId: iris01,
            clientId: ninni.clientId,
            nick: ninni.nick
        },
        {
            serverId: iris02,
            clientId: niinuska.clientId,
            nick: niinuska.nick
        }
    ],
    state: {
        state: 'active',
        modes: [],
        operators: []
    }
};

const miinaChannelState = {
    channel: '#miina-test-channel',
    topic: 'Miinan testikanava',
    ownerServerId: iris01,
    servers: [
        iris01,
        iris02
    ],
    members: [
        {
            serverId: iris01,
            clientId: nipukka.clientId,
            nick: nipukka.nick
        },
        {
            serverId: iris02,
            clientId: miina.clientId,
            nick: miina.nick
        }
    ],
    state: {
        state: 'active',
        modes: [],
        operators: []
    }
};

assert.strictEqual(
    sendChannelState(
        networkManager,
        iris02,
        ninniChannelState
    ),
    true
);

assert.strictEqual(
    sendChannelState(
        networkManager,
        iris02,
        miinaChannelState
    ),
    true
);

assertChannel(
    networkManager,
    '#ninni-test-channel',
    iris01,
    [iris01, iris02],
    2
);

assertChannel(
    networkManager,
    '#miina-test-channel',
    iris01,
    [iris01, iris02],
    2
);

console.log(
    '[PASS] CHANNEL_STATE-synkronointi onnistui molemmille kanaville'
);


/*
 * ------------------------------------------------------------
 * RESYNKRONOINTI
 *
 * #ninni-test-channel:
 *   Ninni jää
 *   Niinuska poistuu
 *   Nipukka liittyy
 *
 * #miina-test-channel:
 *   Miina jää
 *   Nipukka poistuu
 *   Ninni liittyy
 * ------------------------------------------------------------
 */

const ninniResync = {
    channel: '#ninni-test-channel',
    topic: 'Ninnin testikanava',
    ownerServerId: iris02,
    servers: [
        iris01
    ],
    members: [
        {
            serverId: iris01,
            clientId: ninni.clientId,
            nick: ninni.nick
        },
        {
            serverId: iris01,
            clientId: nipukka.clientId,
            nick: nipukka.nick
        }
    ],
    state: {
        state: 'active',
        modes: [],
        operators: []
    }
};

const miinaResync = {
    channel: '#miina-test-channel',
    topic: 'Miinan testikanava',
    ownerServerId: iris02,
    servers: [
        iris01,
        iris02
    ],
    members: [
        {
            serverId: iris02,
            clientId: miina.clientId,
            nick: miina.nick
        },
        {
            serverId: iris01,
            clientId: ninni.clientId,
            nick: ninni.nick
        }
    ],
    state: {
        state: 'active',
        modes: [],
        operators: []
    }
};

assert.strictEqual(
    sendChannelState(
        networkManager,
        iris02,
        ninniResync
    ),
    true
);

assert.strictEqual(
    sendChannelState(
        networkManager,
        iris02,
        miinaResync
    ),
    true
);


/*
 * ------------------------------------------------------------
 * RESYNKRONOINNIN TARKISTUS
 * ------------------------------------------------------------
 */

const ninniChannel =
    assertChannel(
        networkManager,
        '#ninni-test-channel',
        iris02,
        [iris01],
        2
    );

const miinaChannel =
    assertChannel(
        networkManager,
        '#miina-test-channel',
        iris02,
        [iris01, iris02],
        2
    );


/*
 * Ninni-kanava
 */

assert(
    [...ninniChannel.clients].some(
        client =>
            client.clientId === 'client-ninni'
    ),
    '#ninni-test-channel: Ninni puuttuu'
);

assert(
    [...ninniChannel.clients].some(
        client =>
            client.clientId === 'client-nipukka'
    ),
    '#ninni-test-channel: Nipukka puuttuu'
);

assert(
    ![...ninniChannel.clients].some(
        client =>
            client.clientId === 'client-niinuska'
    ),
    '#ninni-test-channel: Niinuskan pitäisi olla poistunut'
);


/*
 * Miina-kanava
 */

assert(
    [...miinaChannel.clients].some(
        client =>
            client.clientId === 'client-miina'
    ),
    '#miina-test-channel: Miina puuttuu'
);

assert(
    [...miinaChannel.clients].some(
        client =>
            client.clientId === 'client-ninni'
    ),
    '#miina-test-channel: Ninni puuttuu'
);

assert(
    ![...miinaChannel.clients].some(
        client =>
            client.clientId === 'client-nipukka'
    ),
    '#miina-test-channel: Nipukan pitäisi olla poistunut'
);


console.log(
    '[PASS] #ninni-test-channel resynkronointi onnistui'
);

console.log(
    '[PASS] #miina-test-channel resynkronointi onnistui'
);

console.log(
    '[PASS] Kanavien jäsenmuutokset synkronoituvat oikein'
);

console.log(
    '[PASS] Kanavien ownership-muutokset synkronoituvat oikein'
);

console.log(
    '[PASS] Eri kanavien tilat pysyvät erillään'
);

console.log(
    '[IRIS TEST] CHANNEL_STATE RESYNC: KAIKKI TESTIT MENIVÄT LÄPI'
);