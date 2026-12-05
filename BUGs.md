koodista löytyneitää bugeja

# BUG 1  Palvelimen poistuminen ei päivitä NetworkState-rekisteriä 🟢
unregisterRemoteServer.js - korjattu ja varmennettu integraatiotestillä

# BUG 2 – getRoute() palauttaa vanhentuneen yhteyden 🔴
get-route.js

# BUG 3 – Reconnect ei päivitä NetworkState-rekisteriä 🔴
registerRemoteServer.js, registerIntroducedServer.js

# BUG 4 – Palvelimen parent- ja hopCount-tietoja ei päivitetä uudelleenrekisteröinnissä 🔴
registerIntroducedServer.js

# BUG 5 – hopCount-arvoa ei validoida suhteessa parentiin 🔴
registerIntroducedServer.js

# BUG 6 - Vanhan yhteysolion olemassaolo estää reconnectin 🔴
 