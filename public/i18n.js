// Every word in the app, in English and Greek, plus dates and distances.

const EN = {
  // welcome
  lead: 'See where your friends are, live. Only the people you invite, and only while you want to share.',
  start: 'Start a group', haveInvite: 'I have an invite', tryDemo: 'Look around first',
  codeTitle: 'Join with an invite', codeHint: 'Paste the link or type the 12-character code.', codeLabel: 'Invite link or code', next: 'Next',
  badcode: 'That invite doesn’t work. It may have been reset, so ask for a new one.', locked: 'Too many wrong codes. Try again in an hour.',
  full: 'This group is full (30 people).', crowded: 'This copy of Parea has reached its group limit.', badticket: 'That link was already used or has expired.', offlineErr: 'Couldn’t reach the server. Check your connection and try again.',
  joinTitle: 'Join {g}', joinWho: '{n} already here', youTitle: 'How friends will see you', name: 'Your name', groupName: 'Group name', groupHint: 'e.g. The usual suspects',
  colour: 'Your colour', photoAdd: 'Add a photo', photoChange: 'Change photo', photoRemove: 'Remove',
  promise: 'Everyone in the group sees your live location and your route from the last 24 hours. You can blur it, pause it or leave at any time.',
  create: 'Create group', join: 'Join group', back: 'Back', cancel: 'Cancel', close: 'Close', save: 'Save', done: 'Done',
  inApp: 'You opened this inside another app, where location often fails. Copy the link and open it in {b}.', copyLink: 'Copy link', copied: 'Copied',
  // location
  shareAsk: 'Share your location', shareWhy: 'Your phone will ask for permission. Choose “While using”.', shareOn: 'Turn on',
  blocked: 'Location is blocked for this site',
  blockedAndroid: 'Tap the icon left of the address bar, then Permissions, and allow Location. Then reload.',
  blockedIos: 'Open Settings, Privacy & Security, Location Services, Safari Websites, and choose “While Using”. Then reload.',
  blockedPc: 'Click the icon left of the address bar and allow Location. Then reload.',
  noGps: 'Looking for a signal…', viewOnly: 'Only viewing on this device', shareHere: 'Share from here',
  // tabs and people
  people: 'People', places: 'Places', activity: 'Activity', you: 'You', live: 'now', exact: 'Exact', rough: 'Rough', paused: 'Paused',
  sharingExact: 'Sharing your exact spot', sharingRough: 'Sharing roughly, within 1 km', sharingPaused: 'Nobody sees you', pausedUntil: 'Nobody sees you until {t}',
  noLoc: 'No location yet', roughHere: 'Around here, within 1 km', since: 'since {t}', hereSince: 'Here since {t}', moving: 'On the move, {s}', away: '{d} away', needsHelp: 'Needs help',
  alone: 'Just you so far', aloneWhy: 'Send the invite and they’ll appear on the map.', inviteBtn: 'Invite friends',
  bgCard: 'Friends only see you while Parea is open', bgCardWhy: 'Set up background sharing once, and it works with the phone locked too.', setUp: 'Set up', later: 'Later',
  pushCard: 'Know when friends arrive', pushCardWhy: 'Get an alert for arrivals, check-ins and SOS.', allow: 'Turn on alerts',
  offline: 'Offline. Showing the last known positions.', connecting: 'Connecting…',
  // person
  near: 'Near {s}', updated: 'Updated {t}', distance: 'From you', speed: 'Speed', battery: 'Battery', charging: 'charging', seen: 'Updated',
  directions: 'Directions', askWhere: 'Ask where they are', asked: 'Asked {n}', askedSilent: '{n} hasn’t turned on alerts and will see it next time.', askSoon: 'You just asked. Give it a minute.',
  nudged: '{n} asked where you are', route: 'Last 24 hours', routeOff: '{n} doesn’t keep a route.', routeNone: 'No route to show yet.', routeHidden: 'Hidden while {n} isn’t sharing exactly.',
  stop: 'Stopped here', stopNow: 'Here now', trip: '{d} trip', top: 'up to {s}', gap: 'No signal', removePerson: 'Remove from group', removeSure: 'Remove {n}? They lose access straight away.', remove: 'Remove', bgOn: 'Shares in the background',
  // places
  addPlace: 'Add a place', placesNone: 'Add home, uni or your regular café, and everyone hears when someone gets there.', nobody: 'Nobody here', hereNow: '{n} here', herePl: '{n} here',
  movePin: 'Move the map to the spot', placeName: 'Name', placeHint: 'e.g. Home', size: 'Size', deletePlace: 'Delete place', editPlace: 'Edit place',
  // activity
  actNone: 'Arrivals, check-ins and SOS will show up here.', today: 'Today', yesterday: 'Yesterday',
  evArrive: '{n} arrived at {p}', evLeave: '{n} left {p}', evJoin: '{n} joined', evLeft: '{n} left the group', evSos: '{n} sent an SOS', evSafe: '{n} is OK', evBattery: '{n}’s phone is at {b}%',
  // check-in and SOS
  checkin: 'Check in', checkinTo: 'Tell the group', q1: 'I’m here', q2: 'On my way', q3: 'Home safe', q4: 'Running late', message: 'Message', send: 'Send', sent: 'Sent',
  sos: 'SOS', sosTitle: 'Send an SOS to your group', sosWhy: 'Your friends get an urgent alert with your exact location, even if you’re paused.', sosHold: 'Hold to send', sosNote: 'This only reaches your friends. In danger, call 112.', call112: 'Call 112',
  sosOn: 'SOS sent. Your friends can see where you are.', sosEnd: 'I’m OK, end SOS', sosFrom: '{n} needs help', show: 'Show', showWhere: 'See where',
  // sharing dialog
  shareTitle: 'What friends see', mExact: 'Exact spot', mExactWhy: 'Live on the map, with arrivals and your route.', mRough: 'Rough area', mRoughWhy: 'Within about 1 km. No arrivals, no route.', mPause: 'Pause', mPauseWhy: 'You disappear from the map.',
  p1h: '1 hour', pTomorrow: 'Until morning', pOff: 'Until I turn it on',
  keepRoute: 'Keep my route for 24 hours', keepRouteWhy: 'Turning this off deletes it now.', bgRow: 'Background sharing', bgRowOff: 'Off: only while Parea is open', bgRowOn: 'On, last signal {t}', bgRowWait: 'Waiting for the first signal',
  // background dialog
  bgTitle: 'Share with the phone locked', bgWhy: 'Browsers stop when the screen locks. OwnTracks is a free, open-source app that keeps going and reports only to your group.',
  bg1: 'Install OwnTracks', bg2: 'Copy your private link', bg2Btn: 'Copy my link', bg2Why: 'Keep it to yourself. Whoever has it can report a location as you.',
  bg3: 'In OwnTracks, set it up', bg3And: 'Menu ☰ → Preferences → Connection. Set Mode to HTTP and paste the link into URL.', bg3Ios: 'Tap ⓘ top left → Settings. Set Mode to HTTP and paste the link into URL.',
  bg4: 'Allow location all the time', bg4And: 'Android settings → Apps → OwnTracks → Permissions → Location → Allow all the time. Also turn off battery optimisation for it.', bg4Ios: 'iPhone Settings → Apps → OwnTracks → Location → Always.',
  bg5: 'Back in OwnTracks, send one location', bg5Why: 'Tap the send button on its map. This page turns green when it arrives.', bgOk: 'It works. Friends see you with the phone locked.', bgStop: 'Stop background sharing', bgPause: 'Pausing in Parea pauses this too.', bgNew: 'Make a new link',
  // settings
  settings: 'Settings', profile: 'Name, colour, photo', alerts: 'Alerts on this phone', alertsOn: 'On', alertsOff: 'Off', alertsBlocked: 'Blocked in the browser’s settings', alertsIos: 'Add Parea to your Home Screen first', alertsNo: 'Not supported in this browser', aPlaces: 'Arrivals and departures', aCheckins: 'Check-ins', aSos: 'SOS and “Where are you?” always come through.',
  awake: 'Keep the screen on', awakeWhy: 'For drives, while Parea is open.', language: 'Language', theme: 'Map and colours', auto: 'Automatic', light: 'Light', dark: 'Dark',
  install: 'Install on this phone', installIos: 'In Safari tap Share, then “Add to Home Screen”. Open Parea from there and you’ll still be signed in.', otherDevice: 'Open on another device', otherWhy: 'Scan or open this link there. It works once, for 30 minutes.',
  privacy: 'Privacy', privacyText: 'Your location goes to the server that whoever set up this app runs on Cloudflare, and from there to your group. That person could technically read it. Routes are deleted after 24 hours and activity after 7 days. Leaving the group deletes everything about you straight away. The map comes from OpenFreeMap, which sees which area you look at, but not who is there.',
  group: 'Group', groups: 'Your groups', newGroup: 'New group', joinOther: 'Join another', rename: 'Rename', members: '{n} people', member1: '1 person', leave: 'Leave group', leaveSure: 'Leave {g}? Your location, route and check-ins are deleted.', admin: 'Admin',
  inviteTitle: 'Invite to {g}', inviteWhy: 'Anyone with this link can join and see everyone, so send it only to friends.', shareLink: 'Share link', newCode: 'Reset the link', newCodeSure: 'The old link stops working. People already in the group stay.', reset: 'Reset', inviteText: 'Join {g} on Parea:',
  removed: 'You’re no longer in {g}.', demoBar: 'Demo with made-up friends', demoEnd: 'Leave demo', noMap: 'The map can’t be drawn in this browser. The list still works.', me: 'You', fit: 'Show everyone', locate: 'Go to me', expand: 'Resize panel', menu: 'Choose group', together: '{n} together',
  // the Android app
  appGet: 'Get the Android app', appWhy: 'The Android app shares with the screen locked too, and brings you alerts.', appStep1: 'Download and install it', appStep1Why: 'Android asks you to allow installs from this browser. That’s normal for an app that isn’t on the Play Store.', appDownload: 'Download', appStep2: 'Sign in there', appStep2Why: 'Opens the app with you already in the group.', appOpen: 'Open in the app',
  nbWhy: 'Friends see you with the screen locked too. Android keeps a small notice up while it’s on.', nbLoc: 'Location', nbLocWhy: 'Choose “While using the app” and “Precise”.', nbAlerts: 'Alerts', nbAlertsWhy: 'For arrivals, check-ins and SOS.', nbAlways: 'Location all the time', nbAlwaysWhy: 'So it starts by itself after a reboot. Choose “Allow all the time”.', nbBattery: 'No battery limits', nbBatteryWhy: 'Otherwise Android may stop it after a while.', nbAllow: 'Allow', nbStart: 'Turn on', nbStop: 'Turn off', nbIsOn: 'On. Friends see you with the phone locked.', nbRow: 'Off: only while the app is open',
};

