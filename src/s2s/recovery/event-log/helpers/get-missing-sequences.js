function getMissingSequences(recovery, originServerId, throughSequence) {
    if (
        !Number.isSafeInteger(throughSequence) ||
        throughSequence < 0 ||
        throughSequence > 100000
    ) {
        throw new Error('Invalid sequence range');
    }

    const serverSequences = recovery.sequences.get(originServerId);
    const missing = [];

    for (let sequence = 1; sequence <= throughSequence; sequence++) {
        if (!serverSequences || !serverSequences.has(sequence)) {
            missing.push(sequence);
        }
    }

    return missing;
}

module.exports = getMissingSequences;