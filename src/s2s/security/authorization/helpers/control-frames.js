const CONTROL_FRAMES = new Set([
    0x01, // HELLO
    0x02, // AUTH
    0x03, // SERVER
    0x04, // READY
    0x20, // PING
    0x21, // PONG
    0x22  // ACK
]);

module.exports = CONTROL_FRAMES;