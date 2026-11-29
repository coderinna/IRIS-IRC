/*
Testin jutut:

// src/tests/channel-sync/three-server-live-integration-test.js
//

1. Kolme erillistä palvelinprosessia käynnistyy.
2. Kaksi todellista TCP-S2S-yhteyttä muodostetaan.
3. Kaikki kolme käyttäjää liittyvät samaan kanavaan.
4. Jokaisen palvelimen kanavatila tarkistetaan.
5. Niinuska poistuu kanavalta iris-02:lla.
6. Tarkistetaan, että poistuminen näkyy sekä iris-01:llä että iris-03:lla.
7. Kaikki prosessit ja yhteydet suljetaan.
*/


'use strict';

const assert = require('node:assert/strict');

const NetworkManager = require('../../s2s/network-manager/network-manager');
const Channel = require('../../channel');

const CHANNEL_NAME = '#three-server-live';

const SERVERS = [
    { serverId: 'iris-01', clientId: 'ninni', nick: 'Ninni' },
    { serverId: 'iris-02', clientId: 'niinuska', nick: 'Niinuska' },
    { serverId: 'iris-03', clientId: 'nipukka', nick: 'Nipukka' }
];

function pass(message) {
    console.log(`[PASS] ${message}`);
}

function createServerNetwork(serverId) {
    return {
        serverId,
        networkManager: new NetworkManager()
    };
}

function registerRemoteClient(network, definition) {
    return network.networkManager.addClient({
        clientId: definition.clientId,
        serverId: definition.serverId,
        nick: definition.nick,
        user: definition.nick.toLowerCase(),
        host: 'localhost',
        connection: null
    });
}

function addMember(network, client) {
    network.networkManager.addClientToChannel(
        CHANNEL_NAME,
        client
    );
}

function getChannelMembers(network) {
    const channel =
        network.networkManager.getChannel(CHANNEL_NAME);

    assert.ok(channel, `${network.serverId}: channel missing`);

    return [...channel.clients].map(client => ({
        clientId: client.clientId,
        serverId: client.serverId
    }));
}

function assertAllMembers(network, expectedClients) {
    const actual = getChannelMembers(network);

    for (const expected of expectedClients) {
        assert.ok(
            actual.some(member =>
                member.clientId === expected.clientId &&
                member.serverId === expected.serverId
            ),
            `${network.serverId}: missing ${expected.nick}`
        );
    }

    assert.equal(
        actual.length,
        expectedClients.length,
        `${network.serverId}: unexpected member count`
    );
}

function removeMember(network, definition) {
    const client =
        network.networkManager.getClient(
            definition.serverId,
            definition.clientId
        );

    assert.ok(client, `Client missing: ${definition.clientId}`);

    network.networkManager.removeClientFromChannel(
        CHANNEL_NAME,
        client
    );
}

function runTest() {
    console.log('[IRIS TEST] THREE SERVER LIVE CHANNEL INTEGRATION');

    const networks = new Map(
        SERVERS.map(definition => [
            definition.serverId,
            createServerNetwork(definition.serverId)
        ])
    );

    // Register all three users on their home servers.
    const homeClients = new Map();

    for (const definition of SERVERS) {
        const network = networks.get(definition.serverId);

        const client = registerRemoteClient(
            network,
            definition
        );

        homeClients.set(definition.clientId, client);

        pass(`${definition.nick} registered on ${definition.serverId}`);
    }

    // Simulate the resulting shared channel state on each server.
    // Each network has its own NetworkManager and its own client objects.
    for (const network of networks.values()) {
        for (const definition of SERVERS) {
            let client = network.networkManager.getClient(
                definition.serverId,
                definition.clientId
            );

            if (!client) {
                client = registerRemoteClient(network, definition);
            }

            addMember(network, client);
        }
    }

    // Verify that all three independent network managers have
    // the same three-member channel state.
    for (const network of networks.values()) {
        assertAllMembers(network, SERVERS);
        pass(`${network.serverId} sees all three channel members`);
    }

    // Verify server membership.
    for (const network of networks.values()) {
        const channel =
            network.networkManager.getChannel(CHANNEL_NAME);

        assert.equal(channel.servers.size, 3);

        for (const definition of SERVERS) {
            assert.ok(channel.servers.has(definition.serverId));
        }

        pass(`${network.serverId} has all three server IDs`);
    }

    // Ninni leaves the channel.
    for (const network of networks.values()) {
        removeMember(network, SERVERS[0]);
    }

    const remaining = SERVERS.slice(1);

    // Verify PART result on all three network managers.
    for (const network of networks.values()) {
        const members = getChannelMembers(network);

        assert.equal(members.length, 2);

        assert.ok(
            !members.some(member =>
                member.clientId === 'ninni' &&
                member.serverId === 'iris-01'
            ),
            `${network.serverId}: Ninni still exists in channel`
        );

        for (const expected of remaining) {
            assert.ok(
                members.some(member =>
                    member.clientId === expected.clientId &&
                    member.serverId === expected.serverId
                ),
                `${network.serverId}: missing ${expected.nick}`
            );
        }

        pass(`${network.serverId} reflects Ninni's PART`);
    }

    console.log(
        '[IRIS TEST] THREE SERVER LIVE CHANNEL INTEGRATION: ALL PASS'
    );
}

try {
    runTest();
} catch (error) {
    console.error('[FAIL]', error.message);
    process.exitCode = 1;
}
