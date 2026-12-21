# UUDEN IRC-KOMENNON LISÄÄMINEN

## IRIS-IRC – Kehitysohje

Tämä dokumentti kuvaa työvaiheet, joita noudatetaan lisättäessä uusi IRC-komento IRIS-IRC-palvelinohjelmistoon.

Esimerkkinä käytetään KICK-komennon toteutusta. Se havainnollistaa, miten uusi komento:
- 1. integroidaan paikalliseen IRC-palvelimeen 
- 2. ja usean palvelimen S2S-verkkoon.

Kaikki tarvittavat ohjelmistokerrokset:

- Paikallinen komentokäsittely
- Komennon rekisteröinti ja reititys
- Asiakas- ja kanavatilan hallinta
- Tapahtumavälitys
- S2S-viestien koodaus ja dekoodaus
- S2S-kehystyyppien rekisteröinti
- Käyttöoikeuksien tarkistus
- Yhteystilan validointi
- ACK-kuittaukset ja duplikaattien tunnistus
- Monipalvelinverkon tapahtumien välitys

---

## 1. Arkkitehtuurin yleiskuva

Verkon tilaan vaikuttavan IRC-komennon käsittely etenee tyypillisesti seuraavasti:

```text
IRC-asiakas
    |
    v
Komennon jäsennys ja reititys
    |
    v
Paikallinen komentokäsittelijä
    |
    +---- Parametrien ja oikeuksien tarkistus
    |
    +---- Paikallisen tilan päivittäminen
    |
    +---- Tapahtuman muodostaminen
              |
              v
       S2S Manager Handler
              |
              v
       S2S-viestin koodaus
              |
              v
       ACK-seurattu lähetys
              |
              v
       Vastaanottava S2S-yhteys
              |
              v
       Käyttöoikeuksien ja tilan tarkistus
              |
              v
       S2S-vastaanottokäsittelijä
              |
              +---- Identiteettien validointi
              +---- Oikeuksien validointi
              +---- Verkkotilan päivittäminen
              +---- Paikallisten asiakkaiden ilmoittaminen
              +---- Tapahtuman välittäminen muille palvelimille
```

Paikallisesti käynnistetty komento ja toiselta palvelimelta vastaanotettu tapahtuma on käsiteltävä erillisinä toimintapolkuina.

Vastaanotettu S2S-tapahtuma ei saa käynnistää uudelleen samaa paikallista tapahtumavälitystä. Muuten seurauksena voi olla tapahtumien kiertäminen palvelimelta toiselle.

---

## 2. Paikallisen IRC-komennon toteutus

### 2.1 Luo komentokäsittelijä

Tiedostosijainti:

`src/commands/<komento>.js`

Esimerkki:

`src/commands/kick.js`

Komentokäsittelijän tehtävät:

- Tarkistaa komentoparametrit.
- Selvittää kohdekanava.
- Selvittää kohdeasiakas.
- Tarkistaa kanavajäsenyys.
- Tarkistaa tarvittavat käyttöoikeudet.
- Muodostaa IRC-protokollan mukaiset vastaukset.
- Lähettää komentoviesti kanavan paikallisille jäsenille.
- Päivittää kanavan jäsenyyden ja siihen liittyvät oikeudet.
- Muodostaa tarvittava tapahtuma S2S-välitystä varten.
- Huolehtia mahdollisesta kanavan elinkaaren hallinnasta.

KICK-komennossa muodostetaan seuraava tapahtuma:

```js
events.emit('channel:kicked', {
    client: target,
    kicker: client,
    channel,
    reason: kickReason
});
```

Tapahtuman tulee sisältää kaikki tiedot, joita S2S-kerros tarvitsee alkuperäisen toiminnon välittämiseen.

### 2.2 Rekisteröi komento

Tiedosto:

`src/commands/index.js`

Tuo komentokäsittelijä ja lisää se komentojen rekisteriin:

```js
// src/commands/index.js

const handleKick = require('./kick');

// Komentojen rekisteri
const commands = {
    // ...
    KICK: handleKick
};
```

### 2.3 Kytke komennon reititys

Tiedosto:

`src/commands/router.js`

Lisää komentokohtainen käsittelyhaara.

Välitä käsittelijälle kaikki tarvittavat riippuvuudet nykyisten komentojen käytäntöjen mukaisesti.

Varmista, että komentoparametrit käsitellään oikein:

