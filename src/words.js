// What a push alert says, in the reader's language. `n` is the friend's name.
const ago = { // for something that was written `m` minutes ago, where there was no signal
  en: (m) => (m < 90 ? `${m} min ago` : `${Math.round(m / 60)} hours ago`),
  el: (m) => (m < 90 ? `πριν ${m} λεπτά` : `πριν ${Math.round(m / 60)} ώρες`),
};
const WORDS = {
  en: {
    arrive: (n, d) => [`${n} arrived`, d.place],
    leave: (n, d) => [`${n} left`, d.place],
    checkin: (n, d) => [d.late ? `${n} · ${ago.en(d.late)}` : n, d.place ? `${d.text} · ${d.place}` : d.text],
    join: (n, d) => [`${n} joined ${d.group}`, 'They can now see everyone in the group.'],
    emoji: (n, d) => [`${n} ${d.e}`, 'Tap to answer'],
    nudge: (n) => [`${n} asks where you are`, 'Open Parea to send your location.'],
    sos: (n) => [`SOS from ${n}`, 'Needs help. Tap to see where.'],
    safe: (n) => [`${n} is OK`, 'The SOS is over.'],
    drill: (n) => [`SOS TEST from ${n}`, 'This is only a test. Nobody needs help.'],
    lapsed: (n) => [`${n}’s SOS ended by itself`, 'Twelve hours have passed and they didn’t press “I’m OK”. Find out how they are.'],
    lapsedMine: () => ['Your SOS ended by itself', 'It has been 12 hours. If you still need help, send it again.'],
    chat: (n, d) => (d.to ? [n, d.text] : [d.group, `${n}: ${d.text}`]),
    buzz: (n) => [`${n} is ringing your phone`, 'So that you can find it.'],
    late: (n, d) => [`${n} hasn’t arrived`, `${d.place}, by ${d.time}.${d.blind ? ' Their position is old or hidden, so it isn’t certain.' : ''}`],
    still: (n, d) => [`${n} hasn’t moved for ${d.hours} hours`, d.place ? `Still at ${d.place}.` : 'Tap to see where.'],
    shut: () => ['OwnTracks has stopped', 'Friends can’t see where you are. Open it once, then leave it without swiping it away.'],
  },
  el: {
    arrive: (n, d) => [`${n} έφτασε`, d.place],
    leave: (n, d) => [`${n} έφυγε`, d.place],
    checkin: (n, d) => [d.late ? `${n} · ${ago.el(d.late)}` : n, d.place ? `${d.text} · ${d.place}` : d.text],
    join: (n, d) => [`${n} μπήκε στην παρέα`, `${d.group}: βλέπει πλέον όλη την ομάδα.`],
    emoji: (n, d) => [`${n} ${d.e}`, 'Πάτα για να απαντήσεις'],
    nudge: (n) => [`${n} ρωτάει πού είσαι`, 'Άνοιξε το Parea για να σταλεί η θέση σου.'],
    sos: (n) => [`SOS · ${n}`, 'Χρειάζεται βοήθεια. Πάτα για να δεις πού είναι.'],
    safe: (n) => [`${n} είναι καλά`, 'Το SOS έληξε.'],
    drill: (n) => [`ΔΟΚΙΜΗ SOS · ${n}`, 'Είναι μόνο δοκιμή. Δεν χρειάζεται βοήθεια.'],
    lapsed: (n) => [`Το SOS έκλεισε μόνο του · ${n}`, 'Πέρασαν 12 ώρες και δεν πάτησε «Είμαι καλά». Μάθε αν είναι εντάξει.'],
    lapsedMine: () => ['Το SOS σου έκλεισε μόνο του', 'Πέρασαν 12 ώρες. Αν χρειάζεσαι ακόμα βοήθεια, στείλε το ξανά.'],
    chat: (n, d) => (d.to ? [n, d.text] : [d.group, `${n}: ${d.text}`]),
    buzz: (n) => [`${n} χτυπάει το κινητό σου`, 'Για να το βρεις.'],
    late: (n, d) => [`${n}: δεν έφτασε`, `${d.place}, ως τις ${d.time}.${d.blind ? ' Η θέση είναι παλιά ή κρυμμένη, οπότε δεν είναι σίγουρο.' : ''}`],
    still: (n, d) => [`${n}: χωρίς κίνηση ${d.hours} ώρες`, d.place ? `Ακόμα εκεί: ${d.place}.` : 'Πάτα για να δεις πού.'],
    shut: () => ['Το OwnTracks σταμάτησε', 'Οι φίλοι δεν βλέπουν πού είσαι. Άνοιξέ το μία φορά, και βγες χωρίς να το κλείσεις.'],
  },
};

export const words = (lang, type, name, data) => {
  const [title, body] = (WORDS[lang] || WORDS.en)[type](name, data);
  return { title, body };
};
