# IRIS IRC

<p align="center">
  <img src="./images/irish-irc-logo.png" width="300">
</p>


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
## Architecture

IRIS IRC is built as a layered, event-driven IRC server.

The architecture separates the traditional **IRC client protocol** from the
new **IRISH server-to-server protocol**.

```text
                                  ┌─────────────────────────────┐
                                  │         IRC CLIENTS         │
                                  │                             │
                                  │  HexChat   irssi   WeeChat  │
                                  │  Web IRC   Bots   Services  │
                                  └──────────────┬──────────────┘
                                                 │
                                                 │ IRC / TCP
                                                 ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                              IRIS IRC SERVER                                 │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                         NETWORK LAYER                                   │  │
│  │                                                                        │  │
│  │  TCP Listener → Connections → Sessions → Connection Lifecycle          │  │
│  └───────────────────────────────┬────────────────────────────────────────┘  │
│                                  │                                           │
│                                  ▼                                           │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                         IRC PROTOCOL                                   │  │
│  │                                                                        │  │
│  │  Parser → Message Validation → Command Router → Serializer             │  │
│  │                                                                        │  │
│  │  NICK   USER   JOIN   PART   PRIVMSG   NOTICE   MODE   QUIT   ...     │  │
│  └───────────────────────────────┬────────────────────────────────────────┘  │
│                                  │                                           │
│                                  ▼                                           │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                              CORE                                      │  │
│  │                                                                        │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────────┐ │  │
│  │  │    Users     │  │  Nicknames   │  │          Channels            │ │  │
│  │  │              │  │              │  │                              │ │  │
│  │  │ identity     │  │ registration │  │ members / modes / topics     │ │  │
│  │  │ sessions     │  │ nick changes │  │ joins / parts / permissions  │ │  │
│  │  └──────────────┘  └──────────────┘  └──────────────────────────────┘ │  │
│  │                                                                        │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────────┐ │  │
│  │  │ Permissions  │  │ Server State │  │       Command Context        │ │  │
│  │  │              │  │              │  │                              │ │  │
│  │  │ users / ops  │  │ global state │  │ user / channel / server     │ │  │
│  │  └──────────────┘  └──────────────┘  └──────────────────────────────┘ │  │
│  └───────────────────────────────┬────────────────────────────────────────┘  │
│                                  │                                           │
│                                  │ events                                    │
│                                  ▼                                           │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                           EVENT BUS                                    │  │
│  │                                                                        │  │
│  │  connection  user.created  nick.changed  channel.joined                │  │
│  │  message.sent  user.quit   channel.changed  server.connected            │  │
│  │                                                                        │  │
│  │             ┌──────────────┬──────────────┬──────────────┐              │  │
│  │             ▼              ▼              ▼              ▼              │  │
│  │         SERVICES        LOGGING        METRICS          S2S              │  │
│  └─────────────┬──────────────┬──────────────┬──────────────┬───────────────┘  │
│                │              │              │              │                  │
│                ▼              ▼              ▼              ▼                  │
│  ┌───────────────────┐  ┌────────────┐  ┌────────────┐  ┌──────────────────┐ │
│  │      SERVICES     │  │   LOGGING  │  │ OBSERVABILITY│ │  IRISH S2S       │ │
│  │                   │  │            │  │            │  │                  │ │
│  │ NickServ          │  │ audit      │  │ metrics    │  │ Link Manager     │ │
│  │ ChanServ          │  │ errors     │  │ telemetry  │  │ Handshake        │ │
│  │ Oper/Admin        │  │ events     │  │ health     │  │ Authentication   │ │
│  │ Future services   │  │            │  │            │  │ Capabilities     │ │
│  └───────────────────┘  └────────────┘  └────────────┘  │ Sync / Routing   │ │
│                                                         │ Extensions       │ │
│                                                         └────────┬─────────┘ │
└──────────────────────────────────────────────────────────────────┼───────────┘
                                                                   │
                                                                   │ IRISH
                                                                   │ Protocol
                                                                   ▼
                         ┌───────────────────────────────────────────────┐
                         │              IRIS IRC NETWORK                │
                         │                                               │
                         │      ┌────────────┐      ┌────────────┐      │
                         │      │  IRIS IRC  │◄────►│  IRIS IRC  │      │
                         │      │  SERVER A  │ IRISH│  SERVER B  │      │
                         │      └──────┬─────┘      └──────┬─────┘      │
                         │             │                    │            │
                         │             │       IRISH        │            │
                         │             └──────────┬─────────┘            │
                         │                        ▼                      │
                         │                 ┌────────────┐                │
                         │                 │  IRIS IRC  │                │
                         │                 │  SERVER C  │                │
                         │                 └────────────┘                │
                         └───────────────────────────────────────────────┘


                              PERSISTENCE / INFRASTRUCTURE (tulevaisuuden jatko hifistelyt)
                                         │
              ┌──────────────────────────┼──────────────────────────┐
              │                          │                          │
              ▼                          ▼                          ▼
       ┌─────────────┐            ┌─────────────┐            ┌─────────────┐
       │ PostgreSQL  │            │    Redis    │            │   Metrics   │
       │             │            │             │            │ / Telemetry │
       │ persistent  │            │ cache /     │            │             │
       │ state       │            │ temporary   │            │ health /    │
       │             │            │ state       │            │ performance │
       └─────────────┘            └─────────────┘            └─────────────┘
```

### Layer responsibilities

#### 1. Network Layer

Responsible for raw network communication.

```text
TCP
 │
 ├── accept connection
 ├── read bytes
 ├── write bytes
 ├── connection lifecycle
 └── disconnect handling
```

The network layer should not contain IRC business logic.

---

#### 2. IRC Protocol Layer

Converts raw network data into structured IRC messages.

```text
raw bytes
   │
   ▼
parser
   │
   ▼
IRC message
   │
   ▼
command router
   │
   ▼
command handler
```

This layer understands IRC syntax, but does not own the global server state.

---

#### 3. Core

The **Core is the authority over server state**.

It owns concepts such as:

```text
User
Nick
Channel
Membership
Mode
Permission
Server
Session
```

Commands request changes to the Core.

The Core performs the change and emits an event.

Example:

```text
NICK alice
   │
   ▼
IRC Parser
   │
   ▼
Command Router
   │
   ▼
Core
   │
   ├── validate nickname
   ├── update user state
   └── change nickname
          │
          ▼
      Event Bus
```

```

## 🌸 Cute Girl Tuning™ 💜

IRIS IRC is engineered with an important additional subsystem:

**💗 Cute Girl Tuning.**

It provides absolutely no measurable improvement to protocol throughput,  
latency, memory usage, or network synchronization.

It does, however, significantly improve the vibes. ✨🎀

> 💅 **Performance:** questionable  
> 🔐 **Security:** serious  
> 💜 **Vibes:** immaculate