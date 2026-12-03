
# IRIS-IRCd 
IRIS Internet Reley Chat Daemon
<p align="center">

  <img src="./images/IRIS-irc-logo.png" width="300">

</p>

<p align="center">

## Intro

<p align="center">
  <code>IRC CLIENT → IRIS IRCd → IRIS S2S NETWORK</code>
</p>

1,1.2026: note: refaktroi S2S connection pienempii taas paisunu liikaa , samoin usemapi testi kaipaa komponentteihin napostelua.

---
IRIS on alusta asti itse kehitetty **Node.js-pohjainen IRC-palvelinohjelmisto (IRCd)**. Sen lähtökohtana on yhdistää perinteisen IRC:n kevyt ja laajasti tuettu asiakasrajapinta moderniin, IRISiä varten suunniteltuun hajautettuun palvelinarkkitehtuuriin.

IRC toimii IRISissä ensisijaisesti **asiakasrajapintana**. Tämän ansiosta olemassa olevat IRC-asiakasohjelmat, kuten **irssi, WeeChat ja HexChat**, voivat muodostaa yhteyden IRIS-palvelimeen ilman, että niiden tarvitsee ymmärtää IRISin palvelinten välistä verkkokerrosta.

Palvelinten välinen liikenne on puolestaan erotettu perinteisestä IRC-protokollasta. IRIS käyttää siihen tarkoitukseen itse suunniteltua **IRIS-S2S-protokollaa**, joka muodostaa palvelinten välisen hajautetun viestintä- ja verkkokerroksen.

Arkkitehtuuri jakaa järjestelmän näin:

- **IRC** – yhteensopiva ja kevyt asiakasrajapinta.
- **IRIS-S2S** – palvelinten välinen hajautettu viestintäkerros.
- **IRIS** – näiden ympärille rakennettu IRC-palvelinohjelmisto ja verkkologiikka.

Tämän erottelun ansiosta IRIS voi säilyttää IRC:n pitkään kehittyneen asiakasekosysteemin ja samalla kehittää palvelinten välistä verkkokerrosta itsenäisesti.

IRIS-S2S:ää ei siten ole sidottu perinteisen IRC:n palvelinten välisen protokollan rakenteeseen, vaan se voidaan suunnitella **IRISin omien hajautetun verkon, tiedonsiirron, tilan synkronoinnin ja verkkoturvallisuuden tarpeiden ympärille**.

## Arkkitehtuuri


```text
                                      IRC CLIENTS
                         ┌─────────────────────────────────┐
                         │                                 │
                         │  HexChat   irssi   WeeChat      │
                         │                                 │
                         └───────────────--────────────────┘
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
│          │ Oper/Admin   │  │ Telemetry    │  │ IRIS Protocol            │    │
│          │ Future       │  │ Health       │  │ Handshake                 │    │
│          └──────────────┘  └──────────────┘  │ Authentication             │    │
│                                              │ Capability negotiation     │    │
│                                              │ Sync / Routing             │    │
│                                              └──────────────┬────────────
|                                                             │                 |
└─────────────────────────────────────────────────────────────┼────────────────┘
                                                              │
                                                              │ IRIS Protocol
                                                              ▼
                              ┌───────────────────────────────────────────────┐
                              │                 IRIS NETWORK                  │
                              │                                               │
                              │       ┌────────────┐      ┌────────────┐      │
                              │       │  IRIS IRC  │◄────►│  IRIS IRC  │      │
                              │       │  SERVER A  │ IRIS│  SERVER B  │      │
                              │       └──────┬─────┘      └──────┬─────┘      │
                              │              │                    │           │
                              │              │       IRIS        │           │
                              │              └──────────┬─────────┘           │
                              │                         ▼                     │
                              │                  ┌────────────┐               │
                              │                  │  IRIS IRC  │               │
                              │                  │  SERVER C  │               │
                              │                  └────────────┘               │
                              └───────────────────────────────────────────────┘

                     PERSISTENCE / INFRASTRUCTURE (Tulevaisuudessa jos kiinnostaa)
                                  │
             ┌────────────────────┼────────────────────┐
             ▼                    ▼                    ▼
      ┌─────────────┐      ┌─────────────┐      ┌─────────────┐
      │ PostgreSQL  │      │    Redis    │      │  Metrics /  │
      │             │      │             │      │  Telemetry  │
      │ Persistent  │      │ Cache /     │      │             │
      │ State       │      │ Temporary   │      │ Health /    │
      │             │      │ State       │      │ Performance │
      └─────────────┘      └─────────────┘      └─────────────┘

```
## LISENSSI

- [LICENSE](./LICENSE.md)