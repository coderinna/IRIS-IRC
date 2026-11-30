# IRIS – S2S-palvelinten kaatuminen ja palautuminen

## Mitä tällä testillä varmistetaan?

Mitenkä IRISin palvelinverkko toimii tilanteessa, jossa yksi palvelimista kaatuu yllättäen.

Tarkistetaan että muut palvelimet tunnistavat:
* yhteyden katkeamisen
* ^poistavat vanhentuneet yhteydet 
* ja niihin liittyvän tilan
* sekä pystyvät hyväksymään uudelleen käynnistetyn palvelimen takaisin verkkoon.

Testissä käytetään kolmea erillistä IRIS-palvelintaa:

```text
iris-01 <-> iris-02 <-> iris-03
```

## Mitä saatiin korjattua?

### 1. Kaatuneen palvelimen uudelleenyhdistäminen

Testien aikana löytyi virhe, joka esti kaatuneen palvelimen palaamisen takaisin verkkoon.

Ongelma oli siinä, että `NetworkManager` säilytti kaatuneen palvelimen rekisterissä offline-tilassa.
Kun palvelin käynnistettiin uudelleen, `registerIntroducedServer()` tulkitsi olemassa olevan palvelinmerkinnän virheellisesti palvelintörmäykseksi.

Tämän seurauksena SERVER-esittely hylättiin ja uusi yhteys tuhottiin.

Korjatttu että erotetaan oikeasti aktiivisen yhteyden vanhasta tai katkenneesta yhteydestä.

Samalla säilytettiin suojaus, joka estää kahden aidosti aktiivisen yhteyden rekisteröitymisen saman palvelintunnuksen alle.

### 2. Etäasiakkaiden rekisterien synkronointi

Testien alustuksessa löytyi toinen ongelma.

Etäasiakkaat lisättiin `NetworkManager`-rekisteriin, mutta vastaavia merkintöjä ei aina ollut `RemoteClientRegistry`-rekisterissä.

Testin alus korjattutu pitämään molemmat rekisterit synkronissa.

Varsinaista asiakkaiden identiteettitarkistusta ei löysätty. Jos sama asiakas yrittää tulla verkkoon ristiriitaisella yhteydellä, tarkistus toimii edelleen.

## Mitä testattiin?

### Testi 1 – iris-03 kaatuu

- iris-03 lopetetaan äkillisesti ilman normaalia yhteyden sulkemista.
- iris-02 tunnistaa yhteyden katkeamisen.
- Katkennut yhteys poistetaan.
- Etäasiakkaiden ja kanavatilan vanhentuneet tiedot siivotaan.
- iris-03 käynnistetään uudelleen.
- Palvelin muodostaa S2S-yhteyden uudelleen.
- Autentikointi onnistuu.
- Kanavatila synkronoidaan uudelleen.

**Tulos: PASS**

### Testi 2 – iris-02 kaatuu

- iris-02 lopetetaan äkillisesti.
- Sekä iris-01 että iris-03 tunnistavat yhteyden katkeamisen.
- Molemmat poistavat vanhentuneet yhteydet ja niihin liittyvän etätilan.
- iris-02 käynnistetään uudelleen.
- iris-02 muodostaa yhteydet uudelleen molempiin naapureihinsa.
- S2S-autentikointi onnistuu.
- Kanavatila synkronoidaan uudelleen.
- Lopuksi tarkistetaan, että kaikki kolme palvelinta ovat palautuneet aktiiviseen S2S-tilaan.

**Tulos: PASS**

## Testi itse


Viimeisimmässä testiajossa kaikki testin vaiheet menivät läpi:

```text
[PASS] iris-02 reconnected and channel state resynchronized
[PASS] all servers have recovered active S2S state
[IRIS TEST] SERVER FAILURE / RECOVERY: ALL PASS
```

## Testitulokset

| Testattava asia | Tulos |
|---|---|
| iris-03:n äkillinen kaatuminen | PASS |
| Yhteyden katkeamisen tunnistaminen | PASS |
| Vanhentuneen yhteystilan siivous | PASS |
| Etäasiakkaiden tilan siivous | PASS |
| Kanavatilan siivous | PASS |
| iris-03:n uudelleenyhdistäminen | PASS |
| iris-02:n äkillinen kaatuminen | PASS |
| Molempien naapureiden tekemä katkoksen tunnistaminen | PASS |
| Molempien naapureiden tilan siivous | PASS |
| iris-02:n uudelleenyhdistäminen molempiin naapureihin | PASS |
| S2S-autentikointi uudelleenyhdistämisen jälkeen | PASS |
| Kanavatilan uudelleensynkronointi | PASS |
| Kaikkien kolmen palvelimen lopputilan tarkistus | PASS |

## Seuraavaksi: Heartbeat / Ping timeout

Siinä testataan erikseen:

- Ping-viestin lähettäminen.
- Pong-vastauksen vastaanottaminen.
- Tilanne, jossa vastapuoli ei vastaa.
- Timeoutin tunnistaminen.
- Yhteyden sulkeminen timeoutin jälkeen.
- Katkenneen yhteyden tilan siivoaminen.

