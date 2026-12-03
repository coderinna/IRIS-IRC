function createRecoveryResponse(s2s, request) {
    if (
        !request ||
        request.type !== 'RECOVERY_REQUEST' ||
        typeof request.originServerId !== 'string' ||
        !request.originServerId ||
        !Array.isArray(request.missingSequences)
    ) {
        throw new Error('Invalid recovery request');
    }

    const sequences = request.missingSequences;

    if (
        sequences.length > 100000 ||
        sequences.some(sequence =>
            !Number.isSafeInteger(sequence) ||
            sequence < 1 ||
            sequence > 100000
        )
    ) {
        throw new Error('Invalid recovery sequence');
    }

    const uniqueSequences = [...new Set(sequences)];

    const events = s2s.eventLog.getBySequences(
        request.originServerId,
        uniqueSequences
    );

    const available = new Set(
        events.map(event => event.sequence)
    );

    return {
        type: 'RECOVERY_RESPONSE',
        originServerId: request.originServerId,
        events,
        unavailableSequences: uniqueSequences.filter(
            sequence => !available.has(sequence)
        )
    };
}

module.exports = createRecoveryResponse;