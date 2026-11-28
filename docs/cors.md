# CORS con Google Apps Script

## Il problema

Il sito (GitHub Pages) e l'API (Apps Script) stanno su domini diversi. Il browser applica le regole CORS:

- una richiesta "non semplice" (POST con `Content-Type: application/json`, o con header personalizzati) parte prima con una richiesta `OPTIONS` di verifica (preflight);
- Apps Script non risponde alle `OPTIONS`: la preflight fallisce e la richiesta non parte.

## La soluzione scelta

1. **Solo richieste semplici.**
   - Disponibilità: `GET https://script.google.com/macros/s/.../exec?a=disp&dal=AAAA-MM-GG&al=AAAA-MM-GG`.
   - Invio: `POST` con `Content-Type: text/plain;charset=utf-8` e il JSON nel corpo. Nessun header personalizzato.
   Il server legge il JSON da `e.postData.contents`.
2. **Il redirect.** Apps Script risponde `302` verso `https://script.googleusercontent.com/macros/echo?...`, che restituisce il JSON con `Access-Control-Allow-Origin: *`. `fetch` segue il redirect da solo (`redirect: 'follow'`); un POST seguito da un 302 diventa un GET, ed è quello che Google si aspetta.
3. **Niente cookie.** `credentials: 'omit'` e `referrerPolicy: 'no-referrer'`: il browser non manda dati del visitatore a Google oltre alla richiesta.
4. **CSP del sito.** `connect-src` ammette solo `script.google.com` e `script.googleusercontent.com`.

## Rete lenta e richieste ripetute

- Timeout: 12 secondi per la disponibilità, 20 per l'invio.
- Ritentativi automatici dopo 2, 5 e 10 secondi, solo per errori di rete. I dati del modulo restano nella pagina e nel `localStorage`.
- Ogni invio ha un id casuale (`rid`). Se un ritentativo arriva dopo che il primo era andato a buon fine, il server restituisce la stessa risposta (cache di 6 ore) e non crea una seconda prenotazione.

## Come verificarlo

Nella checklist di collaudo, punto "API": apri la pagina di prenotazione con gli strumenti per sviluppatori (Rete) e controlla che:

- non compaiano richieste `OPTIONS`;
- la `GET ?a=disp` risponda 302 e poi 200 con JSON;
- la `POST` risponda 302 e poi 200 con `{"ok":true,"code":"...",...}`.
