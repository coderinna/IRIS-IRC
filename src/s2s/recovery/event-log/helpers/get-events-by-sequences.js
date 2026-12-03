function getEventsBySequences(recovery, originServerId, sequences) {
    if (
        typeof originServerId !== 'string' ||
        !originServerId ||
        !Array.isArray(sequences)
    ) {
        throw new Error('Invalid sequence query');
    }

    const serverSequences = recovery.sequences.get(originServerId);
    const events = [];

    for (const sequence of sequences) {
        if (!Number.isSafeInteger(sequence) || sequence < 1) {
            throw new Error('Invalid sequence number');
        }

        const key = serverSequences?.get(sequence);

        if (key) {
            events.push(recovery.events.get(key));
        }
    }

    return events;
}

module.exports = getEventsBySequences;