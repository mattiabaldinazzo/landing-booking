/*
  Configurazione del rifugio di esempio (dati finti, per sviluppo e demo).

  Per un nuovo cliente copia questo file e cambia i valori. La build lo valida:
  se manca un campo obbligatorio si ferma con un messaggio in italiano.

  Regole generali
  - Date nel formato AAAA-MM-GG (es. 2027-06-15). Orari HH:MM.
  - Testi multilingua: oggetto { it, en, de, ... }. L'italiano è obbligatorio,
    le altre lingue sono facoltative: se manca una traduzione si usa l'italiano
    e la build lo segnala in console.
  - Prezzi in euro, numeri con il punto decimale (es. 42.5).
  - Nessun segreto in questo file: chiavi e segreti stanno nelle proprieta'
    dello script Apps Script (vedi README).
*/
module.exports = {
  sito: {
    // URL pubblico del sito, senza barra finale. Con dominio proprio: "https://www.rifugiolarici.it"
    url: 'https://mattiabaldinazzo.github.io/landing-booking',
    // Percorso base: "/" con dominio proprio, "/<nome-repo>/" su github.io
    basePath: '/landing-booking/',
    // Dominio personalizzato per GitHub Pages (crea il file CNAME). null se non c'è.
    dominio: null,
    // Peso massimo di ogni immagine generata, in KB
    immagini: { pesoMaxKb: 240, larghezze: [480, 800, 1200, 1600] }
  },

  rifugio: {
    nome: 'Rifugio Larici',
    tipo: 'rifugio', // rifugio | malga | agriturismo
    indirizzo: { via: 'Sentiero dei Larici', localita: 'Val di Ciampedie', comune: 'Pozza di Fassa', provincia: 'TN' },
    quota: 2150,
    coordinate: { lat: 46.4317, lng: 11.6942 },
    cin: 'IT022250B4EXAMPLE0',
    codiceRegionale: 'TN-RIF-0000',
    telefono: '+39 000 000 0000',
    mailGestore: 'gestore@rifugiolarici.example',
    whatsapp: '390000000000', // solo cifre, con prefisso internazionale, senza +
    fusoOrario: 'Europe/Rome'
  },

  // Lingue attive: "it" ed "en" sono sempre attive. Disponibili: it, en, de, fr, es, zh, ja
  lingue: ['it', 'en', 'de'],

  // Stagioni di apertura (più intervalli). Fuori stagione la prenotazione si chiude da sola.
  stagioni: [
    { dal: '2026-12-20', al: '2027-04-06' },
    { dal: '2027-06-12', al: '2027-09-26' }
  ],
  avvisoFuoriStagione: {
    it: 'Il rifugio è chiuso. Il locale invernale resta aperto: 8 posti con coperte, sempre accessibile.',
    en: 'The hut is closed. The winter room stays open: 8 places with blankets, always accessible.',
    de: 'Die Hütte ist geschlossen. Der Winterraum bleibt offen: 8 Plätze mit Decken, immer zugänglich.'
  },

  // URL delle due Web App di Apps Script (vedi README, passo 3). Vuoti = demo con API simulata.
  api: {
    urlPubblico: '',
    urlPannello: ''
  },

  moduli: {
    camere: { modalita: 'interno', urlCai: null }, // interno | redirect_cai | off
    ristorazione: { attivo: true },
    extra: { attivo: true },
    mostraDisponibilita: true,
    mostraStimaPrezzo: true,
    conferma: { modalita: 'manuale', scadenzaLinkOre: 72 }, // automatica | manuale
    listaAttesa: { attivo: true, avvisaGestore: false }
  },

  prenotazione: {
    maxNotti: 14,
    maxPersonePerRichiesta: 20,
    anticipoMinimoGiorni: 0, // 0 = si può prenotare anche per oggi
    finestraGiorni: 365 // quanto avanti si può prenotare
  },

  /*
    Camere. prenotazione: "posto_letto" (si prenota il singolo posto, es. camerata)
    oppure "camera_intera" (si prenota la camera, es. doppia).
    capienza: posti letto (posto_letto) o numero di camere (camera_intera).
    personeMin / personeMax: per camera intera, quante persone per camera.
    Promozioni: tipo "percentuale" o "importo" (euro per persona per notte).
    cumulabile: true = si somma ad altre promozioni cumulabili.
    Regola: per ogni notte vince l'opzione che costa meno tra
    (a) la migliore promozione non cumulabile da sola e
    (b) tutte le cumulabili insieme (prima le percentuali, poi gli importi).
  */
  camere: [
    {
      id: 'camerata',
      prenotazione: 'posto_letto',
      capienza: 14,
      prezzoPersonaNotte: 38,
      nome: { it: 'Camerata', en: 'Dormitory', de: 'Matratzenlager' },
      descrizione: {
        it: 'Quattordici posti su un unico tavolato in legno, sotto il tetto.',
        en: 'Fourteen places on one wooden platform under the roof.',
        de: 'Vierzehn Plätze auf einem Holzpodest unter dem Dach.'
      },
      foto: [{ file: 'camerata.jpg', alt: { it: 'Camerata in legno chiaro con materassi, cuscini rossi e coperte blu', en: 'Light wood dormitory with mattresses, red pillows and blue blankets', de: 'Lager aus hellem Holz mit Matratzen, roten Kissen und blauen Decken' } }],
      inclusi: [
        { it: 'Coperte', en: 'Blankets', de: 'Decken' },
        { it: 'Colazione', en: 'Breakfast', de: 'Frühstück' }
      ],
      promozioni: [
        { dal: '2027-06-12', al: '2027-06-30', tipo: 'percentuale', valore: 10, cumulabile: false, etichetta: { it: 'Inizio stagione', en: 'Early season', de: 'Saisonbeginn' } }
      ]
    },
    {
      id: 'sei',
      prenotazione: 'posto_letto',
      capienza: 6,
      prezzoPersonaNotte: 45,
      nome: { it: 'Camera da sei', en: 'Six-bed room', de: 'Sechsbettzimmer' },
      descrizione: {
        it: 'Tre letti a castello in legno, finestra sul bosco.',
        en: 'Three wooden bunk beds, a window on the forest.',
        de: 'Drei Etagenbetten aus Holz, Fenster zum Wald.'
      },
      foto: [{ file: 'camera-sei.jpg', alt: { it: 'Camera con letti a castello in legno su tre lati', en: 'Room with wooden bunk beds on three sides', de: 'Zimmer mit Etagenbetten aus Holz an drei Seiten' } }],
      inclusi: [
        { it: 'Lenzuola', en: 'Sheets', de: 'Bettwäsche' },
        { it: 'Colazione', en: 'Breakfast', de: 'Frühstück' }
      ],
      promozioni: [
        { dal: '2027-09-01', al: '2027-09-26', tipo: 'importo', valore: 5, cumulabile: true, etichetta: { it: 'Settembre', en: 'September', de: 'September' } },
        { dal: '2027-09-15', al: '2027-09-26', tipo: 'percentuale', valore: 10, cumulabile: true, etichetta: { it: 'Fine stagione', en: 'Late season', de: 'Saisonende' } }
      ]
    },
    {
      id: 'quattro',
      prenotazione: 'camera_intera',
      capienza: 2,
      personeMin: 2,
      personeMax: 4,
      prezzoPersonaNotte: 52,
      nome: { it: 'Camera da quattro', en: 'Four-bed room', de: 'Vierbettzimmer' },
      descrizione: {
        it: 'Due letti a castello e una panca sotto la finestra. Si prenota intera.',
        en: 'Two bunk beds and a bench under the window. Booked as a whole room.',
        de: 'Zwei Etagenbetten und eine Bank unter dem Fenster. Nur als ganzes Zimmer.'
      },
      foto: [{ file: 'camera-quattro.jpg', alt: { it: 'Camera in legno chiaro con letti a castello e porta aperta sul prato', en: 'Light wood room with bunk beds and a door open to the meadow', de: 'Zimmer aus hellem Holz mit Etagenbetten und offener Tür zur Wiese' } }],
      inclusi: [
        { it: 'Lenzuola', en: 'Sheets', de: 'Bettwäsche' },
        { it: 'Colazione', en: 'Breakfast', de: 'Frühstück' },
        { it: 'Asciugamani', en: 'Towels', de: 'Handtücher' }
      ],
      promozioni: []
    }
  ],

  /*
    Servizi extra. unita: persona | persona_notte | prenotazione | notte
    disponibilita: quantita (numero nel Foglio, predefinito in quantitaPredefinita)
                   | illimitata | non_gestita (il gestore valuta)
  */
  extra: [
    {
      id: 'cestino', unita: 'persona', prezzo: 12, disponibilita: 'quantita', quantitaPredefinita: 20,
      nome: { it: 'Pranzo al sacco', en: 'Packed lunch', de: 'Lunchpaket' },
      descrizione: { it: 'Panino, frutta e acqua, pronto alle 7:30.', en: 'Sandwich, fruit and water, ready at 7:30.', de: 'Brot, Obst und Wasser, fertig um 7:30.' }
    },
    {
      id: 'doccia', unita: 'persona_notte', prezzo: 4, disponibilita: 'illimitata',
      nome: { it: 'Doccia calda', en: 'Hot shower', de: 'Warme Dusche' },
      descrizione: { it: 'Gettone da cinque minuti.', en: 'A five-minute token.', de: 'Münze für fünf Minuten.' }
    },
    {
      id: 'cane', unita: 'notte', prezzo: 0, disponibilita: 'non_gestita',
      nome: { it: 'Cane in camera', en: 'Dog in the room', de: 'Hund im Zimmer' },
      descrizione: { it: 'Solo nella camera da quattro, su richiesta.', en: 'Four-bed room only, on request.', de: 'Nur im Vierbettzimmer, auf Anfrage.' }
    }
  ],

  /*
    Ristorazione: colazione, pranzo, cena e tavolo fuori orario.
    giorni: 0 = domenica ... 6 = sabato. prezzoPersona: facoltativo, per la stima.
  */
  ristorazione: {
    colazione: { attivo: true, giorni: [0, 1, 2, 3, 4, 5, 6], fasce: [{ ora: '07:00', capienza: 40 }, { ora: '08:00', capienza: 40 }], prezzoPersona: null },
    pranzo: { attivo: true, giorni: [0, 2, 3, 4, 5, 6], fasce: [{ ora: '12:00', capienza: 50 }, { ora: '13:30', capienza: 50 }], prezzoPersona: null },
    cena: { attivo: true, giorni: [0, 1, 2, 3, 4, 5, 6], fasce: [{ ora: '19:00', capienza: 45 }], prezzoPersona: 28 },
    tavoloFuoriOrario: { attivo: true, giorni: [0, 2, 3, 4, 5, 6], fasce: ['15:00', '16:00', '17:00'], tavoliPerFascia: 3, personeMaxTavolo: 6 }
  },

  mail: {
    sogliaAvviso: 10, // mail rimaste sotto cui avvisare il gestore
    brevo: { attivo: false, mittente: '' } // la chiave API va nelle proprieta' dello script
  },

  privacy: {
    giorniConservazione: 30, // giorni dopo la data di fine soggiorno o del pasto
    titolare: 'Rifugio Larici di Mario Rossi', // ragione sociale del titolare del trattamento
    sede: 'Sentiero dei Larici, Pozza di Fassa (TN)',
    piva: 'IT00000000000'
  },

  antispam: {
    secondiMinimi: 4,
    richiestePerMailOra: 3,
    richiesteGlobaliMinuto: 20
  },

  // Testi della landing (italiano obbligatorio)
  landing: {
    sottotitolo: {
      it: 'Rifugio a 2.150 metri in Val di Ciampedie, aperto d\'estate e d\'inverno. Camere, cucina e un prato davanti.',
      en: 'A mountain hut at 2,150 metres in Val di Ciampedie, open in summer and winter. Rooms, a kitchen and a meadow in front.',
      de: 'Hütte auf 2.150 Metern im Val di Ciampedie, im Sommer und im Winter offen. Zimmer, Küche und eine Wiese davor.'
    },
    presentazione: {
      it: 'Siamo in quattro, da tre stagioni. Cuciniamo con il burro della malga sotto, spegniamo il generatore alle 22 e alle 6 c\'è già il caffè sul fuoco.',
      en: 'There are four of us, for three seasons now. We cook with butter from the dairy below, switch the generator off at 22:00 and by 6:00 the coffee is already on.',
      de: 'Wir sind zu viert, seit drei Saisonen. Wir kochen mit Butter von der Alm unten, schalten den Generator um 22 Uhr ab und um 6 Uhr steht der Kaffee schon auf dem Herd.'
    },
    comeArrivare: [
      { it: 'Da Vigo di Fassa con la funivia del Catinaccio, poi 40 minuti sul sentiero 540.', en: 'From Vigo di Fassa on the Catinaccio cable car, then 40 minutes on trail 540.', de: 'Von Vigo di Fassa mit der Catinaccio-Seilbahn, dann 40 Minuten auf Weg 540.' },
      { it: 'A piedi da Pozza di Fassa: 2 ore e 30 sul sentiero 545, 900 metri di dislivello.', en: 'On foot from Pozza di Fassa: 2 hours 30 on trail 545, 900 metres of ascent.', de: 'Zu Fuß von Pozza di Fassa: 2 Stunden 30 auf Weg 545, 900 Höhenmeter.' },
      { it: 'D\'inverno con le ciaspole dalla stazione a monte, 50 minuti.', en: 'In winter on snowshoes from the top station, 50 minutes.', de: 'Im Winter mit Schneeschuhen von der Bergstation, 50 Minuten.' }
    ],
    orari: [
      { giorni: { it: 'Colazione', en: 'Breakfast', de: 'Frühstück' }, ore: '7:00 – 9:00' },
      { giorni: { it: 'Cucina', en: 'Kitchen', de: 'Küche' }, ore: '12:00 – 14:30' },
      { giorni: { it: 'Cena', en: 'Dinner', de: 'Abendessen' }, ore: '19:00' },
      { giorni: { it: 'Silenzio', en: 'Quiet hours', de: 'Nachtruhe' }, ore: '22:00 – 6:00' }
    ],
    regolamento: [
      { it: 'Porta il sacco lenzuolo per la camerata: è obbligatorio.', en: 'Bring a sleeping bag liner for the dormitory: it is required.', de: 'Bring einen Hüttenschlafsack für das Lager mit: er ist Pflicht.' },
      { it: 'Gli scarponi restano all\'ingresso, ci sono le ciabatte.', en: 'Boots stay at the entrance, slippers are provided.', de: 'Bergschuhe bleiben am Eingang, Hausschuhe gibt es.' },
      { it: 'Si paga in contanti o con carta, al rifugio.', en: 'Pay in cash or by card, at the hut.', de: 'Bezahlt wird bar oder mit Karte, auf der Hütte.' },
      { it: 'Disdici almeno 48 ore prima, con una mail o su WhatsApp.', en: 'Cancel at least 48 hours ahead, by email or WhatsApp.', de: 'Storniere mindestens 48 Stunden vorher, per Mail oder WhatsApp.' }
    ],
    // Piatti mostrati nella landing (solo testo, prezzi indicativi)
    menu: [
      { nome: { it: 'Canederli ai funghi', en: 'Bread dumplings with mushrooms', de: 'Knödel mit Pilzen' }, prezzo: 14 },
      { nome: { it: 'Polenta e formaggio', en: 'Polenta and cheese', de: 'Polenta mit Käse' }, prezzo: 13 },
      { nome: { it: 'Kaiserschmarrn', en: 'Kaiserschmarrn', de: 'Kaiserschmarrn' }, prezzo: 11 },
      { nome: { it: 'Strudel di mele', en: 'Apple strudel', de: 'Apfelstrudel' }, prezzo: 6 }
    ],
    foto: {
      hero: { file: 'hero-baita-prato.jpg', alt: { it: 'Baita di legno in un prato dorato con le Dolomiti alle spalle', en: 'Wooden hut in a golden meadow with the Dolomites behind', de: 'Holzhütte auf einer goldenen Wiese vor den Dolomiten' } },
      arrivo: { file: 'sentiero-prati.jpg', alt: { it: 'Sentiero tra i prati verso le baite sotto una parete di roccia', en: 'Trail through meadows towards the huts below a rock face', de: 'Weg durch Wiesen zu den Hütten unter einer Felswand' } },
      cucina: [
        { file: 'canederli.jpg', alt: { it: 'Canederli con funghi di bosco su un piatto bianco', en: 'Bread dumplings with forest mushrooms on a white plate', de: 'Knödel mit Waldpilzen auf weißem Teller' } },
        { file: 'kaiserschmarrn.jpg', alt: { it: 'Kaiserschmarrn con frutti rossi e composta di mele', en: 'Kaiserschmarrn with red berries and apple sauce', de: 'Kaiserschmarrn mit roten Beeren und Apfelmus' } }
      ],
      rifugio: [
        { file: 'stube.jpg', alt: { it: 'Stube in legno con tavoli, sedie intagliate e finestre con tende rosse', en: 'Wooden parlour with tables, carved chairs and red-curtained windows', de: 'Holzstube mit Tischen, geschnitzten Stühlen und roten Vorhängen' } },
        { file: 'sala-finestra.jpg', alt: { it: 'Sala con tavolo lungo e una grande finestra sulla montagna', en: 'Room with a long table and a large window on the mountain', de: 'Raum mit langem Tisch und großem Fenster zum Berg' } }
      ],
      chiusura: { file: 'scarponi-fiori.jpg', alt: { it: 'Vecchi scarponi da montagna usati come vasi per fiori rosa', en: 'Old mountain boots used as pots for pink flowers', de: 'Alte Bergschuhe als Töpfe für rosa Blumen' } },
      prenota: { file: 'alpe-prati.jpg', alt: { it: 'Altopiano di prati verdi con le Dolomiti all\'orizzonte', en: 'Plateau of green meadows with the Dolomites on the horizon', de: 'Hochebene mit grünen Wiesen und den Dolomiten am Horizont' } }
    }
  }
};