- Kanavan nimi
- Kohteen nimimerkki
- Vapaamuotoinen syy eli trailing-parametri

### 2.4 Paikallisen komennon testaus

Testaa vähintään seuraavat tilanteet:

- Parametreja puuttuu.
- Kanavaa ei ole olemassa.
- Komennon suorittaja ei kuulu kanavaan.
- Suorittajalla ei ole tarvittavia oikeuksia.
- Kohdeasiakasta ei löydy.
- Kohdeasiakas ei kuulu kyseiseen kanavaan.
- Onnistunut komennon suoritus.
- Kanavan jäsenyys ja käyttöoikeudet päivittyvät oikein.

---

## 3. S2S-viestimuodon toteutus

### 3.1 Luo viestitiedosto

Tiedostosijainti:

`src/s2s/messages/<komento>.js`

Esimerkki:

`src/s2s/messages/kick.js`

Viestitiedoston vastuulla on:

- Määritellä viestin TLV-kentät.
- Koodata komentotiedot binääriseksi S2S-viestiksi.
- Dekoodata vastaanotettu viesti.
- Tarkistaa pakollisten kenttien olemassaolo.
- Hylätä virheelliset tai toistuvat kentät.
- Säilyttää viestin identiteetti ja tarvittavat metatiedot.

KICK tarvitsee seuraavat tiedot:

| Kenttä | Tarkoitus |
|---|---|
| `kickerClientId` | Komennon suorittajan asiakastunniste |
| `kickerServerId` | Suorittajan alkuperäinen palvelintunniste |
| `targetClientId` | Poistettavan asiakkaan tunniste |
| `targetServerId` | Kohteen alkuperäinen palvelintunniste |
| `channel` | Kohdekanava |
| `reason` | Poiston syy |

Käytä olemassa olevaa S2S-viestien koodaus- ja dekoodausrakennetta. Älä toteuta rinnakkaista binääristä viestimuotoa.

### 3.2 Testaa viestin koodaus ja dekoodaus

Testaa vähintään:

- Kaikkien kenttien säilyminen.
- Pakollisten kenttien validointi.
- Puuttuvien kenttien hylkääminen.
- Duplikaattikenttien hylkääminen.
- Viestin oikea kehystyyppi.
- Viestin tunnisteen ja sekvenssin oikeellisuus.

---

## 4. S2S-kehystyypin rekisteröinti

Tiedosto:

`src/s2s/protocol/frame/types.js`

Lisää komennolle oma yksilöllinen kehystyyppi.

KICK-esimerkki:

```js
KICK: 0x1A
```

Älä käytä jo varattua kehystunnistetta.

Tarkista myös, että kehystyyppi tunnetaan kaikissa sitä käyttävissä protokollakerroksissa.

---

## 5. S2S Manager -tapahtumakäsittelijä

### 5.1 Luo manager-käsittelijä

Tiedostosijainti:

`src/s2s/manager/handlers/<komento>.js`

Esimerkki:

`src/s2s/manager/handlers/kick.js`

Manager-käsittelijän tehtävät:

- Vastaanottaa paikallisen komentotapahtuman tiedot.
- Selvittää komentoon osallistuvien asiakkaiden tunnisteet.
- Selvittää asiakkaiden alkuperäiset palvelintunnisteet.
- Muodostaa S2S-viestin.
- Luoda viestille tunniste.
- Hakea yhteyden seuraava lähetyssekvenssi.
- Lähettää viesti kaikille aktiivisille S2S-yhteyksille.
- Käyttää ACK-seurattua lähetystä.

Jokaiselle yhteydelle muodostetaan oma viestitunniste ja lähetyssekvenssi nykyisen PART-välitysmallin mukaisesti.

### 5.2 Kytke tapahtuma

Tiedosto:

`src/s2s/manager/handlers/setupEvents.js`

Tuo uusi käsittelijä ja rekisteröi vastaava tapahtumakuuntelija.

Esimerkki:

```js
events.on(
    'channel:kicked',
    ({ client, kicker, channel, reason }) => {
        handleKick(
            manager,
            client,
            kicker,
            channel,
            reason
        );
    }
);
```

Tapahtuman tulee vastata paikallisen komentokäsittelijän muodostamaa tietorakennetta.

---

## 6. S2S-vastaanottokäsittelijä

### 6.1 Luo vastaanottava käsittelijä

