# IRIS-IRC – Final Development Roadmap

## 1. Channel State Sync 🟡

Channel State Sync varmistaa, että IRC-kanavien tila, jäsenyydet, asetukset ja elinkaari pysyvät yhdenmukaisina koko IRIS-verkossa.

### 1.2 Channel Lifecycle 🟡

Varmistettava automaattinen tyhjän kanavan poistaminen ja poiston levittäminen koko verkkoon.

- 🟡 QUIT – Viimeisen paikallisen jäsenen poistumisen jälkeinen kanavan poisto.
- 🟡 S2S disconnect – Etäasiakkaiden poistamisen jälkeinen tyhjän kanavan siivous.
- 🟡 CHANNEL_REMOVE – Kanavan poistamisen välitys kaikille palvelimille.
- 🟡 A–B–C TCP E2E – Kolmen palvelimen todellinen TCP-integraatiotesti.
- 🟡 Reconnect recovery – Kanavan poistumisen jälkeisen tilan oikeellisuus uudelleenyhdistämisessä.

### 1.3 KICK 🟡

- 🟡 KICK-komennon S2S-välitys.
- 🟡 Remote-clientin poistaminen kaikilta palvelimilta.
- 🟡 KICK-oikeuksien tarkistus paikallisessa ja remote-käsittelyssä.
- 🟡 KICK-välitys kolmen palvelimen TCP-verkossa.
- 🟡 KICK-tilanteen vaikutus kanavan elinkaareen.

**Huomio:** Nykyinen KICK-testi ei vielä läpäise monipalvelinympäristössä testiä

### 1.4 TOPIC 🟡

- 🟡 TOPIC-muutosten monipalvelinsynkronointi.
- 🟡 Remote TOPIC -päivitysten käsittely.
- 🟡 TOPIC-oikeuksien validointi eri palvelimilla.
- 🟡 TOPIC-tilan palautuminen CHANNEL_STATE-synkronoinnissa.

### 1.5 Channel Modes 🟡

- 🟡 +m – Moderated channel.
- 🟡 +n – No external messages.
- 🟡 +v – Voice.
- 🟡 Kaikkien käytössä olevien moodien CHANNEL_STATE-synkronointi.
- 🟡 MODE-muutosten reconnect-synkronointi.
- 🟡 MODE-toimintojen monipalvelintestaus.
- 🟡 Useiden kanavien samanaikainen MODE-synkronointi.
- 🟡 Virheellisten moodikirjainten ja parametrien käsittely.

**MODE-oikeuksien reunatapaukset:**

- 🟡 Operaattori poistaa omat oikeutensa.
- 🟡 Oikeuksien antaminen kanavan ulkopuoliselle käyttäjälle.
- 🟡 Tavallisen käyttäjän MODE-muutosyritys.
- 🟡 Tuntemattomat moodikirjaimet.
- 🟡 Virheelliset MODE-parametrit.
- 🟡 Remote-operaattorin oikeuksien tarkistus.

### 1.6 Channel Routing State 🟡

- 🟡 Palvelimen katoamisen jälkeinen reititystilan päivitys.
- 🟡 Vanhentuneiden kanava- ja jäsenyystietojen poistaminen.
- 🟡 Reititystilan yhdenmukaisuus reconnect-tilanteissa.
- 🟡 Osittaisten yhteyskatkojen vaikutus kanavareititykseen.
- 🟡 Monipalvelinverkon reititystilan palautumisen E2E-testaus.

---

## 2. S2S Reliability 🟡

S2S Reliability varmistaa palvelinten välisen viestinvälityksen luotettavuuden normaali- ja virhetilanteissa.

### 2.1 ACK & Message Delivery

- 🟢 ACK-kehysten lähetys ja vastaanotto.
- 🟢 ACK-timeout ja yhteyden sulkeminen.
- 🟢 ACK-timeoutin kolmen prosessin TCP-integraatiotesti.
- 🟡 ACK-viestien automaattinen uudelleenlähetys.
- 🟡 Viestien toimitustakuun kattava validointi.
- 🟡 ACK-, deduplikointi- ja retry-mekanismien yhteistoiminta.

### 2.2 Message Deduplication & Replay Protection

