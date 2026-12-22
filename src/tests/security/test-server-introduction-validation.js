
const assert = require('assert');

const validateServerIntroduction = require(
    '../../s2s/security/validation/validate-server-introduction'
);

const {
    createNetworkPolicy
} = require('../../s2s/security/policies/network-policy');

const {
    createServerPolicy
} = require('../../s2s/security/policies/server-policy');

let passed = 0;

function test(name, callback) {
    callback();
    console.log(`[PASS] ${name}`);
    passed++;
}

const trustRegistry = {
    getServer: () => ({
        permissions: {
            introduce: true
        }
    }),

    hasPermission: () => true
};

const server = {
    serverId: 'remote-1',
    serverRole: 'leaf'
};

function validate(options = {}) {
    return validateServerIntroduction({
        server,
        trustRegistry,
        networkPolicy: createNetworkPolicy(),
        serverPolicy: createServerPolicy(),
        ...options
    });
}

test('Valid trusted introduction is accepted', () => {
    assert.strictEqual(validate().valid, true);
});

test('Missing server ID is rejected', () => {
    assert.strictEqual(
        validate({ server: { serverRole: 'leaf' } }).reason,
        'SERVER_ID_MISSING'
    );
});

test('Missing server role is rejected', () => {
    assert.strictEqual(
        validate({ server: { serverId: 'remote-1' } }).reason,
        'SERVER_ROLE_MISSING'
    );
});

test('Missing TrustRegistry is rejected', () => {
    assert.strictEqual(
        validate({ trustRegistry: null }).reason,
        'TRUST_REGISTRY_MISSING'
    );
});

test('Missing network policy is rejected', () => {
    assert.strictEqual(
        validate({ networkPolicy: null }).reason,
        'NETWORK_POLICY_INVALID'
    );
});

test('Missing local policy is rejected', () => {
    assert.strictEqual(
        validate({ serverPolicy: null }).reason,
        'LOCAL_POLICY_DENIED'
    );
});

test('Untrusted server is rejected', () => {
    const registry = {
        getServer: () => null,
        hasPermission: () => false
    };

    assert.strictEqual(
        validate({ trustRegistry: registry }).reason,
        'SERVER_NOT_TRUSTED'
    );
});

test('Missing introduce permission is rejected', () => {
    const registry = {
        getServer: () => ({}),
        hasPermission: () => false
    };

    assert.strictEqual(
        validate({ trustRegistry: registry }).reason,
        'INTRODUCTION_PERMISSION_DENIED'
    );
});

test('Network role restriction is enforced', () => {
    assert.strictEqual(
        validate({
            networkPolicy: createNetworkPolicy({
                allowedServerRoles: ['hub']
            })
        }).reason,
        'NETWORK_ROLE_NOT_ALLOWED'
    );
});

test('Local role restriction is enforced', () => {
    assert.strictEqual(
        validate({
            serverPolicy: createServerPolicy({
                allowedServerRoles: ['hub']
            })
        }).reason,
        'LOCAL_ROLE_NOT_ALLOWED'
    );
});

test('Local introduction policy is enforced', () => {
    assert.strictEqual(
        validate({
            serverPolicy: createServerPolicy({
                allowServerIntroduction: false
            })
        }).reason,
        'LOCAL_POLICY_DENIED'
    );
});

console.log('\n================================');
console.log(`Server introduction: ${passed}/11`);
console.log('================================');