const EL = {
  lead: 'Δες πού είναι οι φίλοι σου, ζωντανά. Μόνο όσοι καλέσεις, και μόνο όσο θέλεις να μοιράζεσαι.',
  start: 'Φτιάξε παρέα', haveInvite: 'Έχω πρόσκληση', tryDemo: 'Ρίξε πρώτα μια ματιά',
  codeTitle: 'Μπες με πρόσκληση', codeHint: 'Βάλε το link ή γράψε τον κωδικό με τα 12 ψηφία.', codeLabel: 'Link ή κωδικός', next: 'Συνέχεια',
  badcode: 'Αυτή η πρόσκληση δεν ισχύει. Ίσως άλλαξε, ζήτα καινούρια.', locked: 'Πολλοί λάθος κωδικοί. Δοκίμασε ξανά σε μία ώρα.',
  full: 'Η παρέα είναι γεμάτη (30 άτομα).', crowded: 'Αυτό το Parea έφτασε το όριο σε παρέες.', badticket: 'Αυτό το link χρησιμοποιήθηκε ήδη ή έληξε.', offlineErr: 'Δεν βρέθηκε ο server. Δες τη σύνδεσή σου και ξαναδοκίμασε.',
  joinTitle: 'Μπες: {g}', joinWho: '{n} ήδη μέσα', youTitle: 'Πώς θα σε βλέπουν οι φίλοι σου', name: 'Το όνομά σου', groupName: 'Όνομα παρέας', groupHint: 'π.χ. Τα παιδιά',
  colour: 'Το χρώμα σου', photoAdd: 'Βάλε φωτογραφία', photoChange: 'Άλλαξε φωτογραφία', photoRemove: 'Αφαίρεση',
  promise: 'Όλοι στην παρέα βλέπουν ζωντανά τη θέση σου και τη διαδρομή σου των τελευταίων 24 ωρών. Τη θολώνεις, κάνεις παύση ή φεύγεις όποτε θέλεις.',
  create: 'Δημιουργία', join: 'Μπες στην παρέα', back: 'Πίσω', cancel: 'Άκυρο', close: 'Κλείσιμο', save: 'Αποθήκευση', done: 'Έτοιμο',
  inApp: 'Το άνοιξες μέσα από άλλη εφαρμογή, όπου η τοποθεσία συχνά δεν δουλεύει. Αντέγραψε το link και άνοιξέ το στο {b}.', copyLink: 'Αντιγραφή link', copied: 'Αντιγράφηκε',
  shareAsk: 'Μοιράσου τη θέση σου', shareWhy: 'Το κινητό θα ζητήσει άδεια. Διάλεξε «Κατά τη χρήση».', shareOn: 'Ενεργοποίηση',
  blocked: 'Η τοποθεσία είναι κλειστή για αυτό το site',
  blockedAndroid: 'Πάτα το εικονίδιο αριστερά από τη διεύθυνση, μετά Άδειες, και επίτρεψε την Τοποθεσία. Μετά κάνε ανανέωση.',
  blockedIos: 'Ρυθμίσεις, Απόρρητο και ασφάλεια, Υπηρεσίες τοποθεσίας, Ιστότοποι Safari, και διάλεξε «Κατά τη χρήση». Μετά κάνε ανανέωση.',
  blockedPc: 'Πάτα το εικονίδιο αριστερά από τη διεύθυνση και επίτρεψε την Τοποθεσία. Μετά κάνε ανανέωση.',
  noGps: 'Ψάχνω σήμα…', viewOnly: 'Μόνο προβολή σε αυτή τη συσκευή', shareHere: 'Μοιράσου από εδώ',
  people: 'Άτομα', places: 'Μέρη', activity: 'Νέα', you: 'Εσύ', live: 'τώρα', exact: 'Ακριβώς', rough: 'Περίπου', paused: 'Παύση',
  sharingExact: 'Φαίνεται ακριβώς πού είσαι', sharingRough: 'Φαίνεται περίπου, σε 1 χλμ.', sharingPaused: 'Δεν σε βλέπει κανείς', pausedUntil: 'Δεν σε βλέπει κανείς ως τις {t}',
  noLoc: 'Δεν έχει στείλει θέση', roughHere: 'Κάπου εδώ, σε 1 χλμ.', since: 'από τις {t}', hereSince: 'Εδώ από τις {t}', moving: 'Σε κίνηση, {s}', away: 'Στα {d}', needsHelp: 'Χρειάζεται βοήθεια',
  alone: 'Μόνο εσύ προς το παρόν', aloneWhy: 'Στείλε την πρόσκληση και θα εμφανιστούν στον χάρτη.', inviteBtn: 'Κάλεσε φίλους',
  bgCard: 'Σε βλέπουν μόνο όσο το Parea είναι ανοιχτό', bgCardWhy: 'Ρύθμισέ το μία φορά και δουλεύει και με κλειδωμένο κινητό.', setUp: 'Ρύθμιση', later: 'Αργότερα',
  pushCard: 'Μάθε πότε φτάνουν οι φίλοι σου', pushCardWhy: 'Ειδοποίηση για αφίξεις, check-in και SOS.', allow: 'Άνοιξε ειδοποιήσεις',
  offline: 'Εκτός σύνδεσης. Βλέπεις τις τελευταίες θέσεις.', connecting: 'Σύνδεση…',
  near: 'Κοντά: {s}', updated: 'Ενημέρωση {t}', distance: 'Από σένα', speed: 'Ταχύτητα', battery: 'Μπαταρία', charging: 'φορτίζει', seen: 'Ενημέρωση',
  directions: 'Οδηγίες', askWhere: 'Ρώτα πού είναι', asked: 'Στάλθηκε: {n}', askedSilent: '{n}: δεν έχει ειδοποιήσεις, θα το δει όταν ανοίξει το Parea.', askSoon: 'Μόλις ρώτησες. Περίμενε ένα λεπτό.',
  nudged: '{n} ρωτάει πού είσαι', route: 'Τελευταίες 24 ώρες', routeOff: '{n}: δεν κρατάει διαδρομή.', routeNone: 'Δεν υπάρχει διαδρομή ακόμα.', routeHidden: 'Κρυφή όσο {n} δεν μοιράζεται ακριβή θέση.',
  stop: 'Στάση', stopNow: 'Εδώ τώρα', trip: 'Διαδρομή {d}', top: 'έως {s}', gap: 'Χωρίς σήμα', removePerson: 'Αφαίρεση από την παρέα', removeSure: 'Να αφαιρεθεί: {n}; Χάνει αμέσως την πρόσβαση.', remove: 'Αφαίρεση', bgOn: 'Μοιράζεται στο παρασκήνιο',
  addPlace: 'Πρόσθεσε μέρος', placesNone: 'Βάλε το σπίτι, τη σχολή ή το στέκι σας, και μαθαίνετε όλοι πότε φτάνει κάποιος.', nobody: 'Κανείς εδώ', hereNow: 'Εδώ: {n}', herePl: 'Εδώ: {n}',
  movePin: 'Μετακίνησε τον χάρτη στο σημείο', placeName: 'Όνομα', placeHint: 'π.χ. Σπίτι', size: 'Μέγεθος', deletePlace: 'Διαγραφή μέρους', editPlace: 'Επεξεργασία μέρους',
  actNone: 'Εδώ θα φαίνονται αφίξεις, check-in και SOS.', today: 'Σήμερα', yesterday: 'Χθες',
  evArrive: '{n} έφτασε: {p}', evLeave: '{n} έφυγε: {p}', evJoin: '{n} μπήκε στην παρέα', evLeft: '{n} έφυγε από την παρέα', evSos: '{n} έστειλε SOS', evSafe: '{n} είναι καλά', evBattery: '{n}: μπαταρία στο {b}%',
  checkin: 'Check-in', checkinTo: 'Πες το στην παρέα', q1: 'Είμαι εδώ', q2: 'Έρχομαι', q3: 'Έφτασα σπίτι', q4: 'Θα αργήσω', message: 'Μήνυμα', send: 'Αποστολή', sent: 'Στάλθηκε',
  sos: 'SOS', sosTitle: 'Στείλε SOS στην παρέα', sosWhy: 'Οι φίλοι σου παίρνουν επείγουσα ειδοποίηση με την ακριβή σου θέση, ακόμα κι αν είσαι σε παύση.', sosHold: 'Κράτα το για αποστολή', sosNote: 'Φτάνει μόνο στους φίλους σου. Σε κίνδυνο, κάλεσε το 112.', call112: 'Κλήση 112',
  sosOn: 'Το SOS στάλθηκε. Οι φίλοι σου βλέπουν πού είσαι.', sosEnd: 'Είμαι καλά, τέλος SOS', sosFrom: '{n}: χρειάζεται βοήθεια', show: 'Δες', showWhere: 'Δες πού είναι',
  shareTitle: 'Τι βλέπουν οι φίλοι σου', mExact: 'Ακριβές σημείο', mExactWhy: 'Ζωντανά στον χάρτη, με αφίξεις και διαδρομή.', mRough: 'Περίπου', mRoughWhy: 'Σε ακτίνα 1 χλμ. Χωρίς αφίξεις και διαδρομή.', mPause: 'Παύση', mPauseWhy: 'Εξαφανίζεσαι από τον χάρτη.',
  p1h: '1 ώρα', pTomorrow: 'Ως το πρωί', pOff: 'Μέχρι να το ανοίξω',
  keepRoute: 'Κράτα τη διαδρομή μου για 24 ώρες', keepRouteWhy: 'Αν το κλείσεις, διαγράφεται αμέσως.', bgRow: 'Στο παρασκήνιο', bgRowOff: 'Κλειστό: μόνο όσο το Parea είναι ανοιχτό', bgRowOn: 'Ανοιχτό, τελευταίο σήμα {t}', bgRowWait: 'Περιμένω το πρώτο σήμα',
  bgTitle: 'Με κλειδωμένο το κινητό', bgWhy: 'Οι browsers σταματούν όταν κλειδώνει η οθόνη. Το OwnTracks είναι δωρεάν εφαρμογή ανοιχτού κώδικα που συνεχίζει και στέλνει μόνο στην παρέα σου.',
  bg1: 'Εγκατέστησε το OwnTracks', bg2: 'Αντέγραψε το προσωπικό σου link', bg2Btn: 'Αντιγραφή', bg2Why: 'Μην το δώσεις πουθενά. Όποιος το έχει μπορεί να στείλει θέση στο όνομά σου.',
  bg3: 'Ρύθμισέ το μέσα στο OwnTracks', bg3And: 'Μενού ☰ → Preferences → Connection. Βάλε Mode: HTTP και επικόλλησε το link στο URL.', bg3Ios: 'Πάτα ⓘ πάνω αριστερά → Settings. Βάλε Mode: HTTP και επικόλλησε το link στο URL.',
  bg4: 'Επίτρεψε την τοποθεσία πάντα', bg4And: 'Ρυθμίσεις Android → Εφαρμογές → OwnTracks → Άδειες → Τοποθεσία → Να επιτρέπεται πάντα. Κλείσε και τη βελτιστοποίηση μπαταρίας για αυτό.', bg4Ios: 'Ρυθμίσεις iPhone → Εφαρμογές → OwnTracks → Τοποθεσία → Πάντα.',
  bg5: 'Στείλε μία θέση από το OwnTracks', bg5Why: 'Πάτα το κουμπί αποστολής στον χάρτη του. Μόλις φτάσει, αυτό εδώ γίνεται πράσινο.', bgOk: 'Δουλεύει. Σε βλέπουν και με κλειδωμένο κινητό.', bgStop: 'Σταμάτα το παρασκήνιο', bgPause: 'Η παύση στο Parea σταματάει και αυτό.', bgNew: 'Φτιάξε νέο link',
  settings: 'Ρυθμίσεις', profile: 'Όνομα, χρώμα, φωτογραφία', alerts: 'Ειδοποιήσεις σε αυτό το κινητό', alertsOn: 'Ανοιχτές', alertsOff: 'Κλειστές', alertsBlocked: 'Κλειστές στις ρυθμίσεις του browser', alertsIos: 'Βάλε πρώτα το Parea στην οθόνη Αφετηρίας', alertsNo: 'Δεν υποστηρίζονται σε αυτόν τον browser', aPlaces: 'Αφίξεις και αναχωρήσεις', aCheckins: 'Check-in', aSos: 'Το SOS και το «Πού είσαι;» έρχονται πάντα.',
  awake: 'Κράτα την οθόνη ανοιχτή', awakeWhy: 'Για το αμάξι, όσο το Parea είναι ανοιχτό.', language: 'Γλώσσα', theme: 'Χάρτης και χρώματα', auto: 'Αυτόματα', light: 'Φωτεινά', dark: 'Σκούρα',
  install: 'Εγκατάσταση στο κινητό', installIos: 'Στο Safari πάτα Κοινή χρήση και μετά «Προσθήκη στην οθόνη Αφετηρίας». Άνοιξε το Parea από εκεί και θα είσαι ήδη μέσα.', otherDevice: 'Άνοιγμα σε άλλη συσκευή', otherWhy: 'Σκάναρε ή άνοιξε αυτό το link εκεί. Ισχύει μία φορά, για 30 λεπτά.',
  privacy: 'Απόρρητο', privacyText: 'Η θέση σου πάει στον server που τρέχει στο Cloudflare όποιος έστησε την εφαρμογή, και από εκεί στην παρέα σου. Τεχνικά, αυτός μπορεί να τη διαβάσει. Οι διαδρομές διαγράφονται σε 24 ώρες και τα νέα σε 7 ημέρες. Αν φύγεις από την παρέα, σβήνονται όλα αμέσως. Ο χάρτης έρχεται από το OpenFreeMap, που βλέπει ποια περιοχή κοιτάς, αλλά όχι ποιος είναι εκεί.',
  group: 'Παρέα', groups: 'Οι παρέες σου', newGroup: 'Νέα παρέα', joinOther: 'Μπες σε άλλη', rename: 'Μετονομασία', members: '{n} άτομα', member1: '1 άτομο', leave: 'Φύγε από την παρέα', leaveSure: 'Να φύγεις από: {g}; Η θέση, η διαδρομή και τα check-in σου διαγράφονται.', admin: 'Διαχειριστής',
  inviteTitle: 'Πρόσκληση: {g}', inviteWhy: 'Όποιος έχει το link μπορεί να μπει και να τους βλέπει όλους. Στείλ’ το μόνο σε φίλους.', shareLink: 'Στείλε το link', newCode: 'Άλλαξε το link', newCodeSure: 'Το παλιό link παύει να ισχύει. Όσοι είναι ήδη μέσα μένουν.', reset: 'Αλλαγή', inviteText: 'Μπες στην παρέα {g} στο Parea:',
  removed: 'Δεν είσαι πια στην παρέα {g}.', demoBar: 'Demo με φανταστικούς φίλους', demoEnd: 'Έξοδος', noMap: 'Ο χάρτης δεν ανοίγει σε αυτόν τον browser. Η λίστα δουλεύει κανονικά.', me: 'Εσύ', fit: 'Δείξε τους όλους', locate: 'Πήγαινε σε μένα', expand: 'Μέγεθος πίνακα', menu: 'Διάλεξε παρέα', together: '{n} μαζί',
  appGet: 'Πάρε την εφαρμογή Android', appWhy: 'Η εφαρμογή Android στέλνει τη θέση και με κλειδωμένη οθόνη, και φέρνει ειδοποιήσεις.', appStep1: 'Κατέβασε και εγκατέστησέ την', appStep1Why: 'Το Android θα ζητήσει να επιτρέψεις εγκαταστάσεις από αυτόν τον browser. Είναι φυσιολογικό για εφαρμογή εκτός Play Store.', appDownload: 'Λήψη', appStep2: 'Μπες από εκεί', appStep2Why: 'Ανοίγει την εφαρμογή και είσαι ήδη στην παρέα.', appOpen: 'Άνοιγμα στην εφαρμογή',
  nbWhy: 'Σε βλέπουν και με κλειδωμένη οθόνη. Όσο είναι ανοιχτό, το Android δείχνει μια μικρή ειδοποίηση.', nbLoc: 'Τοποθεσία', nbLocWhy: 'Διάλεξε «Κατά τη χρήση της εφαρμογής» και «Ακριβής».', nbAlerts: 'Ειδοποιήσεις', nbAlertsWhy: 'Για αφίξεις, check-in και SOS.', nbAlways: 'Τοποθεσία πάντα', nbAlwaysWhy: 'Για να ξεκινά μόνο του μετά από επανεκκίνηση. Διάλεξε «Να επιτρέπεται πάντα».', nbBattery: 'Χωρίς όριο μπαταρίας', nbBatteryWhy: 'Αλλιώς το Android μπορεί να το σταματήσει μετά από λίγο.', nbAllow: 'Επίτρεψε', nbStart: 'Άνοιξέ το', nbStop: 'Κλείσ’ το', nbIsOn: 'Ανοιχτό. Σε βλέπουν και με κλειδωμένο κινητό.', nbRow: 'Κλειστό: μόνο όσο η εφαρμογή είναι ανοιχτή',
};

