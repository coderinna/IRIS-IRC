# IRIS IRC

<p align="center">

  <img src="./images/irish-irc-logo.png" width="300">

</p>

<p align="center">

# 1. IRC server

</p>

IRIS IRC is an independent IRC server written in **Node.js**.

It combines the simplicity and interoperability of classic IRC with a modern, layered server architecture and a purpose-built server-to-server protocol called **IRISH**.

The project is built from the ground up rather than being a wrapper, fork, or frontend around an existing IRC daemon.

---

## 1. 🇫🇮 IRC serveri

IRIS IRC on itsenäisesti rakennettu **Node.js-pohjainen IRC-palvelin**.

Se yhdistää perinteisen IRC:n yksinkertaisuuden ja yhteensopivuuden moderniin, kerrokselliseen palvelinarkkitehtuuriin sekä projektia varten suunniteltuun palvelinten väliseen **IRISH-protokollaan**.

Palvelin rakennetaan alusta lähtien itse. IRIS ei ole olemassa olevan IRC-palvelimen wrapperi, forkki tai käyttöliittymä.

---

# 2. What is IRIS IRC?

IRIS IRC is a self-built IRC server.

The goal is to have direct control over the entire server stack.

Classic IRC remains the client-facing protocol, allowing existing IRC clients and IRC-compatible software to connect to IRIS.

At the same time, the internal architecture is designed to allow the server to evolve beyond the limitations of traditional IRC server linking.

---

## 2. 🇫🇮 Mikä on IRIS IRC?

IRIS IRC on itse rakennettu IRC-palvelin.

Tavoitteena on hallita koko palvelinkokonaisuutta itse.

Perinteinen IRC säilyy käyttäjille näkyvänä protokollana, joten olemassa olevat IRC-clientit ja IRC-yhteensopivat ohjelmistot voivat liittyä IRIS-palvelimeen.

Samalla sisäinen arkkitehtuuri on suunniteltu niin, että palvelinta voidaan kehittää pidemmälle kuin perinteinen IRC-palvelinten linkitys mahdollistaa.

# 3. Architecture

IRIS IRC is built as a layered, event-driven IRC server.

The architecture separates the traditional **IRC client protocol** from the **IRISH server-to-server protocol**.

The **Core owns server state**.

The **Event Bus connects state changes to services, observability and server-to-server communication**.

The **IRISH S2S layer handles communication between IRIS servers without coupling the Core directly to the network transport**.

```text
                                      IRC CLIENTS
                         ┌─────────────────────────────────┐
                         │                                 │
                         │  HexChat   irssi   WeeChat      │
                         │  Web IRC   Bots   Services      │
                         │                                 │
                         └───────────────┬─────────────────┘
                                         │
                                         │ IRC / TCP
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                              IRIS IRC SERVER                                 │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                         NETWORK LAYER                                  │  │
│  │                                                                        │  │
│  │  TCP Listener → Connections → Sessions → Connection Lifecycle          │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
│                                   ▼                                          │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                         IRC PROTOCOL                                   │  │
│  │                                                                        │  │
│  │  Parser → Validation → Command Router → Command Handler → Serializer   │  │
│  │                                                                        │  │
│  │  NICK USER JOIN PART PRIVMSG NOTICE MODE QUIT ...                      │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
│                                   ▼                                          │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                              CORE                                      │  │
│  │                                                                        │  │
│  │   Users       Nicknames       Channels       Permissions               │  │
│  │                                                                        │  │
│  │   Sessions    Membership      Modes          Server State              │  │
│  │                                                                        │  │
│  │                    CORE OWNS SERVER STATE                              │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
│                                   │ domain events                            │
│                                   ▼                                          │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                           EVENT BUS                                    │  │
│  │                                                                        │  │
│  │  connection   user.created   nick.changed   channel.joined             │  │
│  │  message.sent user.quit      channel.changed server.connected          │  │
│  │                                                                        │  │
│  └──────────────┬─────────────────┬─────────────────┬─────────────────────┘  │
│                 │                 │                 │                        │
│                 ▼                 ▼                 ▼                        │
│          ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐    │
│          │   SERVICES   │  │ OBSERVABILITY│  │       IRISH S2S          │    │
│          │              │  │              │  │                          │    │
│          │ NickServ     │  │ Logging      │  │ Link Manager             │    │
│          │ ChanServ     │  │ Metrics      │  │ S2S Connections          │    │
│          │ Oper/Admin   │  │ Telemetry    │  │ Protocol                 │    │
│          │ Future       │  │ Health       │  │ Handshake                │    │
│          └──────────────┘  └──────────────┘  │ Authentication           │    │
│                                              │ Capability negotiation   │    │
│                                              │ Sync / Routing           │    │
│                                              └──────────────┬───────────┘    │
└────────────────────────────────────────────────────────────┼─────────────────┘
                                                             │
                                                             │ IRISH
                                                             │ Protocol
                                                             ▼
                              ┌───────────────────────────────────────────────┐
                              │                 IRIS NETWORK                  │
                              │                                               │
                              │       ┌────────────┐      ┌────────────┐      │
                              │       │  IRIS IRC  │◄────►│  IRIS IRC  │      │
                              │       │  SERVER A  │ IRISH│  SERVER B  │      │
                              │       └──────┬─────┘      └──────┬─────┘      │
                              │              │                    │           │
                              │              │       IRISH        │           │
                              │              └──────────┬─────────┘           │
                              │                         ▼                     │
                              │                  ┌────────────┐               │
                              │                  │  IRIS IRC  │               │
                              │                  │  SERVER C  │               │
                              │                  └────────────┘               │
                              └───────────────────────────────────────────────┘


                     PERSISTENCE / INFRASTRUCTURE
                                  │
             ┌────────────────────┼────────────────────┐
             │                    │                    │
             ▼                    ▼                    ▼
      ┌─────────────┐      ┌─────────────┐      ┌─────────────┐
      │ PostgreSQL  │      │    Redis    │      │  Metrics /  │
      │             │      │             │      │  Telemetry  │
      │ Persistent  │      │ Cache /     │      │             │
      │ State       │      │ Temporary   │      │ Health /    │
      │             │      │ State       │      │ Performance │
      └─────────────┘      └─────────────┘      └─────────────┘
```

