const authorizeAction = require(
    '../../s2s/security/authorization/authorize-action.js'
);

const FRAME_ACTIONS = require(
    '../../s2s/security/authorization/helpers/frame-actions.js'
);

const CONTROL_FRAMES = require(
    '../../s2s/security/authorization/helpers/control-frames.js'
);

const { STATES } = require(
    '../../s2s/connection/states.js'
);

let passed = 0;
let failed = 0;

function test(name, callback) {
    try {
        callback();
        console.log(`[PASS] ${name}`);
        passed++;
    } catch (error) {
        console.log(`[FAIL] ${name}`);
        console.log(`       ${error.message}`);
        failed++;
    }
}

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

const EXPECTED_FRAMES = {
    0x01: 'HELLO',
    0x02: 'AUTH',
    0x03: 'SERVER',
    0x04: 'READY',
    0x10: 'CLIENT',
    0x11: 'NICK',
    0x12: 'JOIN',
    0x13: 'PART',
    0x14: 'QUIT',
    0x15: 'MESSAGE',
    0x16: 'NOTICE',
    0x17: 'CHANNEL_STATE',
    0x18: 'MODE',
    0x19: 'TOPIC',
    0x1A: 'KICK',
    0x1B: 'CHANNEL_REMOVE',
    0x20: 'PING',
    0x21: 'PONG',
    0x22: 'ACK'
};

const EXPECTED_ACTIONS = {
    0x03: 'introduce',

    0x10: 'sync',
    0x17: 'sync',
    0x1B: 'sync',

    0x11: 'route',
    0x12: 'route',
    0x13: 'route',
    0x14: 'route',
    0x15: 'route',
    0x16: 'route',
    0x18: 'route',
    0x19: 'route',
    0x1A: 'route'
};

const EXPECTED_CONTROLS = [
    0x01,
    0x02,
    0x03,
    0x04,
    0x20,
    0x21,
    0x22
];

function createConnection({
    state = STATES.CONNECTED,
    permissions = {
        connect: true,
        introduce: true,
        route: true,
        sync: true
    },
    serverPolicy = {
        allowServerIntroduction: true,
        allowRouting: true,
        allowSynchronization: true
    },
    trusted = true
} = {}) {
    return {
        state,

        remote: {
            serverId: 'remote-1'
        },

        trustRegistry: {
            getServer(serverId) {
                if (!trusted || serverId !== 'remote-1') {
                    return null;
                }

                return {
                    serverId,
                    permissions
                };
            }
        },

        serverPolicy
    };
}

function authorize(frameType, options = {}) {
    return authorizeAction({
        connection: createConnection(options),
        frameType
    });
}

// --------------------------------------------------
// FRAME INVENTORY
// --------------------------------------------------

console.log('\n=== COMPLETE FRAME INVENTORY ===');

test('Exactly 19 known frame types are defined', () => {
    assert(
        Object.keys(EXPECTED_FRAMES).length === 19,
        'Expected frame inventory must contain 19 entries'
    );
});

test('All expected state-changing frames have an action mapping', () => {
    for (const [frame, action] of Object.entries(EXPECTED_ACTIONS)) {
        const frameType = Number(frame);

        assert(
            FRAME_ACTIONS[frameType] === action,
            `${EXPECTED_FRAMES[frameType]} missing or incorrect action mapping`
        );
    }
});

test('No unexpected frame action mappings exist', () => {
    const expected = Object.keys(EXPECTED_ACTIONS)
        .map(Number)
        .sort((a, b) => a - b);

    const actual = Object.keys(FRAME_ACTIONS)
        .map(Number)
        .sort((a, b) => a - b);

    assert(
        JSON.stringify(actual) === JSON.stringify(expected),
        `Unexpected action map. Actual: ${actual.map(x => `0x${x.toString(16)}`)}`
    );
});

test('All expected control frames are classified as controls', () => {
    for (const frameType of EXPECTED_CONTROLS) {
        assert(
            CONTROL_FRAMES.has(frameType),
            `${EXPECTED_FRAMES[frameType]} missing from CONTROL_FRAMES`
        );
    }
});

test('No unexpected control frames exist', () => {
    const expected = [...EXPECTED_CONTROLS].sort((a, b) => a - b);
    const actual = [...CONTROL_FRAMES].sort((a, b) => a - b);

    assert(
        JSON.stringify(actual) === JSON.stringify(expected),
        'Unexpected control frame classification'
    );
});