- 🟢 MessageId-pohjainen duplikaattien tunnistus on toteutettu.
- 🟡 Deduplikoinnin toiminta reconnect-tilanteissa.
- 🟡 Viestitunnistehistorian rajauksen ja elinkaaren validointi.
- 🟡 Replay-hyökkäysten eston kattava todentaminen.
- 🟡 Saman viestin uudelleenlähetyksen ja uuden viestin erottaminen.

### 2.3 Sequence Recovery

- 🟡 Virheellisten ja vanhentuneiden sequence number -arvojen käsittely.
- 🟡 Sequence-numeroiden jatkuvuus reconnect-tilanteissa.
- 🟡 Puuttuvien sekvenssien tunnistaminen.
- 🟡 Odottamattomien sekvenssien käsittely.
- 🟡 Sequence recovery -integraatiotestaus.

### 2.4 Connection Failure & Recovery

- 🟢 Reconnect ja yhteyden palautuminen.
- 🟢 CHANNEL_STATE recovery kolmella palvelimella.
- 🟢 NetworkState reconnect-korjaukset.
- 🟢 Server propagation -testit.
- 🟢 Aktiivisten yhteyksien käyttäminen reitityksessä.
- 🟡 Viestin lähetyksen aikainen yhteyskatko.
- 🟡 Vanhentuneiden reittitietojen poistaminen.
- 🟡 Samanaikaisten S2S-yhteyskatkojen käsittely.
- 🟡 Osittaisten verkkokatkojen jälkeinen palautuminen.
- 🟡 Netsplit-tilanteiden hallinta.
- 🟡 Ristiriitaisen verkkotilan tunnistaminen ja ratkaiseminen.
- 🟡 Viestien silmukkareitityksen eston kattava validointi.

### 2.5 Protocol & Frame Validation

- 🟡 Virheellisten ja puutteellisten kehysten käsittely.
- 🟡 Odottamattomien viestien käsittely eri yhteystiloissa.
- 🟡 Pakettien kokorajojen valvonta.
- 🟡 Kaikkien S2S-pakettien alkuperän validointi.
- 🟡 Kaikkien frame-tyyppien syötevalidoinnin kattavuus.
- 🟡 ID-törmäysten käsittely ja validointi.

---

## 3. Authentication & Authorization 🟡


### 3.2 S2S Authorization 🟡

- 🟡 Keskitetty palvelinoikeuksien tarkistus.
- 🟡 introduce-operaatioiden valtuutus.
- 🟡 route-operaatioiden valtuutus.
- 🟡 sync-operaatioiden valtuutus.
- 🟡 Jokaisen S2S-kehystyypin lähettäjän ja oikeuksien validointi.
- 🟡 Luvattomien palvelinoperaatioiden hylkääminen.

### 3.3 IRC Client Authentication 🔴

- 🔴 IRC PASS -komennon käsittely.
- 🔴 Käyttäjän tunnistautumistilan hallinta.
- 🔴 Salasanojen turvallinen tallennus ja vertailu.
- 🔴 Virheellisten tunnistetietojen hylkääminen.
- 🔴 Rekisteröitymisen ja tunnistautumisen oikea järjestys.
- 🔴 Tunnistautumisen virhetilanteiden käsittely.
- 🔴 IRC-client-yhteensopivuuden testaus.
- 🔴 Mahdollinen SASL-tuki erillisenä laajennuksena.

### 3.4 IRC Operator Authentication (OPER) 🔴

- 🔴 OPER-komennon toteutus.
- 🔴 Operaattoritunnistetietojen hallinta.
- 🔴 Operaattoriksi tunnistautuminen.
- 🔴 Virheellisten operaattoritunnusten hylkääminen.
- 🔴 Operaattorioikeuksien myöntäminen ja poistaminen.
- 🔴 Operaattorioikeuksien tarkistus komentojen yhteydessä.

### 3.5 User & Channel Authorization 🟡

