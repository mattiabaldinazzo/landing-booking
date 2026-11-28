# Landing e prenotazioni

Template per creare un sito statico multilingua su GitHub Pages con una pagina di prenotazione (camere, pasti, tavolo fuori orario, servizi extra). Le richieste arrivano in un Google Foglio privato del rifugio e partono via mail dall'account Gmail del rifugio. Costo di infrastruttura: zero.

Demo: https://mattiabaldinazzo.github.io/landing-booking/ (dati finti, prenotazione simulata: nessuna richiesta parte davvero).

## Indice

1. [Come funziona](#come-funziona)
2. [Struttura del repo](#struttura-del-repo)
3. [Comandi](#comandi)
4. [Guida passo passo](#guida-passo-passo)
   1. [Creare l'account Google del rifugio](#1-creare-laccount-google-del-rifugio)
   2. [Creare il Foglio ed eseguire il setup](#2-creare-il-foglio-ed-eseguire-il-setup)
   3. [Pubblicare le due Web App](#3-pubblicare-le-due-web-app)
   4. [Repo GitHub, Pages, dominio e HTTPS](#4-repo-github-pages-dominio-e-https)
   5. [Configurare un nuovo rifugio](#5-configurare-un-nuovo-rifugio)
   6. [Collaudo](#6-collaudo)
   7. [Consegna e rimozione dei tuoi accessi](#7-consegna-e-rimozione-dei-tuoi-accessi)
5. [Regole di funzionamento](#regole-di-funzionamento)
6. [Aggiornare un rifugio già consegnato](#aggiornare-un-rifugio-già-consegnato)

## Come funziona

```
[Browser]  --pagine statiche-->  [GitHub Pages, dominio del rifugio]
    |  GET disponibilità / POST richiesta (text/plain, niente preflight CORS)
    v
[Apps Script: Web App "API pubblica"]  <-->  [Google Foglio privato]
    |  MailApp (Gmail del rifugio), coda se la quota finisce
    v
[Mail a cliente e gestore]        [Web App "Pannello": solo l'account del rifugio]
```

- Il sito è HTML, CSS e JavaScript senza framework. La build (Node) genera le pagine di ogni lingua da `config/rifugio.config.js` e dai template.
- Prezzi, promozioni, disponibilità e validazione stanno in `shared/core.js`, usato identico dal browser, da Apps Script e dai test.
- Nessun dato di prenotazione passa dallo sviluppatore: tutto vive nell'account Google del rifugio, titolare del trattamento.

## Struttura del repo

| Cartella | Contenuto |
|---|---|
| `config/` | `rifugio.config.js` (la config del cliente, con commenti) e `schema.js` (validazione in italiano) |
| `content/foto/` | foto originali (JPEG, almeno 2000 px di lato lungo) e `crediti.json` |
| `content/download/` | file scaricabili dal sito (es. la mappa dei sentieri) |
| `i18n/` | stringhe dell'interfaccia e delle mail in 7 lingue |
| `src/templates/` | template delle pagine |
| `src/assets/` | CSS e JavaScript del sito |
| `src/vendor/kit/` | kit grafico taste-skill (licenza MIT): non modificarlo |
| `shared/` | logica condivisa tra sito, Apps Script e test |
| `apps-script/` | backend Google Apps Script (si pubblica con `clasp`) |
| `scripts/` | build, immagini, sincronizzazione con Apps Script, server locale |
| `tests/` | test automatici (`npm test`) |
| `docs/` | CORS, sicurezza, uso del Foglio, checklist di collaudo |

`apps-script/Core.js`, `Config.js` e `I18n.js` sono generati dalla build: non modificarli a mano.

## Comandi

Serve Node 20 o superiore.

```bash
npm install
```

```bash
npm run build
```

Valida la config, elabora le foto, genera `dist/` e i file di Apps Script, controlla il budget di 100 KB per pagina. Se manca un campo obbligatorio si ferma con un messaggio in italiano.

```bash
npm test
```

```bash
npm run serve
```

Apre il sito su `http://localhost:8080` con lo stesso percorso base di GitHub Pages.

```bash
npm run check
```

Valida soltanto la configurazione.

## Guida passo passo

### 1. Creare l'account Google del rifugio

1. Apri https://accounts.google.com/signup in una finestra in incognito.
2. Nome: il nome del rifugio (es. "Rifugio Cima Esempio"). Indirizzo: qualcosa come `rifugiocimaesempio@gmail.com`.
3. Password: lunga almeno 16 caratteri, generata da un gestore di password. Salvala nel tuo gestore di password solo fino alla consegna.
4. Telefono di recupero: quello del proprietario del rifugio (non il tuo). Mail di recupero: una mail personale del proprietario.
5. Dopo la creazione apri https://myaccount.google.com/security:
   - "Verifica in due passaggi": attiva, con il telefono del proprietario. Aggiungi anche i "Codici di backup" e stampali per il proprietario.
   - "Passkey": facoltativa, consigliata sul telefono del proprietario.
6. Apri https://myaccount.google.com/language: lingua Italiano.
7. Apri Gmail una volta, accetta le condizioni, e in Impostazioni > Generali imposta "Fuso orario" su (GMT+01:00) Roma se richiesto.

Il limite di invio di un account Gmail normale è di 100 destinatari al giorno (1.500 con Google Workspace). Il sistema ne tiene conto: vedi [Mail e quote](#mail-e-quote).

### 2. Creare il Foglio ed eseguire il setup

Con l'account del rifugio:

1. Apri https://sheets.new. Rinomina il file "Prenotazioni Rifugio Cima Esempio" (nome del rifugio).
2. File > Impostazioni:
   - Impostazioni internazionali: Italia.
   - Fuso orario: (GMT+01:00) Roma.
   - Salva.
3. Non condividere il Foglio con nessuno. In alto a destra "Condividi" deve dire "Limitato" e mostrare solo l'account del rifugio.
4. Estensioni > Apps Script. Si apre l'editor: rinomina il progetto (in alto a sinistra) con il nome del rifugio.
5. Nell'editor: Impostazioni progetto (icona ingranaggio):
   - "Mostra il file manifest appsscript.json nell'editor": attiva.
   - Fuso orario: (GMT+01:00) Roma.
   - Copia l'"ID script" (sezione ID).
6. Attiva l'API di Apps Script per l'account del rifugio: https://script.google.com/home/usersettings > "API Google Apps Script": Attiva.
7. Sul tuo computer, nella cartella del repo:

   ```bash
   npm install -g @google/clasp
   ```

   ```bash
   clasp login
   ```

   Accedi con l'account del rifugio (non con il tuo).
8. Crea `apps-script/.clasp.json` copiando `apps-script/.clasp.json.example` e incolla l'ID script al posto di `INCOLLA_QUI_ID_DELLO_SCRIPT`. Il file è escluso da git.
9. Genera i file e caricali:

   ```bash
   npm run build
   ```

   ```bash
   cd apps-script && clasp push --force
   ```

10. Ricarica l'editor di Apps Script. Seleziona il file `Setup.js`, la funzione `setup` nel menu in alto, poi "Esegui".
11. Autorizza: "Rivedi autorizzazioni" > scegli l'account del rifugio > "Avanzate" > "Vai a (nome progetto) (non sicuro)" > "Consenti". Lo script è tuo: l'avviso compare perché non è verificato da Google.
12. Controlla nel Foglio: devono esistere i fogli `Prenotazioni`, `Disponibilita_Camere`, `Disponibilita_Pasti`, `Disponibilita_Extra`, `Coda_Mail`, `Log`. In Apps Script > Trigger (icona sveglia) devono esserci 4 trigger: `dailySummary` (giornaliero 6-7), `processMailQueue` (ogni 15 minuti), `retention` (giornaliero 3-4), `onSheetEdit` (dal foglio, alla modifica).

Il setup si può rieseguire dopo ogni aggiornamento: non cancella dati e non duplica i trigger.

Come il gestore usa il Foglio: [docs/foglio.md](docs/foglio.md).

### 3. Pubblicare le due Web App

Lo stesso progetto ha due distribuzioni. Nell'editor di Apps Script:

**API pubblica**

1. "Esegui il deployment" > "Nuovo deployment".
2. Icona ingranaggio accanto a "Seleziona tipo" > "App web".
3. Descrizione: `API pubblica`.
4. Esegui come: "Me (indirizzo del rifugio)".
5. Chi può accedere: "Chiunque".
6. "Esegui il deployment" e copia l'URL dell'app web (finisce con `/exec`).
7. Incollalo in `config/rifugio.config.js` in `api.urlPubblico`.

**Pannello del gestore**

1. "Esegui il deployment" > "Nuovo deployment" > "App web".
2. Descrizione: `Pannello`.
3. Esegui come: "Me (indirizzo del rifugio)".
4. Chi può accedere: "Solo io".
5. Copia l'URL e incollalo in `api.urlPannello`.

**Aggiornare il codice dopo aver scritto gli URL** (la config del server li usa nelle mail):

```bash
npm run build
```

```bash
cd apps-script && clasp push --force
```

Poi in "Esegui il deployment" > "Gestisci deployment": per ciascuna delle due distribuzioni clicca la matita > Versione: "Nuova versione" > "Esegui il deployment". Gli URL non cambiano. Ripeti questo passaggio a ogni `clasp push`: le distribuzioni usano la versione fissata, non il codice più recente.

**Riserva Brevo (facoltativa, spenta di default)**

1. Crea un account gratuito su https://www.brevo.com con la mail del rifugio, verifica il mittente (Senders > Add a sender) e genera una chiave API (SMTP & API > API Keys).
2. Nell'editor di Apps Script: Impostazioni progetto > "Proprietà script" > "Aggiungi proprietà script": nome `BREVO_API_KEY`, valore la chiave. Salva. La chiave non va mai nel codice né nel repo.
3. In config: `mail.brevo.attivo: true` e `mail.brevo.mittente: "mail verificata"`. Build, `clasp push`, nuova versione delle due distribuzioni.
4. Aggiorna l'informativa: con Brevo attivo la build aggiunge il paragrafo su Brevo come responsabile del trattamento.

### 4. Repo GitHub, Pages, dominio e HTTPS

1. Crea l'account GitHub del rifugio su https://github.com/signup con la mail del rifugio. Attiva subito l'autenticazione a due fattori: Settings > Password and authentication > Two-factor authentication.
2. Crea un repository: "New repository", nome per esempio `sito`, visibilità "Public" (GitHub Pages gratuito richiede un repository pubblico; nel repo non c'è nessun dato personale né segreto).
3. Carica il codice: dalla tua copia del template

   ```bash
   git remote set-url origin https://github.com/ACCOUNT-RIFUGIO/sito.git
   ```

   ```bash
   git push -u origin main
   ```

4. Nel repository: Settings > Pages > "Build and deployment" > Source: "GitHub Actions". Il workflow `.github/workflows/pages.yml` parte a ogni push su `main`: installa, compila, esegue i test e pubblica `dist/`.
5. Settings > Actions > General: "Workflow permissions" su "Read repository contents and packages permissions" (il workflow chiede da sé solo i permessi per Pages).
6. Senza dominio: il sito è su `https://ACCOUNT-RIFUGIO.github.io/sito/`. In config: `sito.url: "https://ACCOUNT-RIFUGIO.github.io/sito"`, `sito.basePath: "/sito/"`, `sito.dominio: null`.

**Dominio personalizzato** (es. `www.rifugiocimaesempio.it`)

1. Verifica il dominio sull'account GitHub (protegge da chi prova a usarlo): foto profilo > Settings > Pages > "Add a domain" > scrivi `rifugiocimaesempio.it` > GitHub mostra un record TXT. Aggiungilo nel DNS del dominio (pannello del registrar) e premi "Verify".
2. Nel DNS del dominio:

   | Tipo | Nome | Valore |
   |---|---|---|
   | CNAME | `www` | `ACCOUNT-RIFUGIO.github.io` |
   | A | `@` | `185.199.108.153` |
   | A | `@` | `185.199.109.153` |
   | A | `@` | `185.199.110.153` |
   | A | `@` | `185.199.111.153` |
   | AAAA | `@` | `2606:50c0:8000::153` |
   | AAAA | `@` | `2606:50c0:8001::153` |
   | AAAA | `@` | `2606:50c0:8002::153` |
   | AAAA | `@` | `2606:50c0:8003::153` |

   Elimina eventuali altri record A, AAAA o CNAME su `@` e `www`. TTL: quello predefinito.
3. In config: `sito.url: "https://www.rifugiocimaesempio.it"`, `sito.basePath: "/"`, `sito.dominio: "www.rifugiocimaesempio.it"`. Fai push: la build crea il file `CNAME`.
4. Nel repository: Settings > Pages > "Custom domain": `www.rifugiocimaesempio.it` > Save. Attendi il controllo DNS (da pochi minuti a 24 ore).
5. Quando compare, spunta "Enforce HTTPS". Il certificato è gratuito e si rinnova da solo.
6. Fai build e `clasp push` di nuovo (i link delle mail usano `sito.url`) e crea una nuova versione delle due distribuzioni.

### 5. Configurare un nuovo rifugio

1. Copia il repository template (o clonalo) e crea il repo del rifugio come al passo 4.
2. Apri `config/rifugio.config.js` e cambia ogni valore. Ogni campo è commentato. I campi principali:
   - `rifugio`: nome, tipo, indirizzo, quota, coordinate, CIN e codice regionale (obbligatori con il modulo camere), telefono, mail del gestore, numero WhatsApp.
   - `lingue`: `it` ed `en` sono obbligatorie; aggiungi `de`, `fr`, `es`, `zh`, `ja` se servono.
   - `stagioni`: periodi di apertura.
   - `popup`: il pop-up al centro dello schermo con lo sfondo sfocato. `attivo: true/false` lo accende o lo spegne; `quando` vale `fuori_stagione` (si apre solo fuori dalle stagioni), `sempre` oppure `date` (tra `dal` e `al`); `titolo` e `testo` per lingua; `mostraRiapertura` aggiunge "Riapriamo il ..."; `link` aggiunge un secondo pulsante (es. `tel:`). Il visitatore lo chiude con la X, con "Ho capito", con Esc o toccando fuori, e non lo rivede. Se cambi il messaggio, cambia anche `id` (es. da `inverno-2026` a `inverno-2027`): così lo rivede anche chi aveva chiuso quello vecchio.
   - `moduli`: camere (`interno`, `redirect_cai`, `off`), ristorazione, extra, disponibilità visibile, stima del prezzo, conferma `automatica` o `manuale`, lista d'attesa.
   - `camere`, `extra`, `ristorazione`: prezzi, capienze, fasce orarie, promozioni.
   - `privacy`: titolare, sede, partita IVA, giorni di conservazione.
   - `landing`: testi e foto. Il menu con i prezzi della sezione "In cucina" si spegne con `landing.cucina.menu.attivo: false`. Il carosello della home usa `landing.foto.galleria` (da 3 a 8 foto).
   - Mappa scaricabile: metti il file in `content/download/` (qualsiasi formato: PDF, PNG, GPX...) e scrivi il nome in `landing.arrivo.mappaScaricabile`. Il pulsante "Scarica la mappa dei sentieri" fa partire il download. `null` toglie il pulsante.
3. Testi in più lingue: scrivi l'italiano, traduci con l'AI e incolla le traduzioni nelle chiavi `en`, `de`... Se manca una traduzione il sito mostra l'italiano e la build lo elenca in console.
4. Foto: mettile in `content/foto/` (JPEG, almeno 2000 px sul lato lungo, nomi con lettere minuscole, cifre e trattini). Se le foto sono del rifugio, svuota `content/foto/crediti.json` (`[]`) oppure indica l'autore. La build le converte in WebP in più larghezze, sotto il peso di `sito.immagini.pesoMaxKb`.
5. Informativa privacy: il modello in `i18n/*.json` (sezione `privacy`) va fatto verificare dal consulente del rifugio. Il titolare è il rifugio.
6. Prova in locale:

   ```bash
   npm run build
   ```

   ```bash
   npm run serve
   ```

7. Esegui i passi 1-4 per il nuovo cliente, poi il collaudo.

### 6. Collaudo

Esegui tutta la checklist [docs/collaudo.md](docs/collaudo.md) prima di ogni consegna e dopo ogni modifica importante.

### 7. Consegna e rimozione dei tuoi accessi

1. Consegna al proprietario, di persona o in un gestore di password condiviso: account Google (mail, password, codici di backup), account GitHub (mail, password, codici di recupero 2FA), URL del pannello, link al Foglio, [docs/foglio.md](docs/foglio.md).
2. Il proprietario cambia subito entrambe le password e controlla che telefono e mail di recupero siano i suoi.
3. Rimuovi i tuoi accessi:
   - sul tuo computer: `clasp logout`; cancella `apps-script/.clasp.json`;
   - Google: https://myaccount.google.com/device-activity > esci da tutti i dispositivi che non sono del proprietario; https://myaccount.google.com/connections > rimuovi l'accesso di "clasp" se presente;
   - GitHub: Settings > Sessions > revoca le sessioni non sue; Settings > Developer settings > Personal access tokens > elimina i token creati da te; se eri collaboratore del repository, Settings > Collaborators > rimuoviti;
   - registrar del dominio: se lo gestivi tu, trasferisci l'accesso al proprietario.
4. Per le modifiche successive il proprietario ti aggiunge come collaboratore del repository solo quando serve, e ti toglie dopo.

## Regole di funzionamento

### Stati delle richieste

| Stato | Significato | Occupa posti |
|---|---|---|
| `in_attesa` | da decidere | no |
| `confermata` | confermata dal gestore o in automatico | sì |
| `rifiutata` | rifiutata | no |
| `annullata` | annullata dopo la conferma | no |
| `lista_attesa` | prospect: il cliente ha chiesto di essere ricontattato se si liberano posti | no |
| `archiviata` | prospect chiuso (contattato fuori dal sistema) | no |

Ogni richiesta ha un codice (es. `LAR-7K3Q-9PXM`) mostrato sulla pagina, nelle mail e nel Foglio. Una richiesta può contenere più voci (camere, pasti, tavolo, extra): nel Foglio c'è una riga per voce con lo stesso codice.

### Conferma

- **Automatica**: entro la capienza la richiesta diventa `confermata` e il cliente riceve subito la mail. Oltre la capienza non si conferma mai in automatico: se il calendario è visibile il cliente vede "posti finiti" e può chiedere la lista d'attesa; se il calendario è nascosto la richiesta resta `in_attesa` per il gestore.
- **Manuale**: il cliente vede il codice sulla pagina; il gestore riceve una mail con i pulsanti Conferma e Rifiuta (link firmati, scadenza `conferma.scadenzaLinkOre`). Alla conferma si ricontrolla la disponibilità: oltre la capienza compare un avviso e il gestore può confermare comunque.
- Il gestore può decidere anche dal pannello o cambiando la colonna `stato` nel Foglio: la mail al cliente parte lo stesso, nella sua lingua.

### Promozioni sovrapposte

Notte per notte vince l'opzione che costa meno tra: ogni promozione non cumulabile da sola, oppure tutte le cumulabili insieme (prima le percentuali, poi gli importi). Il prezzo non scende sotto zero. Gli importi sono "euro per persona per notte".

### Mail e quote

- Obiettivo: 1 mail per richiesta in automatica (al cliente), 2 in manuale (al gestore e poi l'esito al cliente), più il riepilogo delle 06:00. La lista d'attesa non manda mail, salvo `listaAttesa.avvisaGestore: true`.
- Prima di ogni invio lo script legge la quota rimasta. Se è finita la mail va in `Coda_Mail` (o via Brevo se attivo) e il trigger la reinvia ogni 15 minuti appena c'è quota. Nessuna mail va persa.
- Sotto `mail.sogliaAvviso` mail rimaste: il gestore riceve un avviso al giorno e il sito dice "ti rispondiamo entro 24 ore".

### Conservazione dei dati

Ogni notte il trigger `retention` sostituisce nome, mail, telefono, note e risposta sulle intolleranze con valori vuoti ("anonimizzato") nelle richieste finite da più di `privacy.giorniConservazione` giorni. Restano date, voci e numero di persone, utili per le statistiche e senza dati personali. Le mail inviate in `Coda_Mail` si cancellano dopo 7 giorni.

## Aggiornare un rifugio già consegnato

1. Il proprietario ti aggiunge come collaboratore del repository.
2. Modifica, poi `npm run build` e `npm test`.
3. Se cambia qualcosa che usa il server (config, `shared/`, `i18n/`, `apps-script/`): `clasp login` con l'account del rifugio (serve il proprietario per la verifica in due passaggi), `clasp push --force`, nuova versione delle due distribuzioni, poi `clasp logout`.
4. Push su `main`: il sito si ripubblica da solo.

Approfondimenti: [docs/cors.md](docs/cors.md), [docs/sicurezza.md](docs/sicurezza.md), [docs/foglio.md](docs/foglio.md), [docs/collaudo.md](docs/collaudo.md).
