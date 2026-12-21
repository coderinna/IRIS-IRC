
const assert = require('assert');

const Channel = require('../../channel');
const events = require('../../events');

const handleKick = require('../../commands/kick');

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
        console.log(`    ${error.stack || error.message}`);
        failed++;
    }
}

function createClient(nick) {
    return {
        id: `client-${nick.toLowerCase()}`,
        serverId: 'iris-01',
        nick,
        user: nick.toLowerCase(),
        host: 'localhost',
        mask: `${nick}!${nick.toLowerCase()}@localhost`,
        channels: new Set(),
        sent: [],

        send(message) {
            this.sent.push(message);
        }
    };
}

function createTestEnvironment(options = {}) {
    const channel = new Channel('#test', 'iris-01');

    const kicker = createClient('Operator');
    const target = createClient('Target');
    const observer = createClient('Observer');

    channel.addClient(kicker);
    channel.addClient(target);
    channel.addClient(observer);

    channel.addOperator(kicker);

    if (options.targetOperator) {
        channel.addOperator(target);
    }

    if (options.targetVoice) {
        channel.addVoice(target);
    }

    if (options.kickerNotOperator) {
        channel.removeOperator(kicker);
    }

    if (options.kickerNotMember) {
        channel.removeClient(kicker);
    }

    let deletedChannel = null;

    const getChannel = name =>
        name.toLowerCase() === '#test'
            ? channel
            : null;

    const getClientByNick = nick => {
        return [kicker, target, observer].find(
            client =>
                client.nick.toLowerCase() === nick.toLowerCase()
        ) || null;
    };

    const getRemoteClientByNick = () => null;

    const deleteChannel = name => {
        deletedChannel = name;
    };

    function execute(reason = 'Testing KICK') {
        handleKick(
            kicker,
            '#test',
            'Target',
            reason,
            getChannel,
            getClientByNick,
            getRemoteClientByNick,
            'irc.iris.local',
            deleteChannel
        );
    }

    return {
        channel,
        kicker,
        target,
        observer,
        getChannel,
        getClientByNick,
        getRemoteClientByNick,
        deleteChannel,
        execute,
        getDeletedChannel: () => deletedChannel
    };
}

console.log('========================================');
console.log(' IRIS KICK COMMAND TEST');
console.log('========================================');

// TEST 1: Successful KICK.

test(
    'Operator can KICK a channel member',
    () => {
        const env = createTestEnvironment();

        env.execute('Rule violation');

        assert.strictEqual(
            env.channel.hasClient(env.target),
            false,
            'Target should be removed from channel'
        );

        assert.strictEqual(
            env.channel.hasClient(env.kicker),
            true,
            'Kicker should remain in channel'
        );

        assert.strictEqual(
            env.channel.hasClient(env.observer),
            true,
            'Other members should remain in channel'
        );

        assert.ok(
            env.kicker.sent.some(
                message =>
                    message.includes(
                        'KICK #test Target :Rule violation'
                    )
            ),
            'Kicker should receive the KICK message'
        );

        assert.ok(
            env.observer.sent.some(
                message =>
                    message.includes(
                        'KICK #test Target :Rule violation'
                    )
            ),
            'Other channel members should receive the KICK message'
        );

        console.log('  Target removed from channel');
        console.log('  KICK broadcast delivered');
    }
);

// TEST 2: KICK message is broadcast before removal.

test(
    'KICK is broadcast before target membership is removed',
    () => {
        const env = createTestEnvironment();

        let targetWasMemberDuringBroadcast = false;

        env.kicker.send = message => {
            if (message.includes(' KICK #test Target ')) {
                targetWasMemberDuringBroadcast =
                    env.channel.hasClient(env.target);
            }

            env.kicker.sent.push(message);
        };

        env.execute();

        assert.strictEqual(
            targetWasMemberDuringBroadcast,
            true,
            'Target must still be a channel member during broadcast'
        );

        assert.strictEqual(
            env.channel.hasClient(env.target),
            false
        );
    }
);

// TEST 3: Target operator and voice privileges are removed.

test(
    'KICK removes target operator and voice privileges',
    () => {
        const env = createTestEnvironment({
            targetOperator: true,
            targetVoice: true
        });

        assert.strictEqual(
            env.channel.isOperator(env.target),
            true
        );

        assert.strictEqual(
            env.channel.hasVoice(env.target),
            true
        );

        env.execute();

        assert.strictEqual(
            env.channel.isOperator(env.target),
            false,
            'Target operator privilege should be removed'
        );

        assert.strictEqual(
            env.channel.hasVoice(env.target),
            false,
            'Target voice privilege should be removed'
        );

        console.log('  Operator privilege removed');
        console.log('  Voice privilege removed');
    }
);

// TEST 4: Missing parameters.