Tiedostosijainti:

`src/s2s/connection/handlers/<komento>.js`

Esimerkki:

`src/s2s/connection/handlers/kick.js`

Vastaanottavan käsittelijän tehtävät:

1. Dekoodaa vastaanotettu S2S-viesti.
2. Tarkistaa manager- ja NetworkManager-riippuvuudet.
3. Tarkistaa vastaanottavan yhteyden palvelinidentiteetti.
4. Selvittää alkuperäinen komennon suorittaja.
5. Todentaa suorittajan alkuperä ja yhteysrelaatio.
6. Selvittää komennon kohde.
7. Tarkistaa kohteen identiteetti.
8. Selvittää kohdekanava.
9. Tarkistaa suorittajan kanavajäsenyys.
10. Tarkistaa suorittajan käyttöoikeudet.
11. Tarkistaa kohteen kanavajäsenyys.
12. Ilmoittaa tapahtumasta paikallisille asiakkaille.
13. Päivittää verkon kanavatilan.
14. Välittää alkuperäisen tapahtuman muille palvelimille.

### 6.2 Identiteetin ja oikeuksien validointi

S2S-viestin sisältämiin tunnisteisiin ei saa luottaa sellaisenaan.

Vastaanottavan palvelimen tulee varmistaa:

- Suorittaja on tunnettu verkon asiakas.
- Asiakkaan palvelintunniste vastaa viestin väittämää tunnistetta.
- Asiakas on rekisteröity vastaanottavan S2S-yhteyden kautta.
- Suorittajalla on tarvittavat kanavaoikeudet.
- Kohdeasiakas on olemassa.
- Kohde kuuluu kyseiseen kanavaan.

Virheellinen tai luvaton S2S-tapahtuma hylätään nykyisten protokollan virheenkäsittelykäytäntöjen mukaisesti.

### 6.3 Päivitä verkkotila

Käytä olemassa olevaa NetworkManager-rajapintaa.

Esimerkki:

```js
networkManager.removeClientFromChannel(
    channelName,
    target
);
```

Älä muuta verkkotilan sisäisiä tietorakenteita suoraan, jos niille on olemassa hallintarajapinta.

### 6.4 Välitä tapahtuma muille palvelimille

Vastaanotettu tapahtuma välitetään kaikille aktiivisille S2S-yhteyksille alkuperäistä yhteyttä lukuun ottamatta.

Välityksessä:

- Säilytä alkuperäinen `messageId`.
- Hae seuraava lähetyssekvenssi kohdeyhteydeltä.
- Käytä `sendTrackedFrame()`-toimintoa.
- Älä välitä viestiä takaisin sen alkuperäiselle lähettäjälle.

Vastaanotettu tapahtuma ei saa muodostaa uudelleen paikallista komentotapahtumaa.

---

## 7. Yhteysluokan rekisteröinti

Tiedosto:

`src/s2s/connection/connection.js`

Tuo uusi vastaanottava käsittelijä:

```js
const handleKick = require('./handlers/kick');
```

Lisää se kehysten käsittelijärekisteriin:

```js
[TYPES.KICK]: frame => handleKick(this, frame),
```

Tämän jälkeen yhteysluokka osaa ohjata kyseisen kehystyypin oikealle vastaanottokäsittelijälle.

---

## 8. ACK, deduplikointi ja valtuutus

### 8.1 ACK-vaativat kehykset

Tiedosto:

`src/s2s/connection/connection.js`

Lisää uusi kehystyyppi `ACK_REQUIRED_TYPES`-listaan.

Esimerkki:

```js
TYPES.KICK,
```

Näin onnistuneesti käsitelty viesti kuitataan ja duplikaatit tunnistetaan nykyisen mekanismin mukaisesti.

### 8.2 Kehysten toimintoluokittelu

Tiedosto:

`src/s2s/security/authorization/helpers/frame-actions.js`

Lisää uusi kehystyyppi oikeaan toimintoluokkaan.

KICK-esimerkki:

```js
[0x1A]: 'route'
```

### 8.3 ACK-lähetyksen toimintoluokittelu

Tiedosto:

`src/s2s/connection/ack-nowledgements/ack/sendTrackedFrame.js`

Tarkista myös tämän tiedoston mahdollinen paikallinen `FRAME_ACTIONS`-määritys.

Lisää sama kehystyyppi tarvittaessa:

```js
0x1A: 'route',
```

