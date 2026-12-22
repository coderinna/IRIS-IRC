
const { STATES } = require('../../connection/states.js');
const CONTROL_FRAMES = require('./helpers/control-frames.js');
const FRAME_ACTIONS = require('./helpers/frame-actions.js');
const ACTION_CONFIG = require('./helpers/action-config.js');

module.exports = function authorizeAction({
    connection,
    frameType
}) {
    if (!connection) {
        return {
            authorized: false,
            reason: 'CONNECTION_MISSING'
        };
    }

// Kättely- ja yhteydenhallintakehykset ohittavat
// normaalin toimintovaltuutuksen.
// CONNECTED-tilan SERVER-esittely valtuutetaan erikseen.
if (
    CONTROL_FRAMES.has(frameType) &&
    !(
        frameType === 0x03 &&
        connection.state === STATES.CONNECTED
    )
) {
    return {
        authorized: true,
        skipped: true,
        reason: 'CONTROL_FRAME'
    };
}

    if (connection.state !== STATES.CONNECTED) {
        return {
            authorized: false,
            reason: 'SERVER_NOT_CONNECTED'
        };
    }

    const serverId = connection.remote?.serverId;

    if (!serverId) {
        return {
            authorized: false,
            reason: 'REMOTE_SERVER_ID_MISSING'
        };
    }

    const trustRegistry = connection.trustRegistry;
    const serverPolicy = connection.serverPolicy;

    if (!trustRegistry || !serverPolicy) {
        return {
            authorized: false,
            reason: 'AUTHORIZATION_CONFIG_MISSING'
        };
    }

    const action = FRAME_ACTIONS[frameType];

    if (!action) {
        return {
            authorized: false,
            reason: 'FRAME_NOT_AUTHORIZED',
            frameType
        };
    }

    const config = ACTION_CONFIG[action];

    const trustedServer = trustRegistry.getServer(serverId);

    if (!trustedServer) {
        return {
            authorized: false,
            reason: 'SERVER_NOT_TRUSTED'
        };
    }

    if (
        trustedServer.permissions?.[config.permission] !== true
    ) {
        return {
            authorized: false,
            reason: 'ACTION_PERMISSION_DENIED',
            action,
            serverId
        };
    }

    if (serverPolicy[config.policy] !== true) {
        return {
            authorized: false,
            reason: 'LOCAL_POLICY_DENIED',
            action,
            serverId
        };
    }

    return {
        authorized: true,
        action,
        serverId
    };
};
