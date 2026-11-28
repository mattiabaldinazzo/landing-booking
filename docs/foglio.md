# Il Foglio del rifugio: guida per il gestore

Il Foglio "Prenotazioni" è il tuo archivio. Il sito non lo vede: riceve solo il numero di posti liberi.

## Fogli

| Foglio | A cosa serve | Chi scrive |
|---|---|---|
| `Prenotazioni` | Tutte le richieste, una riga per voce | Lo script. Tu cambi solo `stato` e `nota_gestore` |
| `Disponibilita_Camere` | Chiudere date o cambiare i posti delle camere | Tu |
| `Disponibilita_Pasti` | Chiudere o cambiare la capienza di colazione, pranzo, cena, tavolo | Tu |
| `Disponibilita_Extra` | Quantità dei servizi extra per data | Tu |
| `Coda_Mail` | Mail in attesa quando la quota giornaliera è finita | Lo script |
| `Log` | Eventi tecnici, senza dati personali | Lo script |

## Cambiare i posti o chiudere una data

Se una data non compare, valgono i posti della configurazione. Per cambiarli scrivi una riga:

- **Chiudere tutto il 15 agosto**: in `Disponibilita_Camere` scrivi `15/08/2027`, tipologia `*`, spunta `chiuso`. Fai lo stesso in `Disponibilita_Pasti` con servizio `*` se chiude anche la cucina.
- **Solo 8 posti in camerata il 20 luglio**: `20/07/2027`, tipologia `camerata`, capienza `8`.
- **Niente cena il 3 settembre**: in `Disponibilita_Pasti` `03/09/2027`, servizio `cena`, fascia `*`, spunta `chiuso`.
- **Pranzo delle 13:30 con 30 posti**: servizio `pranzo`, fascia `13:30`, capienza `30`.

Le colonne `occupati` e `liberi` si aggiornano da sole dopo ogni modifica e ogni conferma. Se le tocchi, Fogli ti avvisa.

## Confermare o rifiutare

Tre modi, con lo stesso risultato:

1. Dalla mail: pulsante **Conferma** o **Rifiuta**, poi aggiungi una nota se vuoi e premi il pulsante nella pagina.
2. Dal **pannello** (link nella mail del riepilogo).
3. Dal Foglio: cambia la colonna `stato` di una riga. Tutte le voci con lo stesso codice cambiano insieme e il cliente riceve la mail. Se vuoi una nota nella mail, scrivila in `nota_gestore` prima di cambiare lo stato.

Se confermi oltre i posti disponibili, il sistema ti avvisa: dalla mail e dal pannello puoi confermare comunque; dal Foglio la conferma passa e compare un avviso in basso.

Passaggi ammessi: da `in_attesa` a `confermata`, `rifiutata` o `annullata`; da `confermata` ad `annullata`; da `lista_attesa` a `confermata` o `archiviata`.

## Lista d'attesa

Quando i posti sono finiti, il cliente può lasciare i suoi dati: la richiesta arriva con stato `lista_attesa`. Non occupa posti. Se si libera un posto contatti il cliente (telefono o mail) e poi:

- **Conferma**: diventa una prenotazione confermata e il cliente riceve la mail;
- **Archivia**: chiudi il contatto senza mail.

## Ogni mattina alle 6

Ricevi il riepilogo: arrivi, pasti per fascia, extra, richieste da confermare e lista d'attesa, con il PDF della lista arrivi da stampare o tenere sul telefono anche senza rete. La stessa lista è nel pannello ("Lista arrivi di oggi"), pronta per la stampa in A4.
