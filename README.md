# IRIS-IRCd 
IRIS Internet Reley Chat Daemon
<p align="center">

  <img src="./images/IRIS-irc-logo.png" width="300">

</p>

<p align="center">

## Intro

<p align="center">
  <strong>Moderni IRC. Oma protokolla. Oma verkko.</strong>
</p>

<p align="center">
  <code>IRC CLIENT → IRIS IRCd → IRIS S2S NETWORK</code>
</p>

---

## Mikä on IRIS IRC?

IRIS on alusta asti itse rakennettu **Node.js-pohjainen IRC-palvelinohjelmisto**,

Klassinen IRC-protokolla toimii IRISissä **yhteensopivuusrajapintana IRC-asiakasohjelmille**.
Näin olemassa olevat IRC-clientit, kuten irssi, WeeChat ja HexChat, voivat muodostaa yhteyden IRIS-palvelimeen ilman erillistä IRIS-clientiä.

Palvelinten välinen liikenne perustuu puolestaan projektia varten suunniteltuun .

🌸 IRIS ei ole enää "kiva IRC-harrasteprojekti". Se on oikea distributed-systems-projekti, joka sattuu käyttämään IRC:tä käyttöliittymänään.

 **IRIS-protokollaan** ja sitä hyödyntävään
**IRIS-S2S-verkkomalliin.**

> **Classic IRC on the outside.  
> IRIS Protocol on the inside.**

---

## Sanasto

* **IRIS** = Projekti ja sen ympärille rakennettava IRC-ekosysteemi.
* **IRIS IRCd** = IRISin varsinainen IRC-palvelinohjelmisto eli IRC-daemon.
* **IRCd** = *Internet Relay Chat daemon*. IRC-palvelinohjelmisto, joka vastaanottaa client-yhteyksiä ja käsittelee IRC-liikennettä.
* **Classic IRC** = Perinteinen IRC-protokolla, jota IRIS tarjoaa yhteensopivana client-rajapintana.
* **IRIS Protocol** = IRIS-projektia varten suunniteltu palvelinten välinen protokolla.
* **S2S** = *Server-to-Server*. Palvelinten välinen kommunikaatio.
* **IRIS S2S** = IRIS-palvelinten välinen verkkomalli ja siihen liittyvä kommunikaatiokerros.
* **IRIS Network** = Useista IRIS-palvelimista muodostuva IRC-verkko.
* **IRC Client** = IRC-asiakasohjelma, kuten irssi, WeeChat tai HexChat.
* **IRC Server** = IRIS IRCd -palvelin, joka osallistuu IRC-verkon toimintaan.
* **Server Link** = Kahden IRIS-palvelimen välinen yhteys IRIS Protocolin kautta.
* **Network State** = Verkossa ylläpidettävä tieto käyttäjistä, kanavista, palvelimista ja niiden tilasta.
* **Event Bus** = IRISin sisäinen tapahtumaväylä, jonka kautta järjestelmän komponentit kommunikoivat tapahtumien avulla.
* **Core** = IRISin ydinlogiikka ja palvelimen tilasta vastaava kerros.
* **Services** = IRC-palvelut, kuten NickServ, ChanServ ja operointiin liittyvät palvelut.
* **Transport** = Verkkoyhteyden kuljetuskerros, esimerkiksi TCP tai TLS.

## Arkkitehtuuri

IRIS IRC on kerroksellinen ja tapahtumapohjainen IRC-palvelin.

Arkkitehtuuri erottaa perinteisen **IRC-client-protokollan** ja **IRIS-palvelinten välisen protokollan** toisistaan.

* **Core** omistaa palvelimen tilan.
* **Event Bus** välittää tilamuutokset palveluille, observability-järjestelmille ja S2S-kerrokselle.
* **IRIS S2S -kerros** vastaa IRIS-palvelinten välisestä kommunikaatiosta ilman, että Core sidotaan suoraan verkkotransporttiin.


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
│          │ Oper/Admin   │  │ Telemetry    │  │ IRIS Protocol            │    │
│          │ Future       │  │ Health       │  │ Handshake                 │    │
│          └──────────────┘  └──────────────┘  │ Authentication             │    │
│                                              │ Capability negotiation     │    │
│                                              │ Sync / Routing             │    │
│                                              └──────────────┬────────────┘    │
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
* E2E-salausta tukevat IRC-clientit

## E2E/Päästä päähän -salaus

IRISin nykyinen arkkitehtuuri mahdollistaa E2E-salauksen lisäämisen myöhemmin ilman, että Classic IRC -yhteensopivuutta tai palvelimen ydintoimintaa tarvitsee rakentaa uudelleen.

E2E voidaan toteuttaa erillisenä ominaisuuskerroksena Classic IRC -protokollan päälle. Tavalliset IRC-clientit voivat edelleen käyttää normaalia IRC-liikennettä, kun taas **E2Eä tukevat clientit voivat neuvotella ja käyttää salattuja viestejä**.

* IRISin Event Bus -arkkitehtuuri mahdollistaa viestien käsittelyn erillään varsinaisesta verkkoliikenteestä.
* Core hallitsee palvelimen tilaa,
* kun taas protokolla- ja transport-kerrokset vastaavat liikenteen välittämisestä.
👉 Tämä antaa E2E-toteutukselle selkeän paikan ilman, että salausta tarvitsee rakentaa suoraan Core-logiikkaan.

Myös IRIS S2S -arkkitehtuuri on suunniteltu siten, että viestien sisältö voidaan tulevaisuudessa välittää palvelinten välillä salattuna payloadina. Tällöin verkon palvelimet voivat välittää viestin ilman, että niiden tarvitsee käsitellä viestin varsinaista sisältöä.

Nykyinen arkkitehtuuri luo näin perustan, jossa:

* Classic IRC säilyy yhteensopivana perusrajapintana.
* E2E voidaan lisätä erillisenä ominaisuutena.
* E2Eä tukevat ja tavalliset clientit voivat toimia samassa verkossa.
* Salaus voidaan toteuttaa ilman, että Core sidotaan tiettyyn salausmenetelmään.
* IRIS S2S voi tulevaisuudessa välittää salattuja payload-muotoisia viestejä.
* Salausavainten hallinta voidaan suunnitella erilliseksi kokonaisuudeksi.
* **IRIS Protocol kuljettaa salattua payloadia. Se ei välttämättä edes tarvitse tietää, mitä payload sisältää.**
* **IRISin nykyinen S2S-payload-rakenne jättää tilaa myöhemmälle E2E-toteutukselle**

E2E ei siis ole osa nykyistä toteutusta, vaan IRISin arkkitehtuuri on rakennettu niin, että se voidaan lisätä myöhemmin ilman suurta rakenteellista muutosta, pohja tehty.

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