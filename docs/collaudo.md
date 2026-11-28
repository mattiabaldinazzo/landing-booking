# Checklist di collaudo

Da eseguire prima di ogni consegna e dopo ogni modifica importante. Segna ogni voce; se una fallisce, non consegnare.

## Build e test

- [ ] `npm run build` termina senza errori e ogni pagina è sotto i 100 KB.
- [ ] `npm test` passa.
- [ ] La console della build non elenca traduzioni mancanti (oppure il cliente ha accettato l'italiano dove mancano).
- [ ] La GitHub Action dell'ultimo push è verde (repository > Actions).

## Sito

- [ ] Il dominio apre il sito con HTTPS e il lucchetto; `http://` reindirizza a `https://`.
- [ ] La radice porta alla lingua del browser (prova con il browser in inglese e in tedesco) e, se non attiva, all'italiano.
- [ ] Il selettore della lingua: si apre con un tocco e con Invio; frecce su e giù; Esc lo chiude; un tocco fuori lo chiude; la lingua scelta resta alla visita successiva.
- [ ] Footer: CIN e codice regionale corretti, link alle lingue attive, privacy, crediti foto.
- [ ] Ogni lingua: testi presenti, nessun campo vuoto, `lang` corretto.
- [ ] Link WhatsApp con il testo precompilato nella lingua; link del telefono.
- [ ] Pop-up: si apre quando previsto da `popup.quando`, lo sfondo è sfocato, si chiude con la X, "Ho capito", Esc e tocco fuori, e alla visita successiva non torna. Fuori stagione la prenotazione è chiusa per quelle date.
- [ ] Da ogni voce del menu, su telefono e su desktop: si vede solo quella sezione, il titolo non finisce sotto la testata.
- [ ] Lighthouse (Chrome, mobile) su landing e prenotazione: almeno 95 in tutte le categorie.
- [ ] Navigazione solo da tastiera: si vede sempre dove si trova il fuoco; il primo Tab mostra "Vai al contenuto".
- [ ] Rete lenta: DevTools > Rete > "3G lento": la pagina si legge in pochi secondi, le foto arrivano dopo.
- [ ] Strumenti per sviluppatori > Console: nessun errore, nessuna violazione della CSP.
- [ ] Strumenti per sviluppatori > Applicazione > Cookie: nessun cookie.

## Prenotazione

- [ ] Calendario: giorni passati e fuori stagione disabilitati; posti liberi corretti rispetto al Foglio.
- [ ] Camera a posto letto, camera intera (persone min e max), pasto, tavolo fuori orario, extra di ogni tipo.
- [ ] Richiesta mista (camera + cena + extra): una sola richiesta, un solo codice, una riga per voce nel Foglio.
- [ ] Stima del prezzo con una promozione attiva e con due cumulabili sovrapposte.
- [ ] Campi sbagliati: errore sotto il campo giusto, nella lingua della pagina.
- [ ] Ricarica a metà compilazione: la bozza torna.
- [ ] Rete staccata (DevTools > Offline) al momento dell'invio: messaggio chiaro, dati non persi, ritentativo riuscito quando la rete torna, nessun doppione nel Foglio.
- [ ] Il codice prenotazione sulla pagina è lo stesso della mail e del Foglio.

## API e mail

- [ ] DevTools > Rete: nessuna richiesta `OPTIONS`; GET e POST rispondono 302 e poi 200 (vedi docs/cors.md).
- [ ] Modalità automatica, entro capienza: `confermata`, 1 mail al cliente nella sua lingua con codice, telefono e WhatsApp.
- [ ] Modalità automatica, oltre capienza: "posti finiti" sul sito; lista d'attesa crea una riga `lista_attesa`.
- [ ] Modalità manuale: 1 mail al gestore con Conferma e Rifiuta; dopo la conferma 1 mail al cliente con la nota del gestore.
- [ ] Link della mail aperto due volte: la seconda dice "già gestita". Link modificato a mano: "non valido".
- [ ] Conferma oltre capienza dal pannello: avviso, poi "conferma comunque".
- [ ] Cambio dello stato nel Foglio: tutte le voci cambiano e parte la mail.
- [ ] Coda: nell'editor esegui `processMailQueue` con una mail di prova in `Coda_Mail` (stato `in_coda`): passa a `inviata`.
- [ ] Riepilogo: nell'editor esegui `dailySummary`: arriva la mail con il PDF.
- [ ] Antispam: tre richieste con la stessa mail in un'ora passano, la quarta riceve "troppe richieste".

## Pannello e Foglio

- [ ] L'URL del pannello in una finestra in incognito (senza login del rifugio) non mostra dati.
- [ ] L'URL pubblico dell'API senza parametri mostra "Pagina non disponibile".
- [ ] Il pannello funziona sul telefono, filtra per stato, conferma e rifiuta con un tocco.
- [ ] La lista arrivi si stampa su una pagina A4 leggibile.
- [ ] Il Foglio è "Limitato" (Condividi) e non pubblicato sul web (File > Condividi > Pubblica sul web: non attivo).
- [ ] Trigger presenti: `dailySummary`, `processMailQueue`, `retention`, `onSheetEdit`.
- [ ] Proprietà dello script: `HMAC_SECRET` presente; `BREVO_API_KEY` solo se Brevo è attivo.

## Privacy

- [ ] Informativa: titolare, sede, partita IVA, contatti e giorni di conservazione corretti, testo verificato dal consulente del cliente.
- [ ] Il link all'informativa dalla pagina di prenotazione funziona in ogni lingua.
- [ ] Prova di conservazione: con `giorniConservazione` basso su una copia di prova, `retention` anonimizza le righe passate.