test('All 19 frames are classified exactly once, except SERVER', () => {
    for (const frame of Object.keys(EXPECTED_FRAMES)) {
        const frameType = Number(frame);

        const hasAction = Object.hasOwn(FRAME_ACTIONS, frameType);
        const isControl = CONTROL_FRAMES.has(frameType);

        if (frameType === 0x03) {
            assert(
                hasAction && isControl,
                'SERVER must be both CONTROL and INTRODUCE'
            );
        } else {
            assert(
                Number(hasAction) + Number(isControl) === 1,
                `${EXPECTED_FRAMES[frameType]} must have exactly one classification`
            );
        }
    }
});

// --------------------------------------------------
// CONTROL FRAME AUTHORIZATION
// --------------------------------------------------

console.log('\n=== CONTROL FRAME AUTHORIZATION ===');

for (const frameType of EXPECTED_CONTROLS.filter(x => x !== 0x03)) {
    test(
        `${EXPECTED_FRAMES[frameType]} 0x${frameType.toString(16)} is recognized as CONTROL`,
        () => {
            const result = authorize(frameType, {
                state: STATES.CONNECTED
            });

            assert(result.authorized === true, 'Control frame must be accepted');
            assert(result.skipped === true, 'Control frame must use control path');
            assert(result.reason === 'CONTROL_FRAME', 'Incorrect control reason');
        }
    );
}

test('SERVER during handshake uses CONTROL path', () => {
    const result = authorize(0x03, {
        state: STATES.READY
    });

    assert(result.authorized === true, 'Handshake SERVER must be accepted');
    assert(result.skipped === true, 'Handshake SERVER must bypass action authorization');
});

test('SERVER after connection establishment requires INTRODUCE permission', () => {
    const result = authorize(0x03);

    assert(result.authorized === true, 'Authorized introduction should pass');
    assert(result.action === 'introduce', 'SERVER must map to introduce');
});

test('SERVER introduction is denied without INTRODUCE permission', () => {
    const result = authorize(0x03, {
        permissions: {
            connect: true,
            introduce: false,
            route: true,
            sync: true
        }
    });

    assert(result.authorized === false, 'Introduction must be denied');
    assert(result.reason === 'ACTION_PERMISSION_DENIED', 'Incorrect denial reason');
});

test('SERVER introduction is denied by local policy', () => {
    const result = authorize(0x03, {
        serverPolicy: {
            allowServerIntroduction: false,
            allowRouting: true,
            allowSynchronization: true
        }
    });

    assert(result.authorized === false, 'Local policy must deny introduction');
    assert(result.reason === 'LOCAL_POLICY_DENIED', 'Incorrect denial reason');
});

// --------------------------------------------------
// ROUTE FRAME AUTHORIZATION
// --------------------------------------------------

console.log('\n=== ROUTE FRAME AUTHORIZATION ===');

const ROUTE_FRAMES = Object.entries(EXPECTED_ACTIONS)
    .filter(([, action]) => action === 'route')
    .map(([frame]) => Number(frame));

for (const frameType of ROUTE_FRAMES) {
    const name = EXPECTED_FRAMES[frameType];

    test(`${name} 0x${frameType.toString(16)} allowed with ROUTE permission`, () => {
        const result = authorize(frameType);

        assert(result.authorized === true, 'Expected authorization');
        assert(result.action === 'route', 'Expected route action');
        assert(result.serverId === 'remote-1', 'Incorrect authorized server');
    });

    test(`${name} 0x${frameType.toString(16)} denied without ROUTE permission`, () => {
        const result = authorize(frameType, {
            permissions: {
                connect: true,
                introduce: true,
                route: false,
                sync: true
            }
        });

        assert(result.authorized === false, 'Expected denial');
        assert(result.reason === 'ACTION_PERMISSION_DENIED', 'Incorrect denial reason');
    });
}

test('ROUTE frames are denied when local routing policy is disabled', () => {
    for (const frameType of ROUTE_FRAMES) {
        const result = authorize(frameType, {
            serverPolicy: {
                allowServerIntroduction: true,
                allowRouting: false,
                allowSynchronization: true
            }
        });

        assert(
            result.authorized === false &&
            result.reason === 'LOCAL_POLICY_DENIED',
            `${EXPECTED_FRAMES[frameType]} was not denied by routing policy`
        );
    }
});

