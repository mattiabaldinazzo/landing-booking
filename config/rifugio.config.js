/*
  Configurazione del rifugio di esempio. TUTTI I DATI SONO INVENTATI (nome, luoghi, codici, contatti),
  servono solo per sviluppo e demo. Le foto sono segnaposto con licenza libera (vedi content/foto/crediti.json).

  Per un nuovo cliente copia questo file e cambia i valori. La build lo valida:
  se manca un campo obbligatorio si ferma con un messaggio in italiano.

  Regole generali
  - Date nel formato AAAA-MM-GG (es. 2027-06-15). Orari HH:MM.
  - Testi multilingua: oggetto { it, en, de, ... }. L'italiano è obbligatorio,
    le altre lingue sono facoltative: se manca una traduzione si usa l'italiano
    e la build lo segnala in console.
  - Prezzi in euro, numeri con il punto decimale (es. 42.5).
  - Nessun segreto in questo file: chiavi e segreti stanno nelle proprietà
    dello script Apps Script (vedi README).
*/
module.exports = {
  sito: {
    // URL pubblico del sito, senza barra finale. Con dominio proprio: "https://www.nomerifugio.it"
    url: 'https://mattiabaldinazzo.github.io/landing-booking',
    // Percorso base: "/" con dominio proprio, "/<nome-repo>/" su github.io
    basePath: '/landing-booking/',
    // Dominio personalizzato per GitHub Pages (crea il file CNAME). null se non c'è.
    dominio: null,
    // Peso massimo di ogni immagine generata, in KB
    immagini: { pesoMaxKb: 240, larghezze: [480, 800, 1200, 1600] }
  },

  rifugio: {
    nome: 'Rifugio Cima Esempio',
    tipo: 'rifugio', // rifugio | malga | agriturismo
    indirizzo: { via: 'Sentiero delle Marmotte', localita: 'Val Fittizia', comune: 'Borgo di Prova', provincia: 'XX' },
    quota: 2150,
    // Coordinate del rifugio: servono per il link "Apri la mappa" (Google Maps). Qui un punto inventato.
    coordinate: { lat: 46.4, lng: 11.6 },
    cin: 'IT000XX0000000000', // finto: il CIN vero lo assegna il Ministero del Turismo
    codiceRegionale: 'XX-000-0000', // finto
    telefono: '+39 000 000 0000',
    mailGestore: 'gestore@cimaesempio.example',
    whatsapp: '390000000000', // solo cifre, con prefisso internazionale, senza +
    fusoOrario: 'Europe/Rome'
  },

  // Lingue attive: "it" ed "en" sono sempre attive. Disponibili: it, en, de, fr, es, zh, ja
  lingue: ['it', 'en', 'de'],

  // Stagioni di apertura (più intervalli). Fuori stagione la prenotazione si chiude da sola.
  // nome: come appare nella card "Stagione" (es. Inverno, Estate)
  stagioni: [
    { dal: '2026-12-20', al: '2027-04-06', nome: { it: 'Inverno', en: 'Winter', de: 'Winter' } },
    { dal: '2027-06-12', al: '2027-09-26', nome: { it: 'Estate', en: 'Summer', de: 'Sommer' } }
  ],
  /*
    Pop-up al centro dello schermo (sfondo sfocato), che il visitatore chiude con un tocco.
    attivo: true/false per accenderlo o spegnerlo.
    quando: "fuori_stagione" (solo quando oggi è fuori dalle stagioni), "sempre", oppure "date" (tra dal e al).
    id: cambialo quando cambi il messaggio, così lo rivede anche chi aveva già chiuso quello vecchio.
    mostraRiapertura: aggiunge "Riapriamo il ..." con la prossima data di apertura.
    link: pulsante facoltativo (es. una pagina o un numero), null per nessun pulsante.
  */
  popup: {
    attivo: true,
    quando: 'fuori_stagione',
    dal: null,
    al: null,
    id: 'inverno-2026',
    titolo: { it: 'Il rifugio è chiuso', en: 'The hut is closed', de: 'Die Hütte ist geschlossen' },
    testo: {
      it: 'Il locale invernale resta aperto: 8 posti con coperte, sempre accessibile.',
      en: 'The winter room stays open: 8 places with blankets, always accessible.',
      de: 'Der Winterraum bleibt offen: 8 Plätze mit Decken, immer zugänglich.'
    },
    mostraRiapertura: true,
    link: null // es. { testo: { it: 'Chiamaci', en: 'Call us', de: 'Ruf uns an' }, href: 'tel:+390000000000' }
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
    giorni: 0 = domenica ... 6 = sabato. prezzoPersona: facoltativo, per il totale.
    dalle / alle: orario mostrato nella tabella "Orari" della sezione cucina.
  */
  ristorazione: {
    colazione: { attivo: true, dalle: '07:00', alle: '09:00', giorni: [0, 1, 2, 3, 4, 5, 6], fasce: [{ ora: '07:00', capienza: 40 }, { ora: '08:00', capienza: 40 }], prezzoPersona: null },
    pranzo: { attivo: true, dalle: '12:00', alle: '14:30', giorni: [0, 2, 3, 4, 5, 6], fasce: [{ ora: '12:00', capienza: 50 }, { ora: '13:30', capienza: 50 }], prezzoPersona: null },
    cena: { attivo: true, dalle: '19:00', alle: '21:00', giorni: [0, 1, 2, 3, 4, 5, 6], fasce: [{ ora: '19:00', capienza: 45 }], prezzoPersona: 28 },
    tavoloFuoriOrario: { attivo: true, dalle: '15:00', alle: '18:00', giorni: [0, 2, 3, 4, 5, 6], fasce: ['15:00', '16:00', '17:00'], tavoliPerFascia: 3, personeMaxTavolo: 6 }
  },

  mail: {
    sogliaAvviso: 10, // mail rimaste sotto cui avvisare il gestore
    brevo: { attivo: false, mittente: '' } // la chiave API va nelle proprietà dello script
  },

  privacy: {
    giorniConservazione: 30, // giorni dopo la data di fine soggiorno o del pasto
    titolare: 'Rifugio Cima Esempio di Nome Cognome', // ragione sociale del titolare del trattamento (finta)
    sede: 'Sentiero delle Marmotte, Borgo di Prova (XX)',
    piva: 'IT00000000000'
  },

  antispam: {
    secondiMinimi: 4,
    richiestePerMailOra: 3,
    richiesteGlobaliMinuto: 20
  },

  // Testi della landing (italiano obbligatorio)
  landing: {
    // Home: descrizione sotto il nome, sopra il carosello di foto
    descrizione: {
      it: 'Un rifugio a 2.150 metri, aperto d\'estate e d\'inverno. Dormi in camerata o in camera, mangi cucina di montagna e ti svegli con il prato davanti alla porta.',
      en: 'A mountain hut at 2,150 metres, open in summer and winter. Sleep in the dormitory or a room, eat mountain food and wake up to the meadow outside the door.',
      de: 'Eine Hütte auf 2.150 Metern, im Sommer und im Winter offen. Du schläfst im Lager oder im Zimmer, isst Bergküche und wachst mit der Wiese vor der Tür auf.'
    },
    // Sezione "Rifugio"
    presentazione: {
      it: 'Siamo in quattro, da tre stagioni. Cuciniamo con il burro della malga qui sotto, spegniamo il generatore alle 22 e alle 6 c\'è già il caffè sul fuoco.',
      en: 'There are four of us, for three seasons now. We cook with butter from the dairy below, switch the generator off at 22:00 and by 6:00 the coffee is already on.',
      de: 'Wir sind zu viert, seit drei Saisonen. Wir kochen mit Butter von der Alm unten, schalten den Generator um 22 Uhr ab und um 6 Uhr steht der Kaffee schon auf dem Herd.'
    },
    // Sezione "Come arrivare"
    arrivo: {
      descrizione: {
        it: 'Il rifugio non si raggiunge in auto. Lasci la macchina al parcheggio di valle e sali a piedi, con la funivia o, d\'inverno, con le ciaspole.',
        en: 'The hut cannot be reached by car. Leave the car at the valley car park and walk up, take the cable car or, in winter, go on snowshoes.',
        de: 'Die Hütte ist nicht mit dem Auto erreichbar. Lass das Auto am Talparkplatz und geh zu Fuß, nimm die Seilbahn oder im Winter Schneeschuhe.'
      },
      percorsi: [
        { it: 'Con la funivia di valle fino alla stazione a monte, poi 40 minuti sul sentiero A.', en: 'Take the valley cable car to the top station, then 40 minutes on trail A.', de: 'Mit der Talseilbahn zur Bergstation, dann 40 Minuten auf Weg A.' },
        { it: 'A piedi dal parcheggio di valle: 2 ore e 30 sul sentiero B, 900 metri di dislivello.', en: 'On foot from the valley car park: 2 hours 30 on trail B, 900 metres of ascent.', de: 'Zu Fuß vom Talparkplatz: 2 Stunden 30 auf Weg B, 900 Höhenmeter.' },
        { it: 'D\'inverno con le ciaspole dalla stazione a monte, 50 minuti.', en: 'In winter on snowshoes from the top station, 50 minutes.', de: 'Im Winter mit Schneeschuhen von der Bergstation, 50 Minuten.' }
      ],
      // Mappa scaricabile: metti il file in content/download/ e scrivi qui il nome (qualsiasi formato). null = nessun pulsante.
      mappaScaricabile: 'mappa-sentieri.png'
    },
    // Orari del rifugio: mostrati nella sezione "Rifugio" e nel footer
    orari: [
      { giorni: { it: 'Colazione', en: 'Breakfast', de: 'Frühstück' }, ore: '7:00 – 9:00' },
      { giorni: { it: 'Cucina', en: 'Kitchen', de: 'Küche' }, ore: '12:00 – 14:30' },
      { giorni: { it: 'Cena', en: 'Dinner', de: 'Abendessen' }, ore: '19:00' },
      { giorni: { it: 'Silenzio', en: 'Quiet hours', de: 'Nachtruhe' }, ore: '22:00 – 6:00' }
    ],
    // Sezione "Camere e prezzi"
    camereDescrizione: {
      it: 'Tre tipologie, dalla camerata alla camera da quattro. Si dorme nel legno, con coperte calde e il silenzio della montagna.',
      en: 'Three room types, from the dormitory to the four-bed room. You sleep in wood, with warm blankets and the quiet of the mountain.',
      de: 'Drei Zimmerarten, vom Lager bis zum Vierbettzimmer. Du schläfst in Holz, mit warmen Decken und der Ruhe der Berge.'
    },
    regolamento: [
      { it: 'Porta il sacco lenzuolo per la camerata: è obbligatorio.', en: 'Bring a sleeping bag liner for the dormitory: it is required.', de: 'Bring einen Hüttenschlafsack für das Lager mit: er ist Pflicht.' },
      { it: 'Gli scarponi restano all\'ingresso, ci sono le ciabatte.', en: 'Boots stay at the entrance, slippers are provided.', de: 'Bergschuhe bleiben am Eingang, Hausschuhe gibt es.' },
      { it: 'Si paga in contanti o con carta, al rifugio.', en: 'Pay in cash or by card, at the hut.', de: 'Bezahlt wird bar oder mit Karte, auf der Hütte.' },
      { it: 'Disdici almeno 48 ore prima, con una mail o su WhatsApp.', en: 'Cancel at least 48 hours ahead, by email or WhatsApp.', de: 'Storniere mindestens 48 Stunden vorher, per Mail oder WhatsApp.' }
    ],
    // Sezione "In cucina"
    cucina: {
      descrizione: {
        it: 'Cucina di montagna fatta qui: canederli, polenta, dolci della casa. Ingredienti delle malghe vicine.',
        en: 'Mountain food made here: dumplings, polenta, home-made desserts. Ingredients from the nearby dairies.',
        de: 'Bergküche aus eigener Hand: Knödel, Polenta, hausgemachte Süßspeisen. Zutaten von den Almen in der Nähe.'
      },
      // Menu con prezzi: attivo false per nasconderlo dalla sezione
      menu: {
        attivo: true,
        piatti: [
          { nome: { it: 'Canederli ai funghi', en: 'Bread dumplings with mushrooms', de: 'Knödel mit Pilzen' }, prezzo: 14 },
          { nome: { it: 'Polenta e formaggio', en: 'Polenta and cheese', de: 'Polenta mit Käse' }, prezzo: 13 },
          { nome: { it: 'Kaiserschmarrn', en: 'Kaiserschmarrn', de: 'Kaiserschmarrn' }, prezzo: 11 },
          { nome: { it: 'Strudel di mele', en: 'Apple strudel', de: 'Apfelstrudel' }, prezzo: 6 }
        ]
      }
    },
    foto: {
      // Carosello della home: da 3 a 8 foto
      galleria: [
        { file: 'hero-baita-prato.jpg', alt: { it: 'Baita di legno in un prato dorato con le montagne alle spalle', en: 'Wooden hut in a golden meadow with mountains behind', de: 'Holzhütte auf einer goldenen Wiese vor den Bergen' } },
        { file: 'alpe-prati.jpg', alt: { it: 'Altopiano di prati verdi con le montagne all\'orizzonte', en: 'Plateau of green meadows with mountains on the horizon', de: 'Hochebene mit grünen Wiesen und Bergen am Horizont' } },
        { file: 'scarponi-fiori.jpg', alt: { it: 'Vecchi scarponi da montagna usati come vasi per fiori rosa', en: 'Old mountain boots used as pots for pink flowers', de: 'Alte Bergschuhe als Töpfe für rosa Blumen' } }
      ],
      // Carosello della sezione cucina (da 1 a 8 foto)
      cucina: [
        { file: 'canederli.jpg', alt: { it: 'Canederli con funghi di bosco su un piatto bianco', en: 'Bread dumplings with forest mushrooms on a white plate', de: 'Knödel mit Waldpilzen auf weißem Teller' } },
        { file: 'kaiserschmarrn.jpg', alt: { it: 'Kaiserschmarrn con frutti rossi e composta di mele', en: 'Kaiserschmarrn with red berries and apple sauce', de: 'Kaiserschmarrn mit roten Beeren und Apfelmus' } }
      ],
      // Carosello della sezione rifugio (da 1 a 8 foto)
      rifugio: [
        { file: 'stube.jpg', alt: { it: 'Stube in legno con tavoli, sedie intagliate e finestre con tende rosse', en: 'Wooden parlour with tables, carved chairs and red-curtained windows', de: 'Holzstube mit Tischen, geschnitzten Stühlen und roten Vorhängen' } },
        { file: 'sala-finestra.jpg', alt: { it: 'Sala con tavolo lungo e una grande finestra sulla montagna', en: 'Room with a long table and a large window on the mountain', de: 'Raum mit langem Tisch und großem Fenster zum Berg' } }
      ]
    }
  }
};
