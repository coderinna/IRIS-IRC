// src/client/client.js

'use strict';

const crypto = require('crypto');

const AUTH_STATES = Object.freeze({
    UNAUTHENTICATED: 'UNAUTHENTICATED',
    AUTHENTICATING: 'AUTHENTICATING',
    AUTHENTICATED: 'AUTHENTICATED',
    GUEST: 'GUEST'
});

class Client {
    constructor(socket, core, events, serverId) {
        this.socket = socket;

        this.serverId = serverId;
        this.id = crypto.randomUUID();

        this.nick = null;
        this.user = null;
        this.realname = null;

        this.registered = false;

        this.auth = {
            state: AUTH_STATES.UNAUTHENTICATED,
            accountId: null,
            username: null
        };

        this.buffer = '';

        this.channels = new Set();
    }

    get host() {
        return 'localhost';
    }

    get mask() {
        return `${this.nick || '*'}!${this.user || '*'}@${this.host}`;
    }

    get identity() {
        return `${this.serverId}:${this.id}`;
    }

    get isGuest() {
        return this.auth.state === AUTH_STATES.GUEST;
    }

    get isAuthenticated() {
        return this.auth.state === AUTH_STATES.AUTHENTICATED;
    }

    isOwnedBy(serverId) {
        return this.serverId === serverId;
    }

    send(message) {
        console.log(
            `[IRC SEND] ${this.nick}: ${JSON.stringify(message)}`
        );

        const result = this.socket.write(message + '\r\n');

        console.log(
            `[IRC SEND] socket.write result=${result}`
        );
    }

    addChannel(channel) {
        this.channels.add(channel);
    }

    removeChannel(channel) {
        this.channels.delete(channel);
    }

    isInChannel(channel) {
        return this.channels.has(channel);
    }

    register() {
        if (this.registered) {
            return false;
        }

        if (!this.nick || !this.user) {
            return false;
        }

        if (this.auth.state === AUTH_STATES.AUTHENTICATING) {
            return false;
        }

        if (this.auth.state === AUTH_STATES.UNAUTHENTICATED) {
            this.auth.state = AUTH_STATES.GUEST;
        }

        if (
            this.auth.state !== AUTH_STATES.GUEST &&
            this.auth.state !== AUTH_STATES.AUTHENTICATED
        ) {
            return false;
        }

        this.registered = true;

        return true;
    }

    destroy() {
        console.log(
            `[CLIENT DESTROY] nick=${this.nick} id=${this.id}`
        );

        this.channels.clear();
        this.socket.destroy();
    }
}

Client.AUTH_STATES = AUTH_STATES;

module.exports = Client;