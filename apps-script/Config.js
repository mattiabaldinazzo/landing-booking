// FILE GENERATO da scripts/sync-shared.mjs: non modificarlo a mano, rilancia "npm run build".
var CONFIG = {
  "sito": {
    "url": "https://mattiabaldinazzo.github.io/landing-booking"
  },
  "rifugio": {
    "nome": "Rifugio Cima Esempio",
    "tipo": "rifugio",
    "indirizzo": {
      "via": "Sentiero delle Marmotte",
      "localita": "Val Fittizia",
      "comune": "Borgo di Prova",
      "provincia": "XX"
    },
    "quota": 2150,
    "coordinate": {
      "lat": 46.4,
      "lng": 11.6
    },
    "cin": "IT000XX0000000000",
    "codiceRegionale": "XX-000-0000",
    "telefono": "+39 000 000 0000",
    "mailGestore": "gestore@cimaesempio.example",
    "whatsapp": "390000000000",
    "fusoOrario": "Europe/Rome"
  },
  "lingue": [
    "it",
    "en",
    "de"
  ],
  "stagioni": [
    {
      "dal": "2026-12-20",
      "al": "2027-04-06",
      "nome": {
        "it": "Inverno",
        "en": "Winter",
        "de": "Winter"
      }
    },
    {
      "dal": "2027-06-12",
      "al": "2027-09-26",
      "nome": {
        "it": "Estate",
        "en": "Summer",
        "de": "Sommer"
      }
    }
  ],
  "api": {
    "urlPubblico": "",
    "urlPannello": ""
  },
  "moduli": {
    "camere": {
      "modalita": "interno",
      "urlCai": null
    },
    "ristorazione": {
      "attivo": true
    },
    "extra": {
      "attivo": true
    },
    "mostraDisponibilita": true,
    "mostraStimaPrezzo": true,
    "conferma": {
      "modalita": "manuale",
      "scadenzaLinkOre": 72
    },
    "listaAttesa": {
      "attivo": true,
      "avvisaGestore": false
    }
  },
  "prenotazione": {
    "maxNotti": 14,
    "maxPersonePerRichiesta": 20,
    "anticipoMinimoGiorni": 0,
    "finestraGiorni": 365
  },
  "camere": [
    {
      "id": "camerata",
      "prenotazione": "posto_letto",
      "capienza": 14,
      "prezzoPersonaNotte": 38,
      "nome": {
        "it": "Camerata",
        "en": "Dormitory",
        "de": "Matratzenlager"
      },
      "promozioni": [
        {
          "dal": "2027-06-12",
          "al": "2027-06-30",
          "tipo": "percentuale",
          "valore": 10,
          "cumulabile": false,
          "etichetta": {
            "it": "Inizio stagione",
            "en": "Early season",
            "de": "Saisonbeginn"
          }
        }
      ]
    },
    {
      "id": "sei",
      "prenotazione": "posto_letto",
      "capienza": 6,
      "prezzoPersonaNotte": 45,
      "nome": {
        "it": "Camera da sei",
        "en": "Six-bed room",
        "de": "Sechsbettzimmer"
      },
      "promozioni": [
        {
          "dal": "2027-09-01",
          "al": "2027-09-26",
          "tipo": "importo",
          "valore": 5,
          "cumulabile": true,
          "etichetta": {
            "it": "Settembre",
            "en": "September",
            "de": "September"
          }
        },
        {
          "dal": "2027-09-15",
          "al": "2027-09-26",
          "tipo": "percentuale",
          "valore": 10,
          "cumulabile": true,
          "etichetta": {
            "it": "Fine stagione",
            "en": "Late season",
            "de": "Saisonende"
          }
        }
      ]
    },
    {
      "id": "quattro",
      "prenotazione": "camera_intera",
      "capienza": 2,
      "personeMin": 2,
      "personeMax": 4,
      "prezzoPersonaNotte": 52,
      "nome": {
        "it": "Camera da quattro",
        "en": "Four-bed room",
        "de": "Vierbettzimmer"
      },
      "promozioni": []
    }
  ],
  "extra": [
    {
      "id": "cestino",
      "unita": "persona",
      "prezzo": 12,
      "disponibilita": "quantita",
      "quantitaPredefinita": 20,
      "nome": {
        "it": "Pranzo al sacco",
        "en": "Packed lunch",
        "de": "Lunchpaket"
      }
    },
    {
      "id": "doccia",
      "unita": "persona_notte",
      "prezzo": 4,
      "disponibilita": "illimitata",
      "nome": {
        "it": "Doccia calda",
        "en": "Hot shower",
        "de": "Warme Dusche"
      }
    },
    {
      "id": "cane",
      "unita": "notte",
      "prezzo": 0,
      "disponibilita": "non_gestita",
      "nome": {
        "it": "Cane in camera",
        "en": "Dog in the room",
        "de": "Hund im Zimmer"
      }
    }
  ],
  "ristorazione": {
    "colazione": {
      "attivo": true,
      "dalle": "07:00",
      "alle": "09:00",
      "giorni": [
        0,
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "fasce": [
        {
          "ora": "07:00",
          "capienza": 40
        },
        {
          "ora": "08:00",
          "capienza": 40
        }
      ],
      "prezzoPersona": null
    },
    "pranzo": {
      "attivo": true,
      "dalle": "12:00",
      "alle": "14:30",
      "giorni": [
        0,
        2,
        3,
        4,
        5,
        6
      ],
      "fasce": [
        {
          "ora": "12:00",
          "capienza": 50
        },
        {
          "ora": "13:30",
          "capienza": 50
        }
      ],
      "prezzoPersona": null
    },
    "cena": {
      "attivo": true,
      "dalle": "19:00",
      "alle": "21:00",
      "giorni": [
        0,
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "fasce": [
        {
          "ora": "19:00",
          "capienza": 45
        }
      ],
      "prezzoPersona": 28
    },
    "tavoloFuoriOrario": {
      "attivo": true,
      "dalle": "15:00",
      "alle": "18:00",
      "giorni": [
        0,
        2,
        3,
        4,
        5,
        6
      ],
      "fasce": [
        "15:00",
        "16:00",
        "17:00"
      ],
      "tavoliPerFascia": 3,
      "personeMaxTavolo": 6
    }
  },
  "mail": {
    "sogliaAvviso": 10,
    "brevo": {
      "attivo": false,
      "mittente": ""
    }
  },
  "privacy": {
    "giorniConservazione": 30
  },
  "antispam": {
    "secondiMinimi": 4,
    "richiestePerMailOra": 3,
    "richiesteGlobaliMinuto": 20
  }
};
