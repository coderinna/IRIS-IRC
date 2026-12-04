koodista löytyneitää bugeja


# BUG 1 Palvelimen poistuminen ei päivitä reititystilaa
unregisterRemoteServer() päivittää manager.networkManager-rekisterin,
 getRoute() käyttää manager.networkState-rekisteriä.
Palvelimen poistuminen ei päivitä reititystilaa. 
Seurauksena verkkoon voi jäädä vanhentunutta palvelin- ja reititystietoa.
Palvelimen poistuminen tai yhteyden katkeaminen päivittää myös networkState-rekisterin

# BUG 2 – getRoute() palauttaa vanhentuneen yhteyden
getRoute() palauttaa palvelimen connection-olion, Yhteyden aktiivisuutta ei tarkisteta ennen palautusta,
 Suljettu tai vanhentunut yhteys voi päätyä reitityksen käyttöön.

Reittiä palautettaessa on varmistettava, että yhteys on edelleen aktiivinen ja ok käyttööö
'


# BUG 3 – Uudelleenyhdistäminen ei päivitä networkState-reititystä 
registerRemoteServer.js
registerIntroducedServer.js
Molemmissa on olemassa olevan palvelimen käsittelyhaara.

Kun palvelin löytyy jo networkManager-rekisteristä:
 Uusi yhteys asetetaan networkManager-rekisteriin.Palvelimen tila muutetaan online-tilaan.
 Funktio palauttaa onnistumisen.
Mutta networkState-rekisterin vastaavaa palvelinoliota ei päivitetä.

Seurauksena reititystilaan voi jäädä vanha, suljettu yhteys, vaikka palvelin olisi jo onnistuneesti yhdistänyt uudelleen.

# BUG 4 – Palvelimen parent- ja hopCount-tietoja ei päivitetä uudelleenrekisteröinnissä 🔴
registerIntroducedServer.js

Kun jo tunnettu palvelin ilmoitetaan uudelleen uuden yhteyden kautta, koodi päivittää:
- yhteyden
- online-tilan
Mutta se ei päivitä:
- parentServerId
- hopCount
- networkState-rekisterin vastaavia tietoja.
Jos palvelimen reitti muuttuu uudelleenyhdistämisen yhteydessä, rekistereihin voi jäädä vanha topologia.

# BUG 5 – Vastaanotetun hopCount-arvon suhdetta parent-palvelimeen ei validoida 
registerIntroducedServer.js

Nykyinen tarkistus hyväksyy arvon, jos:
Number.isInteger(server.hopCount) &&
server.hopCount >= 1


Se ei kuitenkaan tarkista, vastaako arvo todellista topologiaa.

Esimerkiksi:
iris-01 (hop 0)
   |
iris-02 (hop 1)
   |
iris-03 (hop 2)

iris-02 voisi ilmoittaa iris-03:n hopCount-arvoksi 50, eikä nykyinen tarkistus hylkäisi sitä.


# BUG

registerRemoteServer.js sisältää täään
if (
    existing.connection &&
    existing.connection !== connection
) {
    return false;
}


Se hylkää uuden yhteyden aina, jos vanha yhteysolio on edelleen rekisterissä.
Se ei tarkista, onko vanha yhteys jo suljettu tai käyttökelvoton.