test(
    'Missing parameters return 461',
    () => {
        const env = createTestEnvironment();

        handleKick(
            env.kicker,
            null,
            null,
            null,
            env.getChannel,
            env.getClientByNick,
            env.getRemoteClientByNick,
            'irc.iris.local',
            env.deleteChannel
        );

        assert.strictEqual(env.kicker.sent.length, 1);

        assert.ok(
            env.kicker.sent[0].includes(
                ' 461 Operator KICK '
            ),
            'Expected 461 ERR_NEEDMOREPARAMS'
        );

        assert.strictEqual(
            env.channel.hasClient(env.target),
            true
        );
    }
);

// TEST 5: Unknown channel.

test(
    'Unknown channel returns 403',
    () => {
        const env = createTestEnvironment();

        handleKick(
            env.kicker,
            '#missing',
            'Target',
            'Testing',
            env.getChannel,
            env.getClientByNick,
            env.getRemoteClientByNick,
            'irc.iris.local',
            env.deleteChannel
        );

        assert.ok(
            env.kicker.sent[0].includes(
                ' 403 Operator #missing '
            ),
            'Expected 403 ERR_NOSUCHCHANNEL'
        );

        assert.strictEqual(
            env.channel.hasClient(env.target),
            true
        );
    }
);

// TEST 6: Kicker is not a channel member.

test(
    'Non-member cannot KICK a channel member',
    () => {
        const env = createTestEnvironment({
            kickerNotMember: true
        });

        env.execute();

        assert.ok(
            env.kicker.sent[0].includes(
                ' 442 Operator #test '
            ),
            'Expected 442 ERR_NOTONCHANNEL'
        );

        assert.strictEqual(
            env.channel.hasClient(env.target),
            true
        );
    }
);

// TEST 7: Kicker has no operator privileges.

test(
    'Non-operator cannot KICK a channel member',
    () => {
        const env = createTestEnvironment({
            kickerNotOperator: true
        });

        env.execute();

        assert.ok(
            env.kicker.sent[0].includes(
                ' 482 Operator #test '
            ),
            'Expected 482 ERR_CHANOPRIVSNEEDED'
        );

        assert.strictEqual(
            env.channel.hasClient(env.target),
            true
        );
    }
);

// TEST 8: Existing nickname is not a channel member.

test(
    'Existing nickname outside channel returns 441',
    () => {
        const env = createTestEnvironment();

        env.channel.removeClient(env.target);

        env.execute();

        assert.ok(
            env.kicker.sent[0].includes(
                ' 441 Operator Target #test '
            ),
            'Expected 441 ERR_USERNOTINCHANNEL'
        );
    }
);

// TEST 9: Unknown nickname.

test(
    'Unknown nickname returns 401',
    () => {
        const env = createTestEnvironment();

        handleKick(
            env.kicker,
            '#test',
            'UnknownNick',
            'Testing',
            env.getChannel,
            () => null,
            () => null,
            'irc.iris.local',
            env.deleteChannel
        );

        assert.ok(
            env.kicker.sent[0].includes(
                ' 401 Operator UnknownNick '
            ),
            'Expected 401 ERR_NOSUCHNICK'
        );

        assert.strictEqual(
            env.channel.hasClient(env.target),
            true
        );
    }
);

// TEST 10: KICK event payload.

test(
    'KICK emits channel:kicked with correct event data',
    () => {
        const env = createTestEnvironment();

        let receivedEvent = null;

        const listener = data => {
            receivedEvent = data;
        };

        events.on('channel:kicked', listener);

        try {
            env.execute('Test reason');
        } finally {
            events.removeListener('channel:kicked', listener);
        }

        assert.ok(receivedEvent, 'Expected channel:kicked event');

        assert.strictEqual(
            receivedEvent.client,
            env.target
        );

        assert.strictEqual(
            receivedEvent.kicker,
            env.kicker
        );

        assert.strictEqual(
            receivedEvent.channel,
            env.channel
        );

        assert.strictEqual(
            receivedEvent.reason,
            'Test reason'
        );

        console.log('  Event contains correct target, kicker, channel and reason');
    }
);

// TEST 11: Default reason.

test(
    'Missing reason defaults to kicker nickname',
    () => {
        const env = createTestEnvironment();

        let receivedEvent = null;

        const listener = data => {
            receivedEvent = data;
        };

        events.on('channel:kicked', listener);

        try {
            handleKick(
                env.kicker,
                '#test',
                'Target',
                null,
                env.getChannel,
                env.getClientByNick,
                env.getRemoteClientByNick,
                'irc.iris.local',
                env.deleteChannel
            );
        } finally {
            events.removeListener('channel:kicked', listener);
        }

        assert.ok(receivedEvent);

        assert.strictEqual(
            receivedEvent.reason,
            'Operator'
        );

        assert.ok(
            env.observer.sent[0].includes(
                'KICK #test Target :Operator'
            )
        );
    }
);

console.log('\n========================================');
console.log(' KICK TEST SUMMARY');
console.log('========================================');

console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`Total:  ${passed + failed}`);

console.log('========================================');

if (failed > 0) {
    process.exitCode = 1;
} else {
    console.log('ALL KICK TESTS PASSED');
}
