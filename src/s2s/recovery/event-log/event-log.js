const addRecoveryEvent = require('./helpers/add-recovery-event.js');
const getMissingSequences = require('./helpers/get-missing-sequences.js');
const getEventsBySequences = require('./helpers/get-events-by-sequences.js');

class EventLog {
    constructor() {
        this.events = new Map();
        this.sequences = new Map();
    }

    createKey(originServerId, eventId) {
        return JSON.stringify([originServerId, eventId]);
    }

add(event) {
    return addRecoveryEvent(this, event);
}

    get(originServerId, eventId) {
        const key = this.createKey(originServerId, eventId);
        return this.events.get(key) || null;
    }

    has(originServerId, eventId) {
        return this.events.has(
            this.createKey(originServerId, eventId)
        );
    }

getMissingSequences(originServerId, throughSequence) {
    return getMissingSequences(
        this,
        originServerId,
        throughSequence
    );
}
getBySequences(originServerId, sequences) {
    return getEventsBySequences(
        this,
        originServerId,
        sequences
    );
}

    getAll() {
        return Array.from(this.events.values());
    }

    get size() {
        return this.events.size;
    }
}

module.exports = EventLog;