---

## 3. 🇫🇮 Arkkitehtuuri

IRIS IRC on kerroksellinen ja tapahtumapohjainen IRC-palvelin.

Arkkitehtuuri erottaa perinteisen **IRC-client-protokollan** ja **IRISH-palvelinten välisen protokollan** toisistaan.

**Core omistaa palvelimen tilan.**

**Event Bus välittää tilamuutokset palveluille, observability-järjestelmille ja S2S-kerrokselle.**

**IRISH S2S -kerros vastaa IRIS-palvelinten välisestä kommunikaatiosta ilman, että Core sidotaan suoraan verkkotransporttiin.**


# 4. Future Work

IRIS is designed with future expansion in mind.

* Extensible architectural components: Metrics / Telemetry, Redis, PostgreSQL
* E2E/encrypted server-to-server traffic


## 4. 🇫🇮 Tulevaisuudessa

IRIS on suunniteltu niin, että sitä voidaan laajentaa tulevaisuudessa.

Mahdollisia tulevia alueita ovat:

* Laajennettavat arkkitehtuuuri-alueet: Metrics / Telemetry, Redis, PostgreSQL
* E2E/salattu server-to-server-liikenne

---

# 5. 🌸 Cute Girl Tuning™ 💜

IRIS IRC is engineered with one additional subsystem:

**💗 Cute Girl Tuning.**

It provides absolutely **no** measurable improvement to:

* protocol throughput, latency, memory usage....
* ... and absolutely nothing else, really.

It does, however, significantly improve the vibes.

✨🎀

> 💅 **Performance:** questionable
> 🔐 **Security:** serious
> 💜 **Vibes:** immaculate

... and certainly complex—that, at least, it is.

---

## 5. 🇫🇮 💗 Söpö tytön tuunaus

IRIS IRC sisältää myös yhden ylimääräisen järjestelmän:

**💗 Cute Girl Tuning™.**

Se ei paranna mitattavasti:

* protokollan suorituskykyä, latenssia, muistinkäyttöä...
* ... eikä yhtään mitäään oikeastaan.


Mutta se parantaa huomattavasti vibaa.

✨🎀

> 💅 **Suorituskyky:** kyseenalainen
> 🔐 **Security:** vakava
> 💜 **Vibat:** vastustamaton

... ja tietty monimutkainen, sitä se ainakin on.

---

# 6. License

IRIS IRC is an independent open-source project.

See the repository license for the current licensing terms.

---

## 6. 🇫🇮 Lisenssi

IRIS IRC on itsenäinen open source -projekti.

Katso repositorion LICENSE-tiedostosta projektin voimassa olevat lisenssiehdot.

## Documentation

- [IRIS Protocol](./PROTOCOL.md)