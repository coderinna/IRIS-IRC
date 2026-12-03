
const acceptRecoveryEvents = require('./helpers/accept-recovery-events.js');
const createRecoveryResponse = require('./helpers/create-recovery-response.js');
const createRecoveryRequest = require('./helpers/create-recovery-request.js');

class RecoveryManager {
    constructor(eventLog) {
        if (!eventLog) {
            throw new Error('EventLog is required');
        }

        this.eventLog = eventLog;
    }

createRecoveryRequest(originServerId, remoteLastSequence) {
    return createRecoveryRequest(
        this,
        originServerId,
        remoteLastSequence
    );
}

createRecoveryResponse(request) {
    return createRecoveryResponse(
        this,
        request
    );
}

 acceptRecoveryEvents(events) {
    return acceptRecoveryEvents(
        this,
        events
    );
}
}

module.exports = RecoveryManager;