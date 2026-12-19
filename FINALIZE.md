Viimeistely' vailla daemon

1. Channel State Sync loppuun: membership, lifecycle, modes ja routing state.
2. S2S Reliability: ACK-timeoutit, netsplitit, reconnect ja verkkotilan palautuminen.
3. Authentication & Authorization: IRC-clientit, operaattorit ja oikeuksien kattavuus.
4. Connection Security: TLS, credentialien säilytys, kierrätys ja lokituksen turvallisuus.

Channel membership -reunatapaukset	🟡
Channel lifecycle ja poistumisen levitys	🟡
Channel MODE -toimintojen kattava testaus	🟡
Channel routing state häiriötilanteissa	🟡

ACK-timeoutit ja viestien luotettavuus	🟡
Netsplit- ja osittaiset verkkokatkot	🟡

IRC Client Authentication	🔴
IRC Operator Authentication / OPER	🔴
Käyttäjien ja palvelinten oikeuksien kattavuus	🟡

TLS:n todellinen toteutus ja sertifikaattien hallinta	🟡
Credential management ja key rotation	🔴