// --------------------------------------------------
// SYNC FRAME AUTHORIZATION
// --------------------------------------------------

console.log('\n=== SYNC FRAME AUTHORIZATION ===');

const SYNC_FRAMES = Object.entries(EXPECTED_ACTIONS)
    .filter(([, action]) => action === 'sync')
    .map(([frame]) => Number(frame));

for (const frameType of SYNC_FRAMES) {
    const name = EXPECTED_FRAMES[frameType];

    test(`${name} 0x${frameType.toString(16)} allowed with SYNC permission`, () => {
        const result = authorize(frameType);

        assert(result.authorized === true, 'Expected authorization');
        assert(result.action === 'sync', 'Expected sync action');
    });

    test(`${name} 0x${frameType.toString(16)} denied without SYNC permission`, () => {
        const result = authorize(frameType, {
            permissions: {
                connect: true,
                introduce: true,
                route: true,
                sync: false
            }
        });

        assert(result.authorized === false, 'Expected denial');
        assert(result.reason === 'ACTION_PERMISSION_DENIED', 'Incorrect denial reason');
    });
}

test('SYNC frames are denied when local synchronization policy is disabled', () => {
    for (const frameType of SYNC_FRAMES) {
        const result = authorize(frameType, {
            serverPolicy: {
                allowServerIntroduction: true,
                allowRouting: true,
                allowSynchronization: false
            }
        });

        assert(
            result.authorized === false &&
            result.reason === 'LOCAL_POLICY_DENIED',
            `${EXPECTED_FRAMES[frameType]} was not denied by synchronization policy`
        );
    }
});

// --------------------------------------------------
// FAIL-CLOSED CONDITIONS
// --------------------------------------------------

console.log('\n=== FAIL-CLOSED CONDITIONS ===');

test('Missing connection is denied', () => {
    const result = authorizeAction({
        connection: null,
        frameType: 0x11
    });

    assert(result.authorized === false, 'Missing connection must be denied');
    assert(result.reason === 'CONNECTION_MISSING', 'Incorrect denial reason');
});

test('Unknown frame type is denied', () => {
    const result = authorize(0x7F);

    assert(result.authorized === false, 'Unknown frame must be denied');
    assert(result.reason === 'FRAME_NOT_AUTHORIZED', 'Incorrect denial reason');
});

test('Unknown remote server is denied', () => {
    const result = authorize(0x11, {
        trusted: false
    });

    assert(result.authorized === false, 'Unknown server must be denied');
    assert(result.reason === 'SERVER_NOT_TRUSTED', 'Incorrect denial reason');
});

test('Missing remote server identity is denied', () => {
    const connection = createConnection();
    delete connection.remote.serverId;

    const result = authorizeAction({
        connection,
        frameType: 0x11
    });

    assert(result.authorized === false, 'Missing identity must be denied');
    assert(result.reason === 'REMOTE_SERVER_ID_MISSING', 'Incorrect denial reason');
});

test('Non-connected state cannot authorize state-changing frames', () => {
    const stateChangingFrames = Object.keys(EXPECTED_ACTIONS)
        .map(Number)
        .filter(frameType => frameType !== 0x03);

    for (const frameType of stateChangingFrames) {
        const result = authorize(frameType, {
            state: STATES.READY
        });

        assert(
            result.authorized === false,
            `${EXPECTED_FRAMES[frameType]} accepted outside CONNECTED state`
        );

        assert(
            result.reason === 'SERVER_NOT_CONNECTED',
            `${EXPECTED_FRAMES[frameType]} returned incorrect denial reason`
        );
    }
});

test('SERVER handshake control is not treated as an established introduction', () => {
    const result = authorize(0x03, {
        state: STATES.READY,
        permissions: {
            connect: true,
            introduce: false,
            route: true,
            sync: true
        }
    });

    assert(result.authorized === true, 'Handshake SERVER should use control path');
    assert(result.skipped === true, 'Handshake SERVER should skip action authorization');
    assert(result.reason === 'CONTROL_FRAME', 'Incorrect handshake control reason');
});

// --------------------------------------------------
// RESULT
// --------------------------------------------------

console.log('\n======================================');
console.log(
    `[RESULT] COMPLETE FRAME AUTHORIZATION: ${passed}/${passed + failed}`
);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log('======================================');

process.exitCode = failed > 0 ? 1 : 0;
