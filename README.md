# IRIS-IRCd

<p align="center">

  <img src="./images/IRIS-irc-logo.png" width="300">

</p>

<p align="center">

## Intro

<p align="center">
  <strong>Moderni IRC. Oma protokolla. Oma verkko.</strong>
</p>

<p align="center">
  <code>IRC CLIENT → IRIS IRCd → IRISH S2S NETWORK</code>
</p>

---

## Mikä on IRIS IRC?

IRIS IRCd on alusta asti itse rakennettu **Node.js-pohjainen IRC-palvelin**.

Se yhdistää perinteisen IRC:n yhteensopivuuden moderniin palvelinarkkitehtuuriin ja projektia varten suunniteltuun **IRISH Protocol** -protokollaan.

> **Classic IRC on the outside.  
> IRISH Protocol on the inside.**



---

## Arkkitehtuuri

IRIS IRC on kerroksellinen ja tapahtumapohjainen IRC-palvelin.

Arkkitehtuuri erottaa perinteisen **IRC-client-protokollan** ja **IRIS-palvelinten välisen protokollan** toisistaan.

**Core omistaa palvelimen tilan.**

**Event Bus välittää tilamuutokset palveluille, observability-järjestelmille ja S2S-kerrokselle.**

**IRIS S2S -kerros vastaa IRIS-palvelinten välisestä kommunikaatiosta ilman, että Core sidotaan suoraan verkkotransporttiin.**


```text
                                      IRC CLIENTS
                         ┌─────────────────────────────────┐
                         │                                 │
                         │  HexChat   irssi   WeeChat      │
                         │  Web IRC   Bots   Services      │
                         │                                 │
                         └───────────────┬─────────────────┘
                            │
                            │
              ┌─────────────┼─────────────┐
              │             │             │
          Direct TCP     TLS / SSL    SSH Tunnel
              │             │             │
              │             │        SSH → TCP
              │             │        forwarding
              └─────────────┼─────────────┘
                            │
                            ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                              IRIS IRCd                                       │
│                                                                              │
│                         Classic IRC Protocol                                 │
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
│  │ Parser → Validation → Command Router → Command Handler → Serializer   │  │
│  │                                                                        │  │
│  │ NICK USER JOIN PART PRIVMSG NOTICE MODE QUIT ...                      │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
│                                   ▼                                          │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                              CORE                                      │  │
│  │                                                                        │  │
│  │ Users · Nicknames · Channels · Permissions                            │  │
│  │ Sessions · Membership · Modes · Server State                          │  │
│  │                                                                        │  │
│  │                    CORE OWNS SERVER STATE                              │  │
│  └────────────────────────────────┬───────────────────────────────────────┘  │
│                                   │                                          │
│                              Domain Events                                   │
│                                   ▼                                          │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                           EVENT BUS                                    │  │
│  │                                                                        │  │
│  │ connection · user.created · nick.changed · channel.joined              │  │
│  │ message.sent · user.quit · channel.changed · server.connected           │  │
│  └──────────────┬─────────────────┬─────────────────┬─────────────────────┘  │
│                 │                 │                 │                        │
│                 ▼                 ▼                 ▼                        │
│          ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐    │
│          │   SERVICES   │  │ OBSERVABILITY│  │       IRIS S2S            │    │
│          │              │  │              │  │                          │    │
│          │ NickServ     │  │ Logging      │  │ Link Manager             │    │
│          │ ChanServ     │  │ Metrics      │  │ S2S Connections           │    │
│          │ Oper/Admin   │  │ Telemetry    │  │ IRISH Protocol            │    │
│          │ Future       │  │ Health       │  │ Handshake                 │    │
│          └──────────────┘  └──────────────┘  │ Authentication             │    │
│                                              │ Capability negotiation     │    │
│                                              │ Sync / Routing             │    │
│                                              └──────────────┬────────────┘    │
└─────────────────────────────────────────────────────────────┼────────────────┘
                                                              │
                                                              │ IRISH Protocol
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

                     PERSISTENCE / INFRASTRUCTURE (Tulevaisuudessa)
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

## Tulevaisuudessa

IRIS on suunniteltu niin, että sitä voidaan laajentaa tulevaisuudessa.

Mahdollisia tulevia alueita ovat:

* Laajennettavat arkkitehtuuuri-alueet: Metrics / Telemetry, Redis, PostgreSQL
* E2E/salattu server-to-server-liikenne

---

## 💗 Extra

IRIS IRC sisältää myös yhden ylimääräisen järjestelmän:

**💗 Cute Girl Tuning™.**

Se ei paranna mitattavasti:

* protokollan suorituskykyä, latenssia, muistinkäyttöä...
* ... eikä yhtään mitäään oikeastaan.


Mutta se parantaa huomattavasti vibaa.

> 💅 **Suorituskyky:** kyseenalainen
> 🔐 **Security:** vakava
> 💜 **Vibat:** vastustamaton

... ja tietty monimutkainen, sitä se ainakin on.

---

## Lisenssi

IRIS IRC on itsenäinen open source -projekti.

Katso repositorion LICENSE-tiedostosta projektin voimassa olevat lisenssiehdot.

## Documentation

- [IRIS Protocol](./PROTOCOL.md)