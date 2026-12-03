function addRecoveryEvent(recovery, event) {
    if (
        !event ||
        typeof event.originServerId !== 'string' ||
        !event.originServerId ||
        typeof event.eventId !== 'string' ||
        !event.eventId ||
        !Number.isSafeInteger(event.sequence) ||
        event.sequence < 1
    ) {
        throw new Error('Invalid recovery event');
    }

    const { originServerId, eventId, sequence } = event;
    const key = recovery.createKey(originServerId, eventId);

    if (recovery.events.has(key)) {
        return false;
    }

    if (!recovery.sequences.has(originServerId)) {
        recovery.sequences.set(originServerId, new Map());
    }

    const serverSequences = recovery.sequences.get(originServerId);

    if (serverSequences.has(sequence)) {
        throw new Error('Sequence number conflict');
    }

    recovery.events.set(key, event);
    serverSequences.set(sequence, key);

    return true;
}

module.exports = addRecoveryEvent;