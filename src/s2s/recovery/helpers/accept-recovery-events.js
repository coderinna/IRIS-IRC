function acceptRecoveryEvents(s2s, events) {
    if (!Array.isArray(events)) {
        throw new Error('Recovery events must be an array');
    }

    let accepted = 0;
    let duplicates = 0;

    for (const event of events) {
        const added = s2s.eventLog.add(event);

        if (added) {
            accepted++;
        } else {
            duplicates++;
        }
    }

    return {
        accepted,
        duplicates
    };
}

module.exports = acceptRecoveryEvents;