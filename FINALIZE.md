# IRIS-IRC – Final Development Roadmap

## 10. Channel State Sync 

### 10.3 Channel Lifecycle 🟡

- 🟡 QUIT – Viimeisen paikallisen jäsenen poistumisen jälkeinen kanavan poisto.
- 🟡 S2S disconnect – Etäasiakkaiden poistamisen jälkeinen tyhjän kanavan siivous.
- 🟡 CHANNEL_REMOVE – Kanavan poistamisen välitys kaikille palvelimille.
- 🟡 A–B–C TCP E2E – Kolmen palvelimen todellinen TCP-integraatiotesti.
- 🟡 Reconnect recovery – Kanavan poistumisen jälkeisen tilan oikeellisuus uudelleenyhdistämisessä.

### 10.2 CHANNEL MEMBERSHIP - KICK 🟡

- 🟡 KICK-komennon S2S-välitys.
- 🟡 Remote-clientin poistaminen kaikilta palvelimilta.
- 🟡 KICK-oikeuksien tarkistus paikallisessa ja remote-käsittelyssä.
- 🟡 KICK-välitys kolmen palvelimen TCP-verkossa.
- 🟡 KICK-tilanteen vaikutus kanavan elinkaareen.

**Huomio:** Nykyinen KICK-testi ei vielä läpäise monipalvelinympäristössä testiä

### 10.5 TOPIC 🟡

- 🟡 TOPIC-muutosten monipalvelinsynkronointi.
- 🟡 Remote TOPIC -päivitysten käsittely.
- 🟡 TOPIC-oikeuksien validointi eri palvelimilla.
- 🟡 TOPIC-tilan palautuminen CHANNEL_STATE-synkronoinnissa.

### 10.4 Channel Modes 🟡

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

### 10.6 Channel Routing State 🟡

- 🟡 Palvelimen katoamisen jälkeinen reititystilan päivitys.
- 🟡 Vanhentuneiden kanava- ja jäsenyystietojen poistaminen.
- 🟡 Reititystilan yhdenmukaisuus reconnect-tilanteissa.
- 🟡 Osittaisten yhteyskatkojen vaikutus kanavareititykseen.
- 🟡 Monipalvelinverkon reititystilan palautumisen E2E-testaus.

---

## 2. S2S Reliability 🟡

S2S Reliability varmistaa palvelinten välisen viestinvälityksen luotettavuuden normaali- ja virhetilanteissa.

### 11.1 ACK & Message Delivery

- 🟢 ACK-kehysten lähetys ja vastaanotto.
- 🟢 ACK-timeout ja yhteyden sulkeminen.
- 🟢 ACK-timeoutin kolmen prosessin TCP-integraatiotesti.
- 🟡 ACK-viestien automaattinen uudelleenlähetys.
- 🟡 Viestien toimitustakuun kattava validointi.
- 🟡 ACK-, deduplikointi- ja retry-mekanismien yhteistoiminta.

### 11.2 Message Deduplication & Replay Protection

- 🟢 MessageId-pohjainen duplikaattien tunnistus on toteutettu.
- 🟡 Deduplikoinnin toiminta reconnect-tilanteissa.
- 🟡 Viestitunnistehistorian rajauksen ja elinkaaren validointi.
- 🟡 Replay-hyökkäysten eston kattava todentaminen.
- 🟡 Saman viestin uudelleenlähetyksen ja uuden viestin erottaminen.

### 11.3 Sequence Recovery

- 🟡 Virheellisten ja vanhentuneiden sequence number -arvojen käsittely.
- 🟡 Sequence-numeroiden jatkuvuus reconnect-tilanteissa.
- 🟡 Puuttuvien sekvenssien tunnistaminen.
- 🟡 Odottamattomien sekvenssien käsittely.
- 🟡 Sequence recovery -integraatiotestaus.

### 11.4 Connection Failure & Recovery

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

### 11.5 Protocol & Frame Validation

- 🟡 Virheellisten ja puutteellisten kehysten käsittely.
- 🟡 Odottamattomien viestien käsittely eri yhteystiloissa.
- 🟡 Pakettien kokorajojen valvonta.
- 🟡 Kaikkien S2S-pakettien alkuperän validointi.
- 🟡 Kaikkien frame-tyyppien syötevalidoinnin kattavuus.
- 🟡 ID-törmäysten käsittely ja validointi.

---

## 12 Authentication & Authorization 

### 3.3 IRC Client Authentication 🔴

- 🔴 IRC PASS / IRIS AUTH -komentojen käsittely.
- 🔴 Käyttäjätilien hallinta.
- 🔴 Salasanojen turvallinen tallennus.
- 🔴 Tunnistautumistilan hallinta.
- 🔴 Rekisteröitymisen ja tunnistautumisen oikea järjestys.
- 🔴 Virheellisten tunnistetietojen hylkääminen.
- 🔴 Vieraskäytön palvelinasetukset.
- 🔴 Tavallisten IRC-clienttien yhteensopivuustestit.
- 🔴 IRIS Authentication Protocol -testit.

                    IRC CLIENT CONNECT
                            |
                       NICK + USER
                            |
                 +----------+----------+
                 |                     |
           Tavallinen client     IRIS-yhteensopiva
                 |                     |
              GUEST               AUTH LOGIN
                 |                     |
                 |                AUTHENTICATED
                 |                     |
                 +----------+----------+
                            |
                       REGISTERED
                            |
                       IRC NETWORK

 Vieraskäyttö	Sallittu
Käyttäjätilit	Valinnainen kirjautuminen
Tavallinen IRC-client	NICK + USER toimii kuten ennen
IRIS-yhteensopiva client	Voi tunnistautua omalla AUTH-protokollalla
Käyttäjätilien luonti	Palvelimen ylläpidon kautta
Tunnistautumisen pakottaminen	Palvelinasetuksella myöhemmin käyttöön otettavissa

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
