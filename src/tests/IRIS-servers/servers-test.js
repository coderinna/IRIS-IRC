/*

// node src/tests/IRIS-servers/servers-test.js

testit mitä tähän kuulkuuu:

iris-03 kaatuu äkillisesti
- Prosessi tapetaan ilman normaalia yhteyden sulkemista.
- iris-02 tunnistaa yhteyden katkeamisen.
- iris-02 poistaa iris-03:n yhteystiedot ja sen asiakkaat kanavatilasta.

iris-02 kaatuu äkillisesti
- Molemmat naapuripalvelimet havaitsevat yhteyden katkeamisen.
- iris-01 ja iris-03 siivoavat katkenneeseen palvelimeen liittyvän tilan.
- Testataan, ettei verkko väitä yhteyden olevan edelleen aktiivinen.

Yhteys palautuu
- Käynnistetään kaatunut palvelin uudelleen.
- Muodostetaan TCP-S2S-yhteys uudelleen.
- Tarkistetaan tunnistautuminen ja kanavatilan uudelleensynkronointi.

Heartbeat / Ping timeout
- Testataan tilanne, jossa palvelin ei enää vastaa heartbeat-viesteihin.
- Varmistetaan, että yhteys suljetaan aikakatkaisun jälkeen.
*/