// What a push alert says, in the reader's language. `n` is the friend's name.
const WORDS = {
  en: {
    arrive: (n, d) => [`${n} arrived`, d.place],
    leave: (n, d) => [`${n} left`, d.place],
    checkin: (n, d) => [n, d.place ? `${d.text} · ${d.place}` : d.text],
    join: (n, d) => [`${n} joined ${d.group}`, 'They can now see everyone in the group.'],
    emoji: (n, d) => [`${n} ${d.e}`, 'Tap to answer'],
    nudge: (n) => [`${n} asks where you are`, 'Open Parea to send your location.'],
    sos: (n) => [`SOS from ${n}`, 'Needs help. Tap to see where.'],
    safe: (n) => [`${n} is OK`, 'The SOS is over.'],
  },
  el: {
    arrive: (n, d) => [`${n} έφτασε`, d.place],
    leave: (n, d) => [`${n} έφυγε`, d.place],
    checkin: (n, d) => [n, d.place ? `${d.text} · ${d.place}` : d.text],
    join: (n, d) => [`${n} μπήκε στην παρέα`, `${d.group}: βλέπει πλέον όλη την ομάδα.`],
    emoji: (n, d) => [`${n} ${d.e}`, 'Πάτα για να απαντήσεις'],
    nudge: (n) => [`${n} ρωτάει πού είσαι`, 'Άνοιξε το Parea για να σταλεί η θέση σου.'],
    sos: (n) => [`SOS · ${n}`, 'Χρειάζεται βοήθεια. Πάτα για να δεις πού είναι.'],
    safe: (n) => [`${n} είναι καλά`, 'Το SOS έληξε.'],
  },
};

export const words = (lang, type, name, data) => {
  const [title, body] = (WORDS[lang] || WORDS.en)[type](name, data);
  return { title, body };
};
