
const assert = require('node:assert/strict');

const startPendingAckCleanup =
    require('../../s2s/connection/ack-nowledgements/ack/startPendingAckCleanup.js');

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

async function run() {
    let destroyCalls = 0;

    const connection = {
        state: 'connected',
        pendingAckTimeout: 1,
        pendingAckCleanupInterval: null,
        pendingAcks: new Map([
            [
                'test-message-id',
                {
                    createdAt: Date.now() - 100,
                    type: 0x17,
                    sequence: 12n
                }
            ]
        ]),
        destroy() {
            destroyCalls++;
        }
    };

    startPendingAckCleanup(connection);

    try {
        await sleep(5200);

        assert.equal(
            destroyCalls,
            1,
            'ACK timeout must destroy the connection'
        );

        assert.equal(
            connection.pendingAcks.size,
            0,
            'Pending ACKs must be cleared'
        );

        console.log('[PASS] ACK timeout destroys connection');
        console.log('[PASS] Pending ACKs are cleared');
        console.log('[RESULT] ACK TIMEOUT: 2/2 PASS');
    } finally {
        if (connection.pendingAckCleanupInterval) {
            clearInterval(connection.pendingAckCleanupInterval);
            connection.pendingAckCleanupInterval = null;
        }
    }
}

run().catch(error => {
    console.error('[FAIL]', error);
    process.exitCode = 1;
});
