# Sicurezza

Nessun sistema è sicuro al 100%. Questo documento elenca le difese presenti e i rischi che restano, così sai cosa controllare.

## Difese

### Sito (GitHub Pages)

- **Content-Security-Policy** in ogni pagina: solo script e stili dello stesso sito, nessuno script inline, connessioni solo verso Apps Script, `form-action 'none'`, `object-src 'none'`, `frame-src 'none'`, `base-uri 'self'`. Un testo iniettato non può eseguire codice.
- Tutti i testi nelle pagine passano da un escape HTML, anche quelli della config. Nel JavaScript i dati arrivano come JSON non eseguibile (`<script type="application/json">`).
- Nessuno script, font, mappa o analytics di terze parti: niente cookie, niente banner.
- `referrer` limitato all'origine; link esterni con `rel="noopener noreferrer"`.
- Nessun segreto nel repo. Il workflow di GitHub ha solo i permessi `contents: read`, `pages: write`, `id-token: write` e non salva le credenziali di git.

### API (Apps Script, distribuzione pubblica)

- **Validazione lato server** di ogni campo con la stessa logica del sito (`shared/core.js`): tipi, date, stagioni, capienze, fasce, lunghezze, formato di mail e telefono. Il prezzo è ricalcolato dal server.
- **Lock** (`LockService`) su ogni scrittura: due richieste simultanee non prendono lo stesso posto. La disponibilità si ricontrolla sotto lock, e di nuovo alla conferma.
- **Antispam**: campo esca nascosto, tempo minimo di compilazione, limite di richieste per mail all'ora e globale al minuto (`CacheService`), corpo della richiesta al massimo 20 KB, massimo 12 voci.
- **Iniezione di formule**: ogni testo che inizia con `= + - @` viene salvato come testo; le colonne della richiesta hanno formato testo.
- **Risposte minime**: l'API restituisce solo numeri aggregati di disponibilità. Gli errori non contengono dettagli tecnici; i dettagli finiscono nel foglio `Log`, senza dati personali.
- **Idempotenza**: un invio ripetuto con lo stesso id non crea doppioni.

### Link Conferma / Rifiuta

- Firma HMAC-SHA256 con un segreto casuale di 108 caratteri nelle proprietà dello script, mai nel codice.
- La firma copre codice, azione e scadenza: cambiare uno dei tre invalida il link. Confronto a tempo costante.
- Scadenza configurabile (`conferma.scadenzaLinkOre`).
- Il link apre solo una pagina: la decisione parte dal pulsante. Gli antivirus delle mail che aprono i link in anticipo non confermano nulla.
- Un link già usato non funziona una seconda volta (lo stato non ammette la transizione).
- `rotateSecret()` nell'editor invalida tutti i link inviati.

### Pannello e funzioni interne

- Il pannello è una distribuzione "Solo io": serve l'accesso con l'account del rifugio. In più ogni funzione del pannello controlla che l'utente sia il proprietario.
- Tutte le funzioni interne finiscono con `_`: `google.script.run` non può chiamarle dal browser.
- I lavori programmati (riepilogo, coda, conservazione) accettano solo il proprietario o l'evento di un trigger con un id reale del progetto.

### Dati

- Il Foglio è privato e appartiene all'account del rifugio. Il sito non lo legge mai direttamente.
- Si raccolgono solo i dati necessari. Nessun dato sanitario: per le intolleranze c'è solo una casella sì/no.
- Conservazione limitata: anonimizzazione automatica dopo `privacy.giorniConservazione` giorni; la coda mail si svuota dopo 7 giorni.

## Rischi che restano e cosa fare

| Rischio | Mitigazione |
|---|---|
| Furto dell'account Google del rifugio | Verifica in due passaggi obbligatoria, codici di backup stampati, passkey sul telefono del proprietario |
| Furto dell'account GitHub (sito modificato) | Verifica in due passaggi, nessun collaboratore fisso, controlla le Actions dopo ogni modifica |
| Mail del gestore inoltrata a terzi (i link firmati valgono fino alla scadenza) | Scadenza breve; `rotateSecret()` se succede |
| Abuso con molte mail diverse (spam) | Limite globale al minuto; il gestore vede le richieste in `in_attesa` e le rifiuta. Se serve, abbassa `antispam.richiesteGlobaliMinuto` |
| Limiti di Google (tempo di esecuzione, quote giornaliere) | Coda mail, ritentativi lato sito, nessuna mail persa |
| Pagina del sito copiata da altri (phishing) | Dominio verificato su GitHub; le mail del rifugio partono sempre dall'account del rifugio |
| Modifiche manuali al Foglio che rompono i dati | Colonne protette con avviso, convalide su stato, date e numeri |

Il CSP via `<meta>` non può impostare `frame-ancestors` (GitHub Pages non permette header personalizzati): il sito non contiene azioni sensibili da proteggere dal clickjacking, che avvengono tutte su Google.
