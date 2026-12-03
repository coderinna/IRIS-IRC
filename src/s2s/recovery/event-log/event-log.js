const addRecoveryEvent = require('./helpers/add-recovery-event.js');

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
        if (
            !Number.isSafeInteger(throughSequence) ||
            throughSequence < 0 ||
            throughSequence > 100000
        ) {
            throw new Error('Invalid sequence range');
        }

        const serverSequences = this.sequences.get(originServerId);
        const missing = [];

        for (let sequence = 1; sequence <= throughSequence; sequence++) {
            if (!serverSequences || !serverSequences.has(sequence)) {
                missing.push(sequence);
            }
        }

        return missing;
    }

    getBySequences(originServerId, sequences) {
        if (
            typeof originServerId !== 'string' ||
            !originServerId ||
            !Array.isArray(sequences)
        ) {
            throw new Error('Invalid sequence query');
        }

        const serverSequences = this.sequences.get(originServerId);
        const events = [];

        for (const sequence of sequences) {
            if (!Number.isSafeInteger(sequence) || sequence < 1) {
                throw new Error('Invalid sequence number');
            }

            const key = serverSequences?.get(sequence);

            if (key) {
                events.push(this.events.get(key));
            }
        }

        return events;
    }

    getAll() {
        return Array.from(this.events.values());
    }

    get size() {
        return this.events.size;
    }
}

module.exports = EventLog;