const ALL = { en: EN, el: EL };
let lang = 'en';

export const guess = () => ((navigator.languages?.[0] || navigator.language || 'en').toLowerCase().startsWith('el') ? 'el' : 'en');
export const setLang = (l) => { lang = ALL[l] ? l : 'en'; document.documentElement.lang = lang; };
export const getLang = () => lang;
export const t = (key, vars) => (ALL[lang][key] ?? EN[key] ?? key).replace(/\{(\w)\}/g, (_, k) => vars?.[k] ?? '');
export const missing = () => [Object.keys(EN).filter((k) => !(k in EL)), Object.keys(EL).filter((k) => !(k in EN))];

const loc = () => (lang === 'el' ? 'el-GR' : 'en-GB');
export const clock = (ts) => new Date(ts).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', hour12: false });
export const far = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} ${lang === 'el' ? 'μ.' : 'm'}`
  : `${(m / 1000).toLocaleString(loc(), { maximumFractionDigits: m < 9950 ? 1 : 0 })} ${lang === 'el' ? 'χλμ.' : 'km'}`);
export const fast = (ms) => `${Math.round(ms * 3.6)} ${lang === 'el' ? 'χλμ/ώ' : 'km/h'}`;

/** "now", "4 min", "3 h", "Mon" … for how long ago something was. */
export function ago(ts, now) {
  const s = Math.max(0, (now - ts) / 1000), el = lang === 'el';
  if (s < 75) return t('live');
  if (s < 3570) return `${Math.round(s / 60)} ${el ? 'λεπ.' : 'min'}`;
  if (s < 84600) return `${Math.round(s / 3600)} ${el ? 'ώρ.' : 'h'}`;
  return new Date(ts).toLocaleDateString(loc(), { weekday: 'short' });
}

/** A clock time, with the weekday added only when it could be mistaken. */
export function when(ts, now) {
  return Math.abs(now - ts) < 12 * 36e5 ? clock(ts) : `${clock(ts)} (${new Date(ts).toLocaleDateString(loc(), { weekday: 'short' })})`;
}

export function day(ts, now) {
  const d = new Date(ts).toDateString();
  if (d === new Date(now).toDateString()) return t('today');
  if (d === new Date(now - 864e5).toDateString()) return t('yesterday');
  return new Date(ts).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
}

export function lasted(ms) {
  const m = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(m / 60), el = lang === 'el';
  if (!h) return `${m} ${el ? 'λεπ.' : 'min'}`;
  return `${h} ${el ? 'ώρ.' : 'h'}${m % 60 ? ` ${m % 60} ${el ? 'λεπ.' : 'min'}` : ''}`;
}
