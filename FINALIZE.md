# IRIS-IRC

## Status selitykset

- 🟢 **Varmistettu** – Toteutus ja sitä koskeva testaus on suoritettu hyväksytysti.
- 🟡 **Työn alla** – Toteutus on olemassa osittain tai kokonaisuus vaatii vielä lisävalidointia.
- 🔴 **Puuttu / ei toimi** – Toteutus puuttuu tai sitä ei ole vielä todennettu.

## 1. Channel State Sync

- 🟢 **Channel membership** – Kolmen palvelimen jäsenyyssynkronointi testattu oikeilla TCP-yhteyksillä.
- 🟢 **CHANNEL_STATE-resynkronointi** – Kolmen palvelimen synkronointi sekä ACK-timeoutin jälkeinen resynkronointi testattu.
- 🟢 **CHANNEL_STATE atomisuus** – Osittaisen tilapäivityksen estäminen ja rollback testattu. Alkuperäisen Channel-olion sekä sen keskeisen tilan palautuminen varmennettu.
- 🟢 **JOIN-välitys** – JOIN-välitys, jäsenyyksien rekisteröinti ja välitys seuraaville palvelimille testattu.
- 🟢 **PART-välitys** – PART välittyy iris-01 → iris-02 → iris-03. Kolmen palvelimen TCP-integraatiotesti läpäisty.
- 🟢 **QUIT-välitys** – Kolmen palvelimen TCP-integraatiotesti läpäisty. Asiakkaan poistuminen kaikista kanavista ja asiakasrekistereistä varmennettu.
- 🟢 **JOIN-identiteetin validointi** – Lähettävän palvelimen identiteetti, asiakkaan alkuperä ja yhteyssidonnaisuus validoidaan. JOIN Handler Validation -testit läpäisty.
- 🟡 **Channel lifecycle** – Tyhjän kanavan tilapäivitys toteutettu. Kanavan poistumisen ja poiston levityksen kattava testaus puuttuu.
- 🟡 **KICK** – S2S-välityksen ja monipalvelinkäyttäytymisen tarkistus puuttuu. TEsti ei mene multi server vielä läpi!

- 🟡 **TOPIC** – S2S-käsittely toteutettu. Kattava monipalvelintestaus puuttuu.
- 🟡 **Channel MODE** – Voice-mode-testit olemassa. Kaikkien MODE-toimintojen ja oikeustarkistusten kattava testaus puuttuu.

## 2. S2S Reliability

- 🟢 **ACK:n lähetys ja vastaanotto** – ACK-kehysten käsittely toteutettu ja testattu.
- 🟢 **ACK-timeout** – Timeout sulkee yhteyden, kun kuittausta ei saada. Testit 2/2 PASS.
- 🟢 **ACK-timeoutin TCP-integraatio** – Kolmen prosessin oikea TCP-integraatiotesti läpäisty.
- 🟢 **Reconnect** – Yhteyden uudelleenmuodostus ja palautuminen testattu.
- 🟢 **Channel state recovery** – CHANNEL_STATE palautuu kaikille kolmelle palvelimelle reconnectin jälkeen.
- 🟢 **NetworkState** – Reconnect- ja tilapäivitysongelmat korjattu. Testit 14/14 PASS.
- 🟢 **Server propagation** – Palvelinpropagoinnin testit 6/6 PASS.
- 🟢 **Reititys katkenneessa yhteydessä** – Reititys käyttää aktiivisia yhteyksiä. Korjaus testattu.
- 🟡 **ACK-viestien uudelleenlähetys** – Automaattista uudelleenlähetystä ei ole vielä osoitettu. Nykyinen palautuminen perustuu yhteyden sulkemiseen, reconnectiin ja tilan uudelleenlähetykseen.
- 🟡 **Viestien toimitustakuu** – ACK:n, deduplikoinnin ja uudelleenyritysten yhteinen toimintamalli tarvitsee kattavan todentamisen.
- 🟡 **Netsplit** – Yksittäisen yhteyden katkeaminen testattu. Osittaisten ja laajempien verkkokatkojen kattava testaus puuttuu.
- 🟡 **Sequence recovery** – Sequence-numeroinnin ja uudelleenyhteyden jälkeisten tilanteiden kattava validointi puuttuu.

## 3. Authentication & Authorization

- 🟢 **S2S Authentication** – HELLO/AUTH/SERVER/READY-kättely testattu.
- 🟢 **TrustRegistry** – Palvelinten luottamusrekisterin validointi mukana TCP-integraatiotestissä.
- 🟡 **S2S permission checks** – Palvelinoikeuksien kattavuus eri operaatioille tarkistettava.
- 🔴 **IRC Client Authentication** – IRC-asiakkaiden autentikoinnin kokonaisuus puuttuu tai on todentamatta.
- 🔴 **IRC Operator Authentication / OPER** – OPER-autentikointi ja sen turvallinen toteutus puuttuvat tai ovat todentamatta.
- 🟡 **User authorization** – Käyttäjien oikeuksien ja kanavakohtaisten oikeuksien kattava tarkistus puuttuu.
- 🟡 **Operator privileges** – Operator- ja voice-oikeuksien synkronoinnin sekä oikeuksien muutosten kattava testaus puuttuu.
- 🟡 **Server authorization** – Palvelinten oikeuksien ja verkon operaatioiden kattavuus tarkistettava.

## 4. Connection Security

- 🟢 **S2S-yhteyden autentikointi** – Nykyinen autentikointikättely ja TrustRegistry käytössä ja testattu.
- 🟡 **TLS** – Todellinen TLS-toteutus ja sen integraatiotestaus varmistettava.
- 🟡 **Sertifikaattien hallinta** – Sertifikaattien luonti, validointi, uusinta ja peruutus tarkistettava.
- 🔴 **Credential storage** – Turvallisen credential-säilytyksen kokonaisuus puuttuu tai on todentamatta.
- 🔴 **Key rotation** – Avainten hallittu kierrätys ja vanhojen avainten mitätöinti puuttuvat tai ovat todentamatta.
- 🟡 **Secure logging** – Varmistettava, etteivät salaisuudet, tokenit tai tunnistetiedot päädy lokeihin.
- 🟢 **Connection lifecycle** – Yhteyden sulkeminen, reconnect ja siivous testattu.
