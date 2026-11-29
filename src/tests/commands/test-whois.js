const assert = require('assert');

const handleWhois =
    require('../../commands/whois');

let passed = 0;
let failed = 0;

function test(name, fn) {
    process.stdout.write(`\n[TEST] ${name}\n`);

    try {
        fn();

        console.log('  ✓ PASS');
        passed++;
    } catch (error) {
        console.log('  ✗ FAIL');
        console.log(`    ${error.message}`);
        failed++;
    }
}

function createClient(nick) {
    return {
        nick,
        sent: [],

        send(message) {
            this.sent.push(message);
            console.log(`    → ${message}`);
        }
    };
}

function getClientByNick(target) {
    if (target.toLowerCase() === 'alice') {
        return {
            nick: 'Alice',
            user: 'alice',
            host: 'localhost',
            serverName: 'irc.iris.local'
        };
    }

    return null;
}

console.log('========================================');
console.log(' IRIS WHOIS COMMAND TEST');
console.log('========================================');

test(
    'Local user WHOIS returns 311, 312 and 318',
    () => {
        console.log('  WHOIS Alice');

        const client =
            createClient('Tester');

        handleWhois(
            client,
            'Alice',
            getClientByNick,
            () => null,
            null,
            'irc.iris.local'
        );

        assert.strictEqual(
            client.sent.length,
            3,
            'WHOIS should return exactly 3 numerics'
        );

        assert.ok(
            client.sent[0].includes(' 311 Tester '),
            'Missing 311 RPL_WHOISUSER'
        );

        assert.ok(
            client.sent[0].includes(
                'Alice alice localhost'
            ),
            '311 contains incorrect user information'
        );

        assert.ok(
            client.sent[1].includes(' 312 Tester '),
            'Missing 312 RPL_WHOISSERVER'
        );

        assert.ok(
            client.sent[1].includes(
                'Alice irc.iris.local'
            ),
            '312 contains incorrect server information'
        );

        assert.ok(
            client.sent[2].includes(
                ' 318 Tester Alice '
            ),
            'Missing 318 RPL_ENDOFWHOIS'
        );
    }
);

test(
    'Unknown nickname returns 401',
    () => {
        console.log('  WHOIS UnknownNick');

        const client =
            createClient('Tester');

        handleWhois(
            client,
            'UnknownNick',
            getClientByNick,
            () => null,
            null,
            'irc.iris.local'
        );

        assert.strictEqual(
            client.sent.length,
            1,
            'Unknown WHOIS should return exactly one numeric'
        );

        assert.ok(
            client.sent[0].includes(
                ' 401 Tester UnknownNick '
            ),
            'Missing 401 ERR_NOSUCHNICK'
        );
    }
);

test(
    'WHOIS nickname lookup is case insensitive',
    () => {
        console.log('  WHOIS aLiCe');

        const client =
            createClient('Tester');

        handleWhois(
            client,
            'aLiCe',
            getClientByNick,
            () => null,
            null,
            'irc.iris.local'
        );

        assert.strictEqual(
            client.sent.length,
            3
        );

        assert.ok(
            client.sent[0].includes(' 311 Tester ')
        );

        assert.ok(
            client.sent[0].includes('Alice alice')
        );

        assert.ok(
            client.sent[2].includes(
                ' 318 Tester aLiCe '
            )
        );
    }
);

test(
    'Remote user WHOIS returns 311, 312 and 318',
    () => {
        console.log('  WHOIS RemoteAlice');

        const client =
            createClient('Tester');

        const networkManager = {
            getClients() {
                return [
                    {
                        nick: 'RemoteAlice',
                        user: 'remotealice',
                        host: 'remote.example',
                        serverName: 'remote.iris.local'
                    }
                ];
            }
        };

        const getRemoteClientByNick = target => {
            return networkManager
                .getClients()
                .find(
                    remoteClient =>
                        remoteClient.nick &&
                        remoteClient.nick.toLowerCase() ===
                        target.toLowerCase()
                );
        };

        handleWhois(
            client,
            'RemoteAlice',
            getClientByNick,
            getRemoteClientByNick,
            networkManager,
            'irc.iris.local'
        );

        assert.strictEqual(
            client.sent.length,
            3,
            'Remote WHOIS should return exactly 3 numerics'
        );

        assert.ok(
            client.sent[0].includes(
                ' 311 Tester RemoteAlice remotealice remote.example'
            ),
            'Remote 311 contains incorrect user information'
        );

        assert.ok(
            client.sent[1].includes(
                ' 312 Tester RemoteAlice remote.iris.local'
            ),
            'Remote 312 contains incorrect server information'
        );

        assert.ok(
            client.sent[2].includes(
                ' 318 Tester RemoteAlice '
            ),
            'Missing remote 318 RPL_ENDOFWHOIS'
        );
    }
);

console.log('\n========================================');
console.log(' WHOIS TEST SUMMARY');
console.log('========================================');

console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`Total:  ${passed + failed}`);

console.log('========================================');

if (failed > 0) {
    process.exitCode = 1;
} else {
    console.log('ALL WHOIS TESTS PASSED');
}