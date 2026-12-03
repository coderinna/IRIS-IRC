function createRecoveryRequest(s2s, originServerId, remoteLastSequence) {
    if (
        typeof originServerId !== 'string' ||
        !originServerId ||
        !Number.isSafeInteger(remoteLastSequence) ||
        remoteLastSequence < 0 ||
        remoteLastSequence > 100000
    ) {
        throw new Error('Invalid recovery request parameters');
    }

    const missingSequences = s2s.eventLog.getMissingSequences(
        originServerId,
        remoteLastSequence
    );

    return {
        type: 'RECOVERY_REQUEST',
        originServerId,
        missingSequences
    };
}

module.exports = createRecoveryRequest;