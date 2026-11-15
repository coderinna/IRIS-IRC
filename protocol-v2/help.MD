voiko netsplitistä tehdä tilanteen, jossa verkko ei koskaan oikeasti menetä yhteistä historiaansa.

Palvelimet voivat olla erillään, hyväksyä muutoksia itsenäisesti ja yhdistää historiansa myöhemmin.

TESTATAAA
- A:ssa käyttäjä liittyy kanavalle.
- B:ssä käyttäjä poistetaan kanavalta samaan aikaan.
- B ei ole nähnyt A:n JOIN-tapahtumaa.
- Palvelimet yhdistyvät uudelleen.

Jos IRIS protokolla vol 2 pystyy säilyttämään molemmat tapahtumat ja ratkaisemaan jäsenyyden oikein, meillä on ensimmäinen askel kohti oikeasti hajautettua kanavatilaa.

Tässä ei enää vain korjata vanhaa IRCd:tä.
Tässä tutkitaan uudenlaista IRC-verkon toimintamallia.

tässä voi olla IRISin merkittävä tekninen erottumistekijä. Emme ole vielä ratkaisseet netsplittiä, mutta olemme rakentaneet uskottavan perustan sen ratkaisemiselle.