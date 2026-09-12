# IRIS IRC

**A modern IRC server built from the ground up.**

IRIS IRC is an independent IRC server project written in **Node.js**.

It combines the simplicity and interoperability of classic IRC with a modern server architecture and a new server-to-server protocol designed for the project.

---

## What is IRIS IRC?

IRIS IRC is a self-built IRC server.

The goal is not to create another IRC client or a wrapper around an existing IRC daemon.

The server is built from the ground up with control over:

* IRC client connections
* users and nicknames
* channels
* commands
* events
* server services
* authentication
* server-to-server communication
* protocol extensions
* modern infrastructure

Classic IRC remains the client-facing interface, allowing existing IRC clients to connect to the server.

---

## IRISH IRC Protocol

IRIS IRC introduces the **IRISH IRC Protocol**.

IRISH is the server-to-server protocol designed for modern IRC infrastructure.

It is intended to provide a clean foundation for communication between independent IRC servers while allowing the protocol to evolve beyond the limitations of traditional IRC server linking.

### Architecture

```text
                    IRC CLIENT
                        │
                        │ IRC
                        ▼
                 ┌─────────────┐
                 │   IRIS IRC  │
                 │    SERVER   │
                 └──────┬──────┘
                        │
                        │ IRISH
                        │ IRC Protocol
```