- 🟡 IRC-käyttäjien yleisten oikeuksien tarkistus.
- 🟢 IRC operator -oikeuksien tarkistus.
- 🟢 Channel operator -oikeuksien tarkistus.
- 🟢 Voice-oikeuksien tarkistus.
- 🟡 Channel MODE -muutosten oikeuksien kattava tarkistus.
- 🟢 TOPIC-muutosten käyttöoikeudet.
- 🟡 Remote-clientien oikeuksien tarkistus.
- 🟡 Remote operator -oikeuksien yhdenmukaisuus.
- 🟡 Luvattomien toimintojen hylkääminen monipalvelinympäristössä.

---

## 4. Connection Security 🟡

### 4.1 TLS

- 🟡 IRC-clientien TLS-yhteydet.
- 🟡 S2S-yhteyksien TLS-suojaus.
- 🟡 TLS-vaatimusten tarkistus yhteyden muodostuksessa.
- 🟡 Sertifikaattien validointi.
- 🟡 Suojaamattomien yhteyksien käytännöt.

### 4.2 Certificate Management

- 🟡 Sertifikaattien luonti.
- 🟡 Sertifikaattien uusinta.
- 🟡 Sertifikaattien peruutus.
- 🟡 Sertifikaattien elinkaaren hallinta.
- 🟡 Virheellisten ja vanhentuneiden sertifikaattien hylkääminen.

### 4.3 Credential & Key Management

- 🔴 Keskitetty credential management.
- 🔴 Salaisuuksien turvallinen pysyvä tallennus.
- 🔴 Key rotation.
- 🔴 Vanhojen avainten mitätöinti.
- 🔴 Nonce- ja istuntokohtainen tunnistus erillisenä mekanismina.
- 🟡 Tunnistetietojen turvallinen käsittely yhteyksissä.

### 4.4 Connection Protection & Logging

- 🟡 Yhteysmäärien rajoitukset.
- 🟡 Tunnistautumisyritysten rajoittaminen.
- 🟡 Secure logging -tarkistus.
- 🟡 Salaisuuksien, tokenien ja tunnistetietojen poistaminen lokeista.
- 🟢 Connection lifecycle – Yhteyden sulkeminen, reconnect ja resurssien siivous testattu.

---

## 5. CTCP ACTION (/me) 🟡

CTCP ACTION mahdollistaa IRC-clientin `/me`-toiminnon, jolla käyttäjä lähettää toimintaa kuvaavan viestin tavallisen tekstiviestin sijaan.

### 5.1 Implementation & Validation

- 🟡 CTCP ACTION yksityisviestinä.
- 🟡 CTCP ACTION kanavaviestinä.
- 🟡 Tyhjän ACTION-viestin käsittely.
- 🟡 CTCP-ohjausmerkkien validointi ja käsittely.
- 🟡 ACTION-viestien oikea välitys S2S-verkon kautta.
- 🟡 Tavallisen PRIVMSG-toiminnan säilyminen.
- 🟡 CTCP ACTION -toiminnan yhteensopivuustestaus IRC-clientien kanssa.

---

## 6. Final Validation & Release Readiness 🟡

Ennen IRIS-IRC:n julkaisukelpoisuuden arviointia suoritetaan vielä kokonaisuuden kattava validointi.

### 6.1 Integration Testing

- 🟡 Kahden palvelimen TCP-integraatiotestit.
- 🟡 Kolmen palvelimen A–B–C TCP E2E -testit.
- 🟡 Kanavien elinkaaren ja jäsenyyksien päästä päähän -testit.
- 🟡 KICK-, TOPIC- ja MODE-monipalvelintestit.
- 🟡 Reconnect- ja recovery-testit.
- 🟡 Netsplit- ja osittaisten yhteyskatkojen testit.

### 6.2 Security Validation

- 🟡 IRC-client authentication -validointi.
- 🟡 OPER-autentikoinnin validointi.
- 🟡 S2S-oikeuksien kattavuuden validointi.
- 🟡 TLS- ja sertifikaattitestit.
- 🟡 Credential- ja key management -validointi.
- 🟡 Syötevalidoinnin ja protokollakehysten turvallisuustestit.

### 6.3 Release Acceptance

- 🟡 Kaikkien kriittisten integraatiotestien läpäisy.
- 🟡 Regressiotestien läpäisy.
- 🟡 Monipalvelinverkon toiminnan hyväksyntä.
- 🟡 Dokumentaation ja tunnettujen rajoitteiden viimeistely.
