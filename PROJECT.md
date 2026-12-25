
# Tehty ydintyö 🌸 IRIS IRCd

<!-- TOC START -->

- [1. IRC Server Foundation](#irc-server-foundation)
- [2. IRC Core & Channel System](#irc-core-channel-system)
- [3. IRIS Protocol Foundation](#iris-protocol-foundation)
- [4. S2S Lifecycle & Handshake](#s2s-lifecycle-handshake)
- [5. S2S Security Hardening](#s2s-security-hardening)
- [6. Network State & Server Topology](#network-state-server-topology)
- [7. Client Propagation](#client-propagation)
- [8. Message Routing](#message-routing)
- [9. Cross-Server IRC Functionality](#cross-server-irc-functionality)
  - [9.1. IRC CORE](#irc-core)
  - [9.2. S2S TRANSPORT](#s2s-transport)
  - [9.3. CLIENT PROPAGATION](#client-propagation-1)
  - [9.4. MESSAGE ROUTING](#message-routing-1)
- [10. Channel State Sync 🟡](#channel-state-sync)
  - [10.1. CHANNEL STATE](#channel-state)
  - [10.2. CHANNEL MEMBERSHIP](#channel-membership)
  - [10.3. CHANNEL LIFECYCLE](#channel-lifecycle)
  - [10.4. CHANNEL MODES](#channel-modes)
  - [10.5. CHANNEL TOPIC](#channel-topic)
  - [10.6. CHANNEL ROUTING STATE](#channel-routing-state)
- [11. S2S Reliability](#s2s-reliability)
- [12. Authentication & Authorization](#authentication-authorization)
  - [12.1. S2S Security](#s2s-security)

<!-- TOC END -->
## 1. IRC Server Foundation

Ensimmäisessä vaiheessa rakennettiin IRIS IRCd perusta.

**Toteutettu:**
* IRC TCP-yhteydet
* Client-yhteyksien hallinta
* IRC-komentojen parserointi
* Client-rekisteröinti
* NICK / USER
* Perusnumerics
* IRC Client -olio
* IRC Channel -olio

**Tulos:** IRIS pystyi toimimaan itsenäisenä IRC-palvelimena.

## 2. IRC Core & Channel System

Seuraavaksi rakennettiin varsinaisen IRC-palvelimen toimintalogiikka.

**Toteutettu:**
* Clientien hallinta
* Kanavien hallinta
* JOIN / PART
* NICK / QUIT
* PRIVMSG / NOTICE
* Channel membership
* Clientien cleanup
* Event Bus IRC-tapahtumille

**Tulos:** yhdellä IRIS-palvelimella toimiva IRC oli käyttökelpoinen kokonaisuus.

## 3. IRIS Protocol Foundation

Rakennettiin IRISin oma server-to-server-protokollan perusta.

**Toteutettu:**
- IRIS Frame Protocol
- Frame header
- Message types
- TLV-rakenne
- Payload encode/decode
- Message IDs
- Sequence numbers
- Protocol constants

**Tulos:** IRISillä oli oma määritelty protokollakerros palvelinten välistä kommunikaatiota varten.

## 4. S2S Lifecycle & Handshake

Rakennettiin S2S-yhteyksien elinkaari ja palvelinten välinen kättely.

**Toteutettu:**
- S2S TCP-yhteydet
- Connection lifecycle
- Connection states
- HELLO
- AUTH
- SERVER identity
- READY
- Heartbeat / PING / PONG
- S2S connection manager

**Tulos:** IRIS-palvelimet pystyivät muodostamaan ja ylläpitämään hallittuja S2S-yhteyksiä.

## 5. S2S Security Hardening

Tässä tehtiin se iso security/hardening-vaihe .

**Toteutettu:**
- Authentication validation
- Credential / identity binding
- Constant-time token comparison
- Frame validation
- Incoming / outgoing validation
- State validation
- Sequence protection
- ACK validation
- Deduplication
- Connection cleanup
- Invalid protocol state handling

**Tulos:** S2S-kerrokselle rakennettiin turvallinen ja
tilakoneeseen perustuva perusta ennen varsinaisen
verkko- ja viestireitityksen rakentamista.

## 6. Network State & Server Topology

S2S-yhteyksien päälle rakennettiin verkon tilanhallinta.

**Toteutettu:**
* Serverien identiteetit
* Remote server state
* Client state
* Server topology
* Parent / next-hop -reititys
* Remote client registry
* Useamman palvelimen ketjutus

Esimerkiksi:

```text
iris-03
   │
   ↓
iris-02
   │
   ↓
iris-01
```

**Tulos:** IRIS ymmärtää, missä serverissä verkon clientit ja muut serverit sijaitsevat.

## 7. Client Propagation

Seuraavaksi clientien tila alettiin välittää S2S-verkon yli.

**Toteutettu:**
* CLIENT propagation
* NICK propagation
* JOIN propagation
* PART propagation
* QUIT propagation
* Remote client identity
* Client state usean serverin ketjussa

**Tulos:** eri IRIS-palvelimet tuntevat koko verkon clientit.

## 8. Message Routing

Viimeisessä valmistuneessa vaiheessa rakennettiin varsinainen IRC-viestien reititys verkon läpi.

**Toteutettu:**
* Local → Local
* Local → Remote
* Remote → Local
* Remote → Remote
* /msg
* Channel PRIVMSG
* Next-hop routing
* Route loop -esto
* Remote/local client -erottelu
* Channel message routing

**Tulos:** eri IRIS-palvelimille liittyneet IRC-clientit voivat kommunikoida keskenään normaalin IRC tapaan.

## 9. Cross-Server IRC Functionality

IRIS toimii käyttäjän näkökulmasta yhtenä multi-server IRC-verkkona.

Jaettu ala-osioihin:

### 9.1. IRC CORE

IRC Core = yhden IRIS-palvelimen normaali IRC-toiminta.

**Toteutettu:**
*  Client-yhteydet ja rekisteröinti
*  NICK / USER / QUIT
*  JOIN / PART
*  Kanavat ja jäsenyydet
*  PRIVMSG ja NOTICE
*  Clientien ja kanavien hallinta
*  Event Bus IRC-tapahtumille

**Tulos:** 
* IRIS-palvelimella on toimiva IRC-ydin, joka mahdollistaa käyttäjien yhdistämisen palvelimelle, rekisteröitymisen, kanavien luomisen ja niille liittymisen sekä reaaliaikaisen viestinnän.
* IRC Core muodostaa perustan S2S-protokollalle ja hajautetulle IRIS-verkostolle.
* Käyttäjät voivat käyttää IRISiä tavallisilla IRC-asiakasohjelmilla.

### 9.2. S2S TRANSPORT

S2S Transport = miten IRIS-palvelimet kommunikoivat keskenään.

**Toteutettu:**
* TCP-pohjaiset S2S-yhteydet
* IRIS frame -protokolla
* HELLO / AUTH / SERVER / READY -kättely
* Sequence-numerot
* ACK
* Heartbeat / PING / PONG
* Framejen encode/decode
* S2S-yhteyksien hallinta

**Tulos:**
IRIS-palvelimet pystyvät muodostamaan keskenään tunnistetun ja hallitun TCP-yhteyden sekä välittämään protokollaviestit luotettavasti IRISin oman frame-rakenteen avulla.

### 9.3. CLIENT PROPAGATION

Client Propagation = miten yhden palvelimen clientit tunnetaan koko IRIS-verkossa.

**Toteutettu:**
* Clientin esittely muille palvelimille
* Clientin NICK-muutokset
* JOIN
* PART
* QUIT
* Client-identiteetin ja serverin välisen suhteen ylläpito
* Client-tilan välitys useamman palvelimen ketjussa

**Tulos:**
IRIS ylläpitää yhtenäistä client-tilaa koko palvelinverkossa.
Käyttäjät ja heidän tilamuutoksensa välittyvät palvelimelta toiselle myös useamman palvelimen ketjuissa.

### 9.4. MESSAGE ROUTING

Message Routing = miten viesti löytää oikean clientin tai kanavan koko IRIS-verkon läpi.
Message Routing päättää, minne IRC-viesti toimitetaan IRIS-verkossa.

**Toteutettu:**
* Local client → local client
* Remote client → local client
* Local client → remote client
* Remote client → remote client
* Yksityisviestit /msg
* Channel PRIVMSG
* Next-hop-reititys
* Viestin palautumisen estäminen samaan yhteyteen
* Remote clientien ja local clientien oikea erottelu
* Channel-viestien toimitus usean S2S-palvelimen yli

**Tulos:**
* IRIS reitittää yksityisviestit ja kanavaviestit oikeille vastaanottajille koko hajautetussa palvelinverkossa.
* Viestit kulkevat paikallisten ja etäpalvelimien välillä next-hop-reitityksellä, ja viestin palautuminen samaan yhteyteen estetään.
* Näin käyttäjät voivat viestiä keskenään riippumatta siitä, mihin IRIS-palvelimeen he ovat yhteydessä.

## 10. Channel State Sync 🟡

Channel State Sync tarkoittaa sitä, miten IRC-kanavien tila pidetään yhdenmukaisena koko IRIS-verkon välillä.

Tavoitteena on, että kaikki verkon palvelimet ylläpitävät oikeaa tietoa kanavista, niiden jäsenistä, asetuksista ja reitityksestä.

### 10.1. CHANNEL STATE

Channel State = kanavan perustila ja sen synkronointi palvelinten välillä.

Toteutettu ja toimivaksi varmistettu:
- Channel name 
- Initial CHANNEL_STATE sync 
- Reconnect sync 
- CLIENT state sync 
- Channel servers 
- Channel modes state 
- CHANnEL_STATE-validointi ja virheenkäsittely on testattu
- Channel ownership 
- Kolmen erillisen palvelimen välinen CHANNEL_STATE-synkronointi todellisilla TCP-yhteyksillä
- Kolmen palvelimen yhteisen kanavatilan vastaanotto
- Kolmen käyttäjän jäsenyyksien näkyminen kaikilla kolmella palvelimella

Lisäksi oikeilla IRC-clienteillä testatuu (eri servereillä ollessa)
- JOIN eri palvelimilla
- PART eri palvelimilla
- MSG eri palvelimilla
- QUIT eri palvelimilla
- NICK eri palvelimilla

Tulos:
- IRIS välittää kanavien perustilan ja clientien tilatiedot palvelinten välillä.
- Initial CHANNEL_STATE- ja reconnect-synkronointi toimivat.
- Palvelinjoukon, omistajuuden ja moodien muutosten kattava synkronointi vaatii vielä testausta.

### 10.2. CHANNEL MEMBERSHIP 🟡

Channel Membership = miten käyttäjien jäsenyydet välitetään ja ylläpidetään palvelinten välillä.

Toteutettu ja toimivaksi varmistettu:
- JOIN state
- PART state 
- Remote membership 
- Membership propagation 
- Remote-jäsenten näkyminen /NAMES-komennolla 
- Kolmen palvelimen välinen jäsenyyksien synkronointi
- PART-tapahtuman välittyminen kolmen palvelimen verkossa
- Jäsenen poistuminen kaikkien kolmen palvelimen kanavatilasta

Tulos:
- IRIS välittää JOIN- ja PART-tapahtumat palvelinten välillä.
- Remote-jäsenyydet näkyvät verkon muilla palvelimilla.g
- Jäsenen poistumisen ja tyhjentyneen kanavan siivoamisen reunatapaukset vaativat vielä testausta.

### 10.3. CHANNEL LIFECYCLE

Channel Lifecycle määrittää, miten kanavat syntyvät, löytyvät, synkronoituvat ja poistuvat IRIS-verkosta.

**Toteutettu ja toimivaksi varmistettu:**
- Local channel creation
- Remote channel creation CHANNEL_STATE-vastaanotossa
- Channel discovery reconnect recovery -tilanteessa
- Reconnect recovery palauttaa olemassa olevan `#test`-kanavan iris-02-palvelimen NetworkManageriin.
- QUIT – Viimeisen paikallisen jäsenen poistumisen jälkeinen kanavan poisto.
- CHANNEL_REMOVE – Kanavan poistamisen välitys ja välittäjän autentikointi.
- S2S disconnect – Etäasiakkaiden poistaminen ja tyhjentyneen kanavan siivous.
- A–B–C TCP E2E – Kolmen palvelimen todellinen TCP-integraatiotesti.
- Reconnect recovery – Kanavatilan automaattinen palautuminen uudelleenyhdistämisen jälkeen ilman manuaalista resynkronointia.

**Avoin työ:**
- Kanavan poistumisen testaaminen koko verkosta.
- Tyhjentyneen kanavan poistamisen varmistaminen kaikilla palvelimilla.

**Tulos:**
- IRIS pystyy luomaan paikallisia kanavia ja vastaanottamaan etäkanavia.
- Kanavien löytyminen ja tilan palautuminen reconnect recovery -tilanteessa on testattu.
- QUIT-, CHANNEL_REMOVE- ja S2S disconnect -toiminnot on toteutettu ja testattu.
- Koko verkon kanavan poistumisen kattava testaus on vielä kesken.

### 10.4. CHANNEL MODES 🟡

Channel Modes = kanavan asetusten, käyttöoikeuksien ja viestirajoitusten hallinta sekä niiden välittäminen palvelinten välillä.

Toteutettu:

S2S-protokolla ja viestinkäsittely:
- MODE S2S -viestirakenne
- MODE encode/decode TLV-muodossa
- MODE-viestityypin rekisteröinti protokollaan
- MODE-vastaanottokäsittelijä
- MODE-tapahtuman lähetys S2S-managerista
- MODE-propagointi muille palvelimille kooditasolla
- Message ID:n säilyttäminen edelleen välitettäessä
Identiteetti ja oikeudet:
- Remote-clientin identiteetin ja kanavajäsenyyden tarkistukset
- Operaattorioikeuden tarkistus vastaanotossa
- Paikallisten käyttäjien ilmoittaminen remote MODE-muutoksista
Moodien käsittely:
- +i – käsittely vastaanotossa
- +o – käsittely vastaanotossa
- +v – käsittely vastaanotossa
- +m – käsittely vastaanotossa
- +n – käsittely vastaanotossa
- +t – käsittely vastaanotossa
- Paikallinen +m-viestirajoitus
- S2S-reitityksen +m-viestirajoitus
- Paikallinen +n-jäsenyystarkistus
- S2S-reitityksen +n-jäsenyystarkistus
- Moodikohtainen käsittely: i, k, l, m, n, o, t, v

Toiminnallisesti varmistettu:
- +t – topicin muuttamisen oikeusrajoitus
- +k – kanavasalasanan toiminta
- +l – käyttäjämäärän rajoitus

Tulos:
- MODE-viestien S2S-rakenne, lähetys, vastaanotto ja edelleenreititys on toteutettu.
- Keskeisten moodien käsittely ja käyttöoikeustarkistukset ovat olemassa.
- Moodien kattava toiminnallinen testaus, synkronointi ja reunatapaukset vaativat vielä varmistamista.

### 10.5. CHANNEL TOPIC

Channel Topic = kanavan näkyvän aiheen tai kuvauksen hallinta ja välittäminen palvelinten välillä.

Toteutettu:
- TOPIC-viestin oma S2S-tyyppi (0x19)
- TOPIC-viestin encode/decode TLV-rakenteella
- TOPICin lähetys palvelimelta toiselle
- Vastaanottavan palvelimen topic-tilan päivitys
- TOPICin edelleen välitys muihin palvelimiin
- Paikallisten käyttäjien ilmoittaminen muutoksesta
- +t-oikeuksien tarkistus
- Tyhjän topicin käsittely eli topicin poistaminen
- ACK-seuranta
- TOPIC-muutosten monipalvelinsynkronointi.
- Remote TOPIC -päivitysten käsittely.
- TOPIC-oikeuksien validointi eri palvelimilla.
- TOPIC-tilan palautuminen CHANNEL_STATE-synkronoinnissa.

Tulos:
- TOPIC-tila välittyy palvelinten välillä.
- Topic-muutokset päivittyvät vastaanottaville palvelimille ja näkyvät paikallisille käyttäjille.
- Topicin asettaminen, oikeuksien tarkistus, muuttaminen ja poistaminen on toteutettu.

### 10.6. CHANNEL ROUTING STATE 

Channel Routing State tarkoittaa tietoa siitä, millä palvelimilla kanava ja sen jäsenet sijaitsevat. Tätä tietoa käytetään kanavaliikenteen reitittämiseen oikeille palvelimille.

**Toteutettu:**
- Kanavatilan ylläpito.
- Etäpalvelinten jäsenyyksien seuranta.
- Kanavaviestien reititys palvelinten välillä.
- S2S MESSAGE -välitys.
- PART-tapahtumien välitys monipalvelinverkossa.
- PART-kehyksen edelleenreititys keskimmäiseltä palvelimelta molemmille naapureille.
- Vastaanottavien palvelinten ACK-kuittaukset.
- Reititystilan päivitys palvelimen kadotessa.
- Vanhentuneiden kanava- ja jäsenyystietojen käsittely yhteyskatkossa.
- Reititystilan yhdenmukaisuuden palauttaminen reconnect-tilanteissa.
- Osittaisten yhteyskatkojen vaikutusten käsittely kanavareitityksessä.
- Reititystilan palautumisen E2E-testaus monipalvelinverkossa.
- ACK-timeoutin tunnistaminen ja yhteyden sulkeminen.
- TCP-yhteyden uudelleenmuodostaminen.
- Kanavatilan automaattinen uudelleensynkronointi ACK-timeoutin jälkeisessä reconnectissa. Testattu kolmen palvelimen TCP-integraatiotestillä.

**Tulos:**
IRIS pystyy välittämään kanavaliikennettä palvelinten välillä ja käyttämään etäjäsenyyksiä sekä kanavatietoja reitityksen perustana. Myös yhteyskatkoista ja reconnect-tilanteista palautuminen on testattu.

### 10.7 CHANNEL MEMBERSHIP – KICK 

- KICK-komennon S2S-välitys.
- Remote-clientin poistaminen kaikkien palvelimien verkkokanavatilasta.
- KICK-oikeuksien tarkistus – paikallinen ja remote-käsittely.
- KICK-välitys kolmen palvelimen TCP-verkossa (A → B → C).
- KICK-tilanteen vaikutus kanavan jäsenyyteen ja tilan synkronointiin.
- KICK-ilmoituksen välitys kohdepalvelimen paikalliselle käyttäjälle.
-  Duplikaattien jäsenyysmuutosten esto.

## 11. S2S Reliability

S2S Reliability tarkoittaa sitä, miten IRIS-palvelinten välinen verkkoyhteys ja viestinvälitys toimivat virhe-, katkos- ja palautumistilanteissa.

Keskeinen tavoite on varmistaa, että S2S-yhteydet, viestiliikenne ja palvelinten välinen reititys toimivat luotettavasti myös poikkeustilanteissa.

Toteutettu:
- Message validation
- Frame validation
- Message deduplication
- ACK handling
- Connection state validation
- Connection cleanup
- Sequence number handling (perustoiminta)

Tulos:
- IRISin S2S-yhteyksien ja viestinvälityksen virhetilanteiden hallinta varmistetaan järjestelmällisesti.
- Yhteyskatkot eivät saa jättää verkkoon virheellisiä tai vanhentuneita reititystietoja.
- Palvelinten välisten yhteyksien tulee palautua hallitusti katkosten jälkeen.
- Netsplit- ja osittaisten yhteyskatkojen käsittely varmistetaan usean palvelimen testeillä.

## 12. Authentication & Authorization 🟡

### 12.1 S2S Security 
Kestääkö IRIS myös oikean hajautetun IRC-verkon häiriöitä ja hyökkäystilanteita

Toteutettu:
-  Keskitetty palvelinoikeuksien tarkistus.
-  introduce-operaatioiden valtuutus.
-  route-operaatioiden valtuutus.
-  sync-operaatioiden valtuutus.
-  Kokonaisvaltainen S2S frame-type authorization -kattavuus on nyt todennettu
-  Luvattomien palvelinoperaatioiden hylkääminen.

Tulos:
- IRIS-IRC:n S2S-palvelinoikeuksien keskitetty valtuutus on toteutettu.
- introduce-, route- ja sync-operaatiot tarkistetaan palvelimen luottamustietojen ja paikallisten verkkopolitiikkojen perusteella.
- Luvattomat operaatiot hylätään.
- aktiivisen palvelinluottamuksen peruutus ja yhteyden purkaminen on testattu.

Tämä ei vielä yksin osoita koko hajautetun IRC-verkon kestävyyttä kaikkia verkkohäiriöitä ja hyökkäystilanteita vastaan; siihen tarvitaan myös erillinen integraatio- ja häiriönsietotestaus.

### 12.2 IRC Client Authentication 🔴

Toteutettu
1. Palvelinten tunnistaminen ja autentikointi
- Palvelinten HELLO-tunnistus
- AUTH-autentikointi
- Molemminpuolinen palvelinautentikointi
-  TrustRegistry eli luottamusrekisteri
- Tuntemattomien palvelinten tunnistaminen ja hylkääminen
- Virheellisen autentikoinnin hylkääminen
-  Palvelimen CONNECT-oikeuden tarkistus
- Palvelinidentiteetin validointi (serverId ja serverName)

2. Yhteyden muodostaminen ja hallinta
- SERVER-tietojen välitys
- READY-vaiheen valtuutustarkistus
- CONNECTED-tilaan siirtyminen
- Verkkotopologian rekisteröinti
-  PING/PONG-heartbeat
-  Kahden palvelimen välinen S2S-yhteys

3. Tapahtumien välitys
- JOIN-tapahtumien välitys
- IRC-viestien välitys
-  Palvelinten esittely ja edelleen välitys
-  Introduce-oikeuden tarkistus palvelimen esittelyssä

4. Valtuutus ja tietoturva
- Sisään tulevan liikenteen keskitetty valtuutus (authorizeAction)
- Lähtevän liikenteen valtuutus (authorizeOutbound)
- Lähtevän liikenteen introduce-, route- ja sync-policy-tarkistukset
- Luottamuksen peruuttaminen TrustRegistryssä
- Palvelinten roolipohjaisen valtuutuksen peruslogiikka
- Sisään tulevan ROUTE- ja SYNC-liikenteen valtuutustarkistukset
- Lähtevän ROUTE- ja SYNC-liikenteen valtuutustarkistukset
-  Kielletyn liikenteen estäminen ennen lähetystä tai käsittelyä

5. Valtuutuksen kattavuus ja testaus
-  Route- ja sync-valtuutuksen peruslogiikan testaus
- Kaikkien kahdeksan ROUTE-kehystyypin sisään tulevan valtuutuksen testaus
-  Molempien SYNC-kehystyyppien sisään tulevan valtuutuksen testaus
-  Kaikkien kahdeksan ROUTE-kehystyypin lähtevän valtuutuksen testaus
-  Molempien SYNC-kehystyyppien lähtevän valtuutuksen testaus
-  Kiellettyjen lähtevien kehysten lähetyksen estäminen
-  TrustRegistry-luottamuksen peruuttamisen vaikutuksen testaus
-  Peruutetun palvelimen ROUTE- ja SYNC-valtuutuksen hylkääminen
-  Epäonnistuneen lähetyksen ACK-seurannan siivoaminen
-  Aktiivisen S2S-yhteyden socketin sulkemisen toiminnan testaus
-  Lopullinen S2S-valtuutuksen integraatiotesti: 47/47 hyväksytty

6. Aktiivisen yhteyden oikeuksien peruuttaminen
-  TrustRegistry-luottamuksen peruuttamisen kytkeminen aktiivisten yhteyksien sulkemiseen tuotantotason toiminnassa
- Managerin kautta tehtävän luottamuksen peruuttamisen testaaminen oikealla aktiivisella S2S-yhteydellä
- Route-oikeuden poistamisen vaikutuksen testaaminen aktiivisessa yhteydessä
- Sync-oikeuden poistamisen vaikutuksen testaaminen aktiivisessa yhteydessä
- Oikeuksien poistamisen vaikutuksen varmistaminen kaikissa reititys- ja synkronointitoiminnoissa