Keskitetyn ja paikallisen luokittelun tulee olla yhteneväisiä.

### 8.4 Yhteystilan validointi

Tiedosto:

`src/s2s/connection/allowed-states.js.js`

Lisää uusi kehystyyppi sallittuun yhteystilaan.

KICK-esimerkki:

```js
[TYPES.KICK]: [
    STATES.CONNECTED
],
```

Verkon tilaa muuttavia komentoja ei tule hyväksyä ennen kuin S2S-yhteys on muodostettu ja autentikoitu.

---

## 9. Testaus ja todentaminen

Uuden komennon testaus tulee tehdä kerroksittain.

### 9.1 Viestikerroksen testit

- Encode/decode round-trip.
- Pakollisten kenttien validointi.
- Virheellisten kenttien hylkääminen.
- Kehystyypin tarkistus.

### 9.2 Paikallisen komennon testit

- Parametrien validointi.
- Käyttöoikeudet.
- Jäsenyyden muutokset.
- IRC-viestien lähetys.
- Tapahtuman muodostuminen.

### 9.3 S2S-vastaanoton testit

- Tuntematon suorittaja.
- Väärä palvelintunniste.
- Väärä yhteysrelaatio.
- Riittämättömät kanavaoikeudet.
- Kohde ei kuulu kanavaan.
- Onnistunut tilan muutos.
- Virheellisen viestin hylkääminen.

### 9.4 Monipalvelintestit

Testaa vähintään kolmen palvelimen verkossa:

```text
Server A -------- Server B -------- Server C
```

Todennettavat asiat:

- Paikallinen komento palvelimella A.
- Tapahtuman vastaanotto palvelimella B.
- Tapahtuman edelleen välitys palvelimelle C.
- Oikea kanavatila kaikilla palvelimilla.
- Oikea ilmoitus paikallisille asiakkaille.
- Ei tapahtuman palautumista alkuperäiselle lähettäjälle.
- Ei duplikaattikäsittelyä.
- ACK-kuittausten toiminta.

---

## 10. Uuden komennon tiedostotarkistuslista

| Tiedosto | Toimenpide |
|---|---|
| `src/commands/<command>.js` | Uusi komentokäsittelijä |
| `src/commands/index.js` | Komennon rekisteröinti |
| `src/commands/router.js` | Komennon reititys |
| `src/s2s/messages/<command>.js` | Uusi S2S-viestimuoto |
| `src/s2s/protocol/frame/types.js` | Uusi kehystyyppi |
| `src/s2s/manager/handlers/<command>.js` | Paikallisen tapahtuman välitys |
| `src/s2s/manager/handlers/setupEvents.js` | Tapahtumakuuntelijan rekisteröinti |
| `src/s2s/connection/handlers/<command>.js` | S2S-vastaanottokäsittelijä |
| `src/s2s/connection/connection.js` | Kehyksen käsittelijän rekisteröinti  |
| `src/s2s/connection/connection.js` | ACK-vaativien kehysten rekisteröinti (ACK_REQUIRED_TYPES) |
| `src/s2s/security/authorization/helpers/frame-actions.js` | Toimintoluokittelu |
| `src/s2s/connection/ack-nowledgements/ack/sendTrackedFrame.js` | ACK-lähetyksen luokittelu |
| `src/s2s/connection/allowed-states.js.js` | Sallittu yhteystila |

Kaikkia tiedostoja ei tarvitse muuttaa jokaisen komennon kohdalla. Muutostarve riippuu siitä, vaikuttaako komento verkon tilaan ja tarvitseeko sen kulkea S2S-protokollan kautta.

---

## 11. Toteutuksen hyväksymiskriteerit

Uusi IRC-komento voidaan katsoa integroiduksi vasta, kun:

- Paikallinen komentokäsittely toimii.
- Komento on rekisteröity oikein.
- Parametrit ja käyttöoikeudet validoidaan.
- S2S-viestimuoto toimii.
- Kehystyyppi on rekisteröity.
- Vastaanottavan palvelimen validointi toimii.
- Verkkotila päivittyy oikein.
- Tapahtuma välittyy muille palvelimille.
- ACK- ja deduplikointimekanismit toimivat.
- Virheelliset tapahtumat hylätään.
- Monipalvelintestit osoittavat tilan yhdenmukaisuuden.
- Koko olemassa oleva testisarja läpäisee testit.

