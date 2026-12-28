// Every word in the app, in English and Greek, plus dates and distances.

const EN = {
  // welcome
  lead: 'See where your friends are, live. Only the people you invite, and only while you want to share.',
  start: 'Start a group', haveInvite: 'I have a code or link', tryDemo: 'Look around first',
  codeTitle: 'Join a group', codeHint: 'Type the 4 digits your friend sees under “Invite”.', codeLabel: 'Invite link', next: 'Next',
  badcode: 'That invite doesn’t work. It may have been reset, so ask for a new one.', locked: 'Too many wrong codes. Try again in an hour.',
  full: 'This group is full (30 people).', crowded: 'This copy of Parea has reached its group limit.', badticket: 'That link was already used or has expired.', offlineErr: 'Couldn’t reach the server. Check your connection and try again.',
  joinTitle: 'Join {g}', youTitle: 'How friends will see you', name: 'Your name', groupName: 'Group name', groupHint: 'e.g. The usual suspects',
  colour: 'Your colour', photoAdd: 'Add a photo', photoChange: 'Change photo', photoRemove: 'Remove',
  promise: 'Everyone in the group sees your live location{d}. You can blur it, pause it or leave at any time.', promise1: ' and your route from the last 24 hours', promise5: ' and where you were in the last 5 days',
  create: 'Create group', join: 'Join group', back: 'Back', cancel: 'Cancel', close: 'Close', save: 'Save', 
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
  noLoc: 'No location yet', roughHere: 'Around here, within 1 km', aboutHere: 'Around here, within {d}', since: 'since {t}', hereSince: 'Here since {t}', moving: 'On the move, {s}', away: '{d} away', needsHelp: 'Needs help',
  alone: 'Just you so far', aloneWhy: 'Send the invite and they’ll appear on the map.', inviteBtn: 'Invite friends',
  bgCard: 'Friends only see you while Parea is open', bgCardWhy: 'Set it up once, and it works with the phone locked too. That is also how an SOS can ring when the app is closed.', setUp: 'Set up', later: 'Later',
  deafCard: 'An SOS can’t ring here', deafWhy: 'If a friend sends an SOS while Parea is closed, you won’t know. Turn on alerts.', deafApp: 'Parea’s alerts are switched off in Android. If a friend sends an SOS, you won’t know.', deafIos: 'If a friend sends an SOS, you won’t know. Add Parea to your Home Screen and open it from there: that is where alerts work on an iPhone.', deafBlocked: 'If a friend sends an SOS, you won’t know. Tap the icon left of the address bar, then Permissions, and allow Notifications.', deafBlockedIos: 'If a friend sends an SOS, you won’t know. Open Settings, Notifications, Parea, and allow them.',
  pushCard: 'Know when friends arrive', pushCardWhy: 'Get an alert for arrivals, check-ins and SOS.', allow: 'Turn on alerts',
  offline: 'Offline. Showing the last known positions.', connecting: 'Connecting…',
  // person
  near: 'Near {s}', nearly: 'near {s}', accuracy: 'Accuracy', updated: 'Updated {t}', distance: 'From you', speed: 'Speed', battery: 'Battery', charging: 'charging', seen: 'Position',
  directions: 'Directions', askWhere: 'Ask where they are', asked: 'Asked {n}', askedSilent: '{n} hasn’t turned on alerts and will see it next time.', askSoon: 'You just asked. Give it a minute.',
  nudged: '{n} asked where you are', history: 'History', routeOff: '{n} doesn’t keep a route.', histNone: 'Nothing for this day.', histShort: 'They keep 24 hours of history.', histMine: 'You keep 24 hours. You can change it under “What friends see”.', byWalk: 'On foot, {d}', byRun: 'Running, {d}', byBike: 'By bike, {d}', byCar: 'By car, {d}', routeHidden: 'Hidden while {n} isn’t sharing exactly.',
  stop: 'Stopped here', stopNow: 'Here now', trip: '{d} trip', top: 'up to {s}', gap: 'No signal', removePerson: 'Remove from group', removeSure: 'Remove {n}? They lose access straight away, the places they added are deleted, and the invite changes so they can’t use the old one.', remove: 'Remove', 
  // places
  addPlace: 'Add a place', placesNone: 'Add home, uni or your regular café, and everyone hears when someone gets there.', nobody: 'Nobody here', hereNow: '{n} here', herePl: '{n} here',
  movePin: 'Move the map to the spot', placeName: 'Name', placeHint: 'e.g. Home', size: 'Size', deletePlace: 'Delete place', editPlace: 'Edit place',
  // activity
  actNone: 'Arrivals, check-ins and SOS will show up here.', today: 'Today', yesterday: 'Yesterday',
  evArrive: '{n} arrived at {p}', evLeave: '{n} left {p}', evJoin: '{n} joined', evLeft: '{n} left the group', evSos: '{n} sent an SOS', evSafe: '{n} is OK', evLapsed: '{n}’s SOS ended by itself after 12 hours. They didn’t press “I’m OK”.', sosLapsed: 'Your SOS ended by itself after 12 hours. If you still need help, send it again.', evBattery: '{n}’s phone is at {b}%',
  // check-in and SOS
  checkin: 'Check in', checkinTo: 'Tell the group', q1: 'I’m here', q2: 'On my way', q3: 'Home safe', q4: 'Running late', message: 'Message', send: 'Send', sent: 'Sent',
  sos: 'SOS', sosTitle: 'Send an SOS to your group', sosWhy: 'Your friends get an urgent alert with your exact location, even if you’re paused.', sosHold: 'Hold to send', sosNote: 'It goes only to your friends and needs a connection. You’ll see where it rang and who has seen it.', 
  reachAll: 'It can ring on everybody’s phone.', reachNot: 'It can’t ring for: {n}.', reachNobody: 'Right now it can’t ring for anybody: {n}. Call someone.', reachOffline: 'There is no connection. The SOS goes out as soon as there is.', reachAlone: 'There is nobody else in this group.',
  whyDnd: '“Do not disturb”', dndThere: '“Do not disturb” is on there: only a notice, without a sound.', softBattery: 'Battery limits are on: Android may stop it.', softFull: 'It rings, but the red screen doesn’t come up while the phone is locked.',
  softOld: 'An old version: it should be updated.', softSlow: 'Google can’t wake it up: in deep sleep it may be up to 12 minutes late.', slowTitle: 'Google can’t wake this phone up', slowWhy: 'In deep sleep an SOS may be up to 12 minutes late here. Where Google’s services are there, this puts itself right within a minute.',
  trialGoogle: 'Google’s wake-up came after {s} s.', trialNoGoogle: 'Google hasn’t woken this phone up: in deep sleep an SOS may be late.', softIos: 'iPhone: it may not be heard on silent.', softWeb: 'In a browser: an ordinary notice, not heard on silent.', softPage: 'Only while Parea is open there.',
  rollSaw: 'Has seen it', rollRings: 'It is ringing there. Not seen yet.', rollShown: 'The notice is there.', rollSent: 'Sent. That phone hasn’t answered yet, so it goes out again and again.',
  rollOk: 'Rings loudly, on silent too', softWebMine: 'Only an ordinary notice comes here', softWebWhy: 'Only the Android app also rings on silent.', iosMute: 'On silent an iPhone makes no sound',
  iosMuteWhy: 'Only Apple can allow that, to apps from the App Store. See that sounds are on: Settings → Notifications → Parea → Sounds.', fullTitle: 'Red screen while locked',
  fullWhy: 'Since Android 14 it has to be allowed. Without it an SOS rings, but the locked screen shows only a notice.', dndTitle: '“Do not disturb” is on',
  dndWhy: 'Until you switch it off, an SOS shows a notice here without a sound.', trialBtn: 'Try it on this phone in 10 seconds', trialSoon: 'In {s} … Lock the phone, or put it on silent.', trialSent: 'On its way …',
  trialRang: 'It rang here, after {s} s.', trialDnd: 'It made no sound: “Do not disturb” is on.', trialNot: 'It hasn’t rung here. See above what is missing.', trialTitle: 'This is how an SOS comes',
  trialMine: 'You are trying it out. Nobody else hears it.', readyTitle: 'Ready for an SOS?', readyMine: 'This phone', readyAll: 'The others', readyOk: 'An SOS rings loudly here, on silent too',
  readyWhen: 'Not with “Do not disturb”, without internet, or after “Force stop” in the app’s settings.', eachTitle: 'Where your SOS has reached',
  awayWhy: '“No signal” can mean: switched off, no internet, or Parea was stopped with “Force stop”. Then nothing can wake it up: call them.', sosEach: 'Each of them', sosShown: 'A notice, perhaps without a sound, at: {n}.',
  reachMost: 'It reaches everybody, but not everywhere as an alarm.', shutToggle: 'SOS with the app closed', shutToggleWhy: 'Only friends’ SOS come in. Your position isn’t sent.',
  whyNone: 'no alerts', whyOff: 'alerts switched off on the phone', whyAway: 'no signal since {t}', whyAwayLong: 'no signal',
  drill: 'Test: see where it rings', drillTitle: 'Test SOS', drillWhy: 'It rings once on your friends’ phones and says TEST. It doesn’t send your location, and it doesn’t start an SOS.', drillNow: 'Send a test', drillSent: 'Sent. Each phone that rings says so here.',
  drillRang: 'It rang', drillCant: 'It can’t ring', drillOld: 'Has an older version of the app. There it is only an ordinary notice.', drillWait: 'Waiting…', drillSilent: 'No answer. The phone may be off or without a signal.', drillFrom: 'SOS TEST from {n}. Nobody needs help.', drillSoon: 'You’ve just sent a test. Give it a minute.', evDrill: '{n} tested the SOS',
  sosEnd: 'I’m OK', sosFrom: '{n} needs help', show: 'Show', showWhere: 'See where',
  // sharing dialog
  shareTitle: 'What friends see', mExact: 'Exact spot', mExactWhy: 'Live on the map, with arrivals and your route.', mRough: 'Rough area', mRoughWhy: 'Within about 1 km. No arrivals, no route. The exact spot never leaves this phone.', mRoughOt: 'Within about 1 km. No arrivals, no route. With OwnTracks the exact spot does reach the server, which blurs it there.', mPauseOt: 'You disappear from the map. OwnTracks goes on sending, and the server throws it away.', mPause: 'Pause', mPauseWhy: 'You disappear from the map and the GPS goes off.',
  sharingSos: 'While the SOS is on, they see exactly where you are', sharingVague: 'They only see roughly where you are', sosVague: 'They only see roughly where you are: this phone gives no precise location.',
  vagueCard: 'Your phone only gives a rough location', vagueWhy: 'It can be off by kilometres, also in an SOS. Choose “Precise”.', vagueIos: 'It can be off by kilometres, also in an SOS. Open Settings, Privacy & Security, Location Services, Safari Websites, and turn on “Precise Location”.', vagueAndroid: 'It can be off by kilometres, also in an SOS. Tap the icon left of the address bar, then Permissions, Location, and turn on “Use precise location”.', afterSos: 'The SOS shows exactly where you are. What you choose here starts when you press “I’m OK”.',
  p1h: '1 hour', pTomorrow: 'Until morning', pOff: 'Until I turn it on',
  keep0: 'Off', keep1: '24 hours', keep5: '5 days', keepWhy: 'How far back your group can see where you were. If you choose less, the rest is deleted right away.', histCard: '5 days of history?', histCardWhy: 'Your group would see where you were in the last 5 days, instead of 24 hours. You can change it any time under “What friends see”.', histYes: 'OK, 5 days', histNo: 'Only 24 hours', bgRow: 'Background sharing', bgRowOff: 'Off: only while Parea is open', bgRowOn: 'On, last signal {t}', bgRowWait: 'Waiting for the first signal',
  // background dialog
  bgTitle: 'Share with the phone locked', bgWhy: 'Browsers stop when the screen locks. OwnTracks is a free, open-source app that keeps going and reports only to your group.',
  bg2Btn: 'Copy my link', bg2Why: 'Keep it to yourself. Whoever has it can report a location as you.', bgNew: 'Make a new link', slowCard: 'Friends see you hours late', slowWhy: 'OwnTracks reports only after you’ve moved more than 500 metres. Open it and tap “Move” at the top of its map: then it reports all the time. It takes more battery.',
  bg4: 'Allow location all the time', bg4Ios: 'iPhone Settings → Apps → OwnTracks → Location → Always, with Precise Location on.',
  ot1: 'Install OwnTracks and open it', ot1Why: 'When it asks about your location, tap “Allow While Using App”.', ot2: 'Let Parea set it up', ot2Why: 'In OwnTracks tap ⓘ top left → Settings. At the very bottom, on the right of “Remote Control”, tap ⓘ, switch on “Allow external configuration” and tap Continue.', ot3: 'Come back here and tap the button', ot3Btn: 'Set it up', ot3Why: 'OwnTracks opens and shows what is going to change. Tap Continue: your link, “Move”, and a position every minute or every 40 metres go in by themselves.', otEnd: 'Within a minute it has to say here that it reports. Then go to the Home Screen, but don’t swipe OwnTracks away: that stops it. “Move” takes more battery. The switch from step 2 can go off again afterwards.', otHand: 'By hand, without the button', otHandWhy: 'In OwnTracks: ⓘ → Settings. Mode: HTTP. URL: the link from here. locatorInterval: 60. locatorDisplacement: 40. Then tap “Move” at the top of its map.', otSends: 'It reports. Last signal {t}', otShut: 'Open it once, then go to the Home Screen without swiping it away.', otMove: 'It is on “Move”', otMoveNo: 'It isn’t on “Move”', otMoveWhy: 'Tap “Move” at the top of its map. Otherwise it reports only after 500 metres, and says nothing for hours.', otExact: 'Precise Location', otAsk: 'Not known yet: OwnTracks tells it once step 3 is done.', tuneCard: 'Your iPhone could report more often', tuneWhy: 'By itself OwnTracks reports every three minutes or every 200 metres. In two steps Parea sets it to one minute or 40 metres.',
  shutCard: 'OwnTracks has stopped', shutWhy: 'Open it once, then go to the Home Screen without swiping it away. Last signal {t}', bgNewSure: 'Your OwnTracks has the link from before. With a new one it stops reporting, until you paste that in there too.', bgStop: 'Stop background sharing', bgPause: 'Pausing in Parea pauses this too.',
  // settings
  settings: 'Settings', profile: 'Name, photo, phone number', alerts: 'Alerts on this phone', alertsOn: 'On', alertsOff: 'Off', alertsBlocked: 'Blocked in the browser’s settings', alertsIos: 'Add Parea to your Home Screen first', alertsNo: 'Not supported in this browser', aPlaces: 'Arrivals and departures', aCheckins: 'Check-ins and emoji', aSos: 'SOS and “Where are you?” always come through.',
  awake: 'Keep the screen on', awakeWhy: 'For drives, while Parea is open.', language: 'Language', theme: 'Map and colours', auto: 'Automatic', light: 'Light', dark: 'Dark',
  install: 'Install on this phone', installIos: 'In Safari tap Share, then “Add to Home Screen”. Open Parea from there and you’ll still be signed in.', otherDevice: 'Open on another device', otherWhy: 'Scan or open this link there. It works once, for 30 minutes.', alone: 'Sign out my other devices', aloneWhy: 'If you’ve lost a phone', aloneSure: 'Parea closes on all your other devices, in all your groups, and they report your position no more. Here you stay signed in.', aloneYes: 'Sign out', aloneDone: 'Done. Only this device is signed in now.', aloneLater: 'There is no connection. Try again in a moment.',
  privacy: 'Privacy', privacyText: 'Your location goes to the server that whoever set up this app runs on Cloudflare, and from there to your group. That person could technically read it. Friends also see when your phone last answered. Routes are deleted after 24 hours, or after 5 days if you chose that, and activity after 7 days, at most ten minutes late. Your last position goes after 7 days without a new one. Leaving the group deletes everything about you straight away. Cloudflare keeps a recovery copy for up to 30 days, which only the owner of that account can open. Chat messages are deleted after 7 days too, and until then whoever runs the server could technically read them. Friends see a phone number only if you add one. A driving report exists only if you switch it on, and is kept for 14 days. You always see who has asked to be told about you. The map comes from OpenFreeMap, which sees which area you look at, but not who is there.',
  group: 'Group', groups: 'Your groups', members_only: 'Only somebody who is already in a group here can start a new one. Ask a friend for an invite.', bossName: 'Admin', bossWhy: 'Removes people, changes any place and resets the invite link.', placeNotYours: '{p}: only {n}, who added it, or an admin can change it.', placesFull: 'There are 40 places already. Delete one first.', notYours: 'Only whoever added it, or an admin, can change it.', newGroup: 'New group', joinOther: 'Join another', rename: 'Rename', members: '{n} people', member1: '1 person', leave: 'Leave group', leaveSure: 'Leave {g}? Your location, route and check-ins are deleted.', 
  inviteTitle: 'Invite to {g}', inviteWhy: 'Anyone with this link can join and see everyone, so send it only to friends.', shareLink: 'Share link', newCode: 'Reset the link', newCodeSure: 'The old link stops working. People already in the group stay.', reset: 'Reset', inviteText: 'Join {g} on Parea:',
  removed: 'You’re no longer in {g}.', demoBar: 'Demo with made-up friends', demoEnd: 'Leave demo', noMap: 'The map can’t be drawn in this browser. The list still works.', me: 'You', fit: 'Show everyone', locate: 'Go to me', expand: 'Resize the panel', menu: 'Choose group', together: '{n} together',
  // the Android app
  appGet: 'Get the Android app', appWhy: 'The Android app shares with the screen locked too, and brings you alerts.', appStep1: 'Download and install it', appStep1Why: 'Android asks you to allow installs from this browser. That’s normal for an app that isn’t on the Play Store.', appDownload: 'Download', appStep2: 'Sign in there', appStep2Why: 'Opens the app with you already in the group.', appOpen: 'Open in the app',
  nbWhy: 'Friends see you with the screen locked too. Android keeps a small notice up while it’s on.', nbLoc: 'Location', nbLocWhy: 'Choose “While using the app” and “Precise”.', nbAlerts: 'Alerts', nbAlertsWhy: 'For arrivals and emoji, and so an SOS can ring.', nbAlways: 'Location all the time', nbAlwaysWhy: 'So it starts again by itself after a reboot, or if Android closes it. On the page that opens choose “Allow all the time”. If you’d rather not, it still works while Parea or its notice is on.', nbBattery: 'No battery limits', nbBatteryWhy: 'Otherwise Android may stop it after a while.', nbAllow: 'Allow', nbStart: 'Turn on', nbStop: 'Turn off', nbIsOn: 'On. Friends see you with the phone locked.', nbRow: 'Off: only while the app is open', nbOnly: 'This is only for “{g}”. Each group has its own switch.', 
  // SOS: never "sent" before the server and the phones say so
  sosSending: 'Sending the SOS…', sosOffline: 'The SOS has NOT gone out yet: no connection. It keeps trying, so leave Parea open.',
  sosSaw: 'SOS is on. Seen by: {n}.', sosUnseen: 'SOS is on. Nobody has seen it yet.', sosRings: 'Ringing at: {n}.', sosWait: 'Hasn’t reached: {n}.', sosNobody: 'SOS is on, but it hasn’t rung on a phone yet.', sosAlone: 'SOS is on, but there is nobody else in this group.',
  sosSee: 'They can see where you are.', sosOld: 'They see your last position, from {t}, because there is no GPS signal.', sosOldOff: 'They see your last position, {t}: switch the location on.', sosOldSaver: 'They see your last position, {t}: switch the battery saver off.', sosOldMock: 'They see your last real position, {t}: close the app that makes it up.', sosBlind: 'They can’t see where you are: there is no location.',
  sosNever: 'The SOS you pressed at {t} never went out.', sosEnding: 'Your “I’m OK” goes out as soon as there is a connection.', sosHush: 'Stop the sound', sosSound: 'My phone sounds too when I send an SOS', sosSoundWhy: 'Plays SOS in Morse code. Turn it off if you’d want to send one quietly.',
  // things waiting for a connection
  pausePending: 'Not paused yet: no connection. Until then friends see your last position.', modePending: 'Changes once there is a connection.', notYet: 'Not sent yet. It goes out once there is a connection and Parea is open.',
  // how old a position is
  before: '{t} ago', lastAt: 'Last seen: {p}, {t}', lastPlace: 'Last seen: {p}', lastSignal: 'Last signal {t}', staleWhy: 'This is an old position. The phone may be off, without signal, or have Parea closed.', staleSlow: 'This iPhone reports only after moving more than 500 metres. If it’s on, it’s still around here. To report all the time, its OwnTracks has to be on “Move”.', staleMove: 'This iPhone reported all the time and then stopped. Either it has no signal, or OwnTracks was closed and has to be opened once.', lastRough: 'Around here, {t}', lostOff: 'The location is switched off on that phone. This is the last known position.', lostSignal: 'That phone can’t find a GPS signal. This is the last known position.', lostSaver: 'The battery saver on that phone hides its position while the screen is off. This is the last known one.', lostMock: 'An app on that phone makes its position up. This is the last real one.',
  refresh: 'Refresh everyone', refreshOne: 'Refresh', refreshed: 'Everyone is up to date', noAnswer: 'No answer from: {n}', secs: '{n} s',
  // on the move
  mvWalk: 'Walking, {s}', mvRun: 'Running, {s}', mvBike: 'Cycling, {s}', mvCar: 'Driving, {s}', mvShip: 'On a boat, {s}',
  bArrived: 'Arrived {t}', bLeft: 'Left {t}', bArrivedMe: 'You arrived {t}', bLeftMe: 'You left {t}', leftFrom: 'Left {p}', leftSpot: 'Left the last stop', arrivedAt: 'Arrived',
  // emoji
  emojiTo: 'Send an emoji', emojiOne: 'Emoji for {n}', emojiOther: 'Any other emoji', evEmoji: '{n} sent {e}', evEmojiYou: '{n} sent you {e}', evEmojiTo: 'You sent {e} to {n}',
  // joining with four digits
  pin: '4-digit code', pinShow: 'Code for joining', pinUntil: 'Works until {t}. After that a new one appears here.', pinWhy: 'Friends open Parea and tap “I have a code”.', badpin: 'Wrong code, or it has expired. They last 10 minutes, so ask for a new one.', claimAs: 'You’re joining “{g}” as {n}.', claimSee: 'They will see your location.', claimView: 'This device only shows the map. It doesn’t send your location.', claimNot: 'Nothing has been sent yet. If you didn’t ask for this link, go back.', haveLink: 'I have a link instead', havePin: 'I have 4 digits instead', orLink: 'Or send them the link',
  // photo
  photoMine: 'Change my photo', cropTitle: 'Your photo', cropHint: 'Drag to move, pinch or slide to zoom.', cropZoom: 'Zoom', photoBad: 'That picture couldn’t be opened. Try another one.',
  // a position set by hand
  byHand: 'Position set by hand', handTitle: 'Set my position by hand', handWhy: 'You choose where you appear. Friends read “position set by hand” under your name. An SOS always shows where you really are.', handPick: 'Move the map to the spot', handHere: 'Show me here', handOn: 'You’ve set your position by hand.', handEnd: 'Back to real', handAllow: 'May set their position by hand', handAllowWhy: 'Only you, as the owner of the app, see this switch.',
  // leaving
  leavePlaces: 'Also delete the places I added', leftDone: 'You left {g}. Everything about you there is deleted.', leftLater: 'You’ll be deleted from {g} as soon as there is a connection. Open Parea once you have signal.',
  // the phone's own battery saver
  pinTitle: 'SOS button on the home screen', pinWhy: 'Sends an SOS without opening the app.', pinHow: 'Press and hold on the home screen, choose “Widgets”, then Parea.',
  oemTitle: 'If it stops by itself', oemWhy: 'Some phones close apps to save battery. On yours:', oemOther: 'Steps for other phones', oemOpen: 'Open the app’s settings',
  oemXiaomi: 'Settings → Apps → Manage apps → Parea: turn on Autostart. | On the same page, Battery saver → No restrictions. | In recent apps, hold Parea and tap the lock.',
  oemSamsung: 'Settings → Battery → Background usage limits → Never auto sleeping apps → + → Parea. | Settings → Apps → Parea → Battery → Unrestricted.',
  oemOppo: 'Settings → Apps → App management → Parea → Battery usage: allow background activity and auto launch. | In recent apps, open the menu next to Parea and tap Lock.',
  oemHuawei: 'Settings → Battery → App launch → Parea: turn off automatic management. | In the window that opens, turn on all three: auto-launch, secondary launch, run in background.',
  newApp: 'There is a new version of the app', newAppWhy: 'It has fixes, also for the SOS. Download it and open the file. You stay signed in.', newAppBtn: 'Download',
  // for screen readers
  alertsName: 'Alerts', mapLabel: 'Map', mapInfo: 'About the map', qrLabel: 'QR code with the invite', placeIcon: 'Icon', 
  c_blue: 'Blue', c_sky: 'Light blue', c_teal: 'Teal', c_green: 'Green', c_lime: 'Lime', c_amber: 'Yellow', c_orange: 'Orange', c_rose: 'Pink', c_magenta: 'Magenta', c_violet: 'Violet', c_brown: 'Brown', c_slate: 'Grey',
  i_home: 'Home', i_school: 'School', i_work: 'Work', i_gym: 'Gym', i_coffee: 'Café', i_bar: 'Bar', i_food: 'Food', i_shop: 'Shop', i_heart: 'Heart', i_star: 'Star',
  // with the app closed
  awayYes: 'Friends see you with the app closed too', awayNo: 'Friends see you only while Parea is open', awayHow: 'How',
  lackLoc: 'Location isn’t allowed: nobody sees you', lackExact: '“Precise location” is off: friends see you only roughly', lackOn: 'Sharing in the background has stopped', bgAgain: 'Start it',
  lackAlways: 'Location “all the time” is missing: it won’t start by itself', lackBattery: 'Battery limits are on: Android may stop it', lackLimited: 'Android restricts Parea in the background', limitedWhy: 'In the app’s settings, under Battery, choose “Unrestricted”.', lackAlerts: 'Alerts are off: an SOS can’t ring here',
  lackMove: 'OwnTracks isn’t on “Move”: friends see you hours late',
  lackOtAlways: 'OwnTracks may see your location only while it is open: “Always” is missing', lackOt: 'OwnTracks has stopped. Last signal {t}', gapNote: 'Android had stopped Parea from {a} to {b}', gapFix: 'What helps',
  setupTitle: 'With the app closed too', setupStep: 'Step {n} of {m}', setupSkip: 'Skip', setupNot: 'Not now', setupMaker: 'One more thing on {m} phones', setupDid: 'Done that', setupOpen: 'Settings',
  setupLast: 'May “{g}” see you with the app closed too?', setupLastWhy: 'They’ll see where you are with the screen locked as well. Android keeps a notice up while it’s on. You can pause it or turn it off whenever you like.', setupYes: 'Yes, I agree', setupDone: 'Done. Friends see you with the app closed too.',
  activeAgo: 'active {t}', silent: 'Not answering', silentAt: 'Not answering · {p}',
  staleSilent: 'That phone hasn’t answered since {t}. It may be off or without internet. This is the last known position.', staleNoBg: 'They haven’t set up the background, so they’re seen only while they have Parea open.',
  // talking
  chat: 'Chat', chatAll: 'Everyone', chatAllNone: 'Write something to everyone', chatNone: 'Write a message', chatNobody: 'When a friend joins, you can write to each other here.', chatEmpty: 'Nothing here yet.', chatKept: 'Messages are deleted after 7 days.',
  qWho: 'Who’s around?', qWhere: 'Where are you?', qCall: 'Call me', qCharge: 'Charge your phone 🔋', qDrive: 'Drive safely 🚗', qLove: '❤️',
  // calling somebody, and finding a lost phone
  call: 'Call', callNone: '{n} hasn’t added a phone number. That’s done under Settings → Name, photo, phone number.', phoneNo: 'Phone number', phoneWhy: 'Optional. The group sees it and can call you with one tap.', phoneBad: 'That isn’t a whole phone number.',
  buzz: 'Ring phone', buzzSure: 'Ring {n}’s phone, so that it can be found? An Android phone rings loudly for half a minute, also on silent. An iPhone gets an alert.', buzzYes: 'Ring it', buzzOk: '{n}’s phone is ringing.',
  buzzOld: '{n}’s phone got an alert. To ring loudly it needs the new version of the app.', buzzPush: '{n}’s phone was sent an alert. It can’t ring loudly there.', buzzSilent: '{n}’s phone can’t be reached right now.', buzzSoon: 'You just did that. Try again in a minute.', buzzOff: '{n} doesn’t let others ring their phone.',
  buzzFrom: '{n} is looking for this phone', buzzFound: 'Found it', buzzPref: 'Friends can ring this phone', buzzPrefWhy: 'So that it can be found. An Android phone rings loudly, also on silent.',
  // "tell me if"
  watch: 'Tell me if…', wTitle: 'Tell me if {n}…', wLate: 'doesn’t arrive', wStill: 'doesn’t move', wPlace: 'Where', wBy: 'By', wDays: 'On which days', wDaysWhy: 'None chosen: only once.', wHours: 'For how long', wHoursN: '{h} hours',
  wLateWhy: 'You’ll get an alert if they aren’t there by then and haven’t been there in the three hours before.', wStillWhy: 'You’ll get an alert once they’ve been in one spot for that long. Sleep counts too.', wKnows: '{n} is told about this and sees it in the app.',
  wSet: 'Set it', wNoPlaces: 'First add a place, such as home or school.', wFull: 'You already have {n} of these. Delete one first.', wOnce: 'Once', wDaily: 'Every day', wWork: 'Monday to Friday', wEnd: 'Weekends',
  wLateLine: 'Not at {p} by {t}', wStillLine: 'Hasn’t moved for {h} hours', wYours: 'You’ll be told if', wAbout: 'Who is told about you', wTold: '{n} is told', wRefuse: 'No, thanks', wDone: 'Done. {n} sees it too.',
  mutePlaces: 'Tell me when they arrive or leave', muteOff: 'Switched off for everyone, in Settings',
  evWatchLate: '{n} will be told if you aren’t at {p} by {t}', evWatchStill: '{n} will be told if you don’t move for {h} hours', evWatchMine: 'You asked to be told about {n}', evNowatch: '{n} doesn’t want you to be told about them', evNowatchMe: 'You said no: {n} isn’t told about you any more',
  evLate: '{n} wasn’t at {p} by {t}', evLateMe: 'You weren’t at {p} by {t}. {n} was told.', evStill: '{n} hasn’t moved for {h} hours', evStillMe: 'You hadn’t moved for {h} hours. {n} was told.',
  // driving
  drive: 'Driving', drTitle: 'Driving, last 7 days', drPref: 'Driving report', drPrefWhy: 'In a car your phone measures speed, hard braking, fast starts and whether it is in your hand. The group sees it.',
  drTrips: 'Trips', drKm: 'Distance', drTop: 'Top speed', drBrakes: 'Hard braking', drJumps: 'Fast starts', drFast: 'Over 130 km/h', drHand: 'Phone in hand', drNone: 'No trips by car in the last 7 days.', drNote: 'Measured by the phone. It can’t tell who is at the wheel: it may have been a passenger.', drTrip: '{d}, up to {s}',
  // "keep an eye on me", a link for somebody outside the group, where the car is, and a crash
  guard: 'Keep an eye on me', guardWhy: 'If you don’t say that all is well in time, your friends are told and see where you are.', guardNote: 'What for (optional)', guardHint: 'e.g. walking home', guardStart: 'Start',
  guardOn: 'Say that you’re OK by {t}, or your friends are told.', guardMore: '+15′', guardOver: 'You didn’t answer by {t}, and your friends were told.', guardOf: 'Asked you to keep an eye out until {t}.', guardGone: '{n} didn’t say that all is well by {t}',
  evGuard: '{n} asked you to keep an eye out until {t}', evGuardMine: 'You asked your friends to keep an eye out until {t}', evFine: '{n} said that all is well', evUnsafe: '{n} didn’t say that all is well by {t}', evLanded: '{n} has landed, about {k} km away',
  m15: '15 min', m30: '30 min', h1: '1 hour', h2: '2 hours', h8: '8 hours', forLong: 'For how long',
  live2: 'Show somebody else where I am', live2Why: 'A link for somebody who isn’t in the group. It shows only you, for as long as you choose, and needs no app.', liveMake: 'Make the link', liveOn: 'Whoever has the link sees you until {t}.', liveStop: 'Stop', liveText: 'See where I am, until {t}:', liveGone: 'The link no longer works.',
  lvEnds: 'Ends at', lvOver: 'This link has ended. Ask for a new one.', lvPaused: '{n} has paused sharing for now.', lvNone: 'There is no position yet.', lvAsk: 'What is Parea?',
  park: 'Where I parked', parkNone: 'There is no trip by car in your history.', parkOff: 'Your history is switched off, so this isn’t known.', parkOn: 'You are still on the way.', parkAt: 'Parked at {t}', car: 'Car',
  crash: 'Crash detection (trial)', crashWhy: 'After a hard impact and a stop in a car, this phone sounds for 30 seconds. If you don’t press “I’m OK”, an SOS goes to your friends only: it calls no ambulance. It can miss a crash or be wrong, and hasn’t been tried in a real one.', sosCrash: 'Possibly a car crash: their phone felt a hard knock, and nobody answered.',
  // roughly for a while, and a group for a while
  sharingRoughTo: 'Friends see roughly where you are, until {t}', noLimit: 'No limit',
  lasts: 'How long does the group last?', lastsEver: 'For good', lastsDay: 'One day', lastsWeek: 'One week', lastsWhy: 'After that the group deletes itself, with everything in it.', lastsTo: 'until {t}', lastsOver: '“{g}” was a group for a while, and it is over.',
  // history
  steps: 'about {n} steps', savePlace: 'Save as a place',
};

const EL = {
  lead: 'Δες πού είναι οι φίλοι σου, ζωντανά. Μόνο όσοι καλέσεις, και μόνο όσο θέλεις να μοιράζεσαι.',
  start: 'Φτιάξε παρέα', haveInvite: 'Έχω κωδικό ή link', tryDemo: 'Ρίξε πρώτα μια ματιά',
  codeTitle: 'Μπες σε παρέα', codeHint: 'Γράψε τα 4 ψηφία που βλέπει ο φίλος σου στην «Πρόσκληση».', codeLabel: 'Link πρόσκλησης', next: 'Συνέχεια',
  badcode: 'Αυτή η πρόσκληση δεν ισχύει. Ίσως άλλαξε, ζήτα καινούρια.', locked: 'Πολλοί λάθος κωδικοί. Δοκίμασε ξανά σε μία ώρα.',
  full: 'Η παρέα είναι γεμάτη (30 άτομα).', crowded: 'Αυτό το Parea έφτασε το όριο σε παρέες.', badticket: 'Αυτό το link χρησιμοποιήθηκε ήδη ή έληξε.', offlineErr: 'Δεν βρέθηκε ο server. Δες τη σύνδεσή σου και ξαναδοκίμασε.',
  joinTitle: 'Μπες: {g}', youTitle: 'Πώς θα σε βλέπουν οι φίλοι σου', name: 'Το όνομά σου', groupName: 'Όνομα παρέας', groupHint: 'π.χ. Τα παιδιά',
  colour: 'Το χρώμα σου', photoAdd: 'Βάλε φωτογραφία', photoChange: 'Άλλαξε φωτογραφία', photoRemove: 'Αφαίρεση',
  promise: 'Όλοι στην παρέα βλέπουν ζωντανά τη θέση σου{d}. Τη θολώνεις, κάνεις παύση ή φεύγεις όποτε θέλεις.', promise1: ' και τη διαδρομή σου των τελευταίων 24 ωρών', promise5: ' και πού ήσουν τις τελευταίες 5 ημέρες',
  create: 'Δημιουργία', join: 'Μπες στην παρέα', back: 'Πίσω', cancel: 'Άκυρο', close: 'Κλείσιμο', save: 'Αποθήκευση', 
  inApp: 'Το άνοιξες μέσα από άλλη εφαρμογή, όπου η τοποθεσία συχνά δεν δουλεύει. Αντέγραψε το link και άνοιξέ το στο {b}.', copyLink: 'Αντιγραφή link', copied: 'Αντιγράφηκε',
  shareAsk: 'Μοιράσου τη θέση σου', shareWhy: 'Το κινητό θα ζητήσει άδεια. Διάλεξε «Κατά τη χρήση».', shareOn: 'Ενεργοποίηση',
  blocked: 'Η τοποθεσία είναι κλειστή για αυτό το site',
  blockedAndroid: 'Πάτα το εικονίδιο αριστερά από τη διεύθυνση, μετά Άδειες, και επίτρεψε την Τοποθεσία. Μετά κάνε ανανέωση.',
  blockedIos: 'Ρυθμίσεις, Απόρρητο και ασφάλεια, Υπηρεσίες τοποθεσίας, Ιστότοποι Safari, και διάλεξε «Κατά τη χρήση». Μετά κάνε ανανέωση.',
  blockedPc: 'Πάτα το εικονίδιο αριστερά από τη διεύθυνση και επίτρεψε την Τοποθεσία. Μετά κάνε ανανέωση.',
  noGps: 'Ψάχνω σήμα…', viewOnly: 'Μόνο προβολή σε αυτή τη συσκευή', shareHere: 'Μοιράσου από εδώ',
  people: 'Άτομα', places: 'Μέρη', activity: 'Νέα', you: 'Εσύ', live: 'τώρα', exact: 'Ακριβώς', rough: 'Περίπου', paused: 'Παύση',
  sharingExact: 'Φαίνεται ακριβώς πού είσαι', sharingRough: 'Φαίνεται περίπου, σε 1 χλμ.', sharingPaused: 'Δεν σε βλέπει κανείς', pausedUntil: 'Δεν σε βλέπει κανείς ως τις {t}',
  noLoc: 'Δεν έχει στείλει θέση', roughHere: 'Κάπου εδώ, σε 1 χλμ.', aboutHere: 'Κάπου εδώ, σε {d}', since: 'από τις {t}', hereSince: 'Εδώ από τις {t}', moving: 'Σε κίνηση, {s}', away: 'Στα {d}', needsHelp: 'Χρειάζεται βοήθεια',
  alone: 'Μόνο εσύ προς το παρόν', aloneWhy: 'Στείλε την πρόσκληση και θα εμφανιστούν στον χάρτη.', inviteBtn: 'Κάλεσε φίλους',
  bgCard: 'Σε βλέπουν μόνο όσο το Parea είναι ανοιχτό', bgCardWhy: 'Ρύθμισέ το μία φορά και δουλεύει και με κλειδωμένο κινητό. Έτσι χτυπάει και το SOS με κλειστή την εφαρμογή.', setUp: 'Ρύθμιση', later: 'Αργότερα',
  deafCard: 'Εδώ δεν σου χτυπάει SOS', deafWhy: 'Αν ένας φίλος σου στείλει SOS με κλειστό το Parea, δεν θα το μάθεις. Άνοιξε τις ειδοποιήσεις.', deafApp: 'Οι ειδοποιήσεις του Parea είναι κλειστές στο Android. Αν ένας φίλος σου στείλει SOS, δεν θα το μάθεις.', deafIos: 'Αν ένας φίλος σου στείλει SOS, δεν θα το μάθεις. Βάλε το Parea στην οθόνη Αφετηρίας και άνοιξέ το από εκεί: μόνο έτσι δουλεύουν οι ειδοποιήσεις στο iPhone.', deafBlocked: 'Αν ένας φίλος σου στείλει SOS, δεν θα το μάθεις. Πάτα το εικονίδιο αριστερά από τη διεύθυνση, μετά Άδειες, και επίτρεψε τις Ειδοποιήσεις.', deafBlockedIos: 'Αν ένας φίλος σου στείλει SOS, δεν θα το μάθεις. Ρυθμίσεις, Ειδοποιήσεις, Parea, και επίτρεψέ τες.',
  pushCard: 'Μάθε πότε φτάνουν οι φίλοι σου', pushCardWhy: 'Ειδοποίηση για αφίξεις, check-in και SOS.', allow: 'Άνοιξε ειδοποιήσεις',
  offline: 'Εκτός σύνδεσης. Βλέπεις τις τελευταίες θέσεις.', connecting: 'Σύνδεση…',
  near: 'Κοντά σε {s}', nearly: 'κοντά σε {s}', accuracy: 'Ακρίβεια', updated: 'Ενημέρωση {t}', distance: 'Από σένα', speed: 'Ταχύτητα', battery: 'Μπαταρία', charging: 'φορτίζει', seen: 'Θέση',
  directions: 'Οδηγίες', askWhere: 'Ρώτα πού είναι', asked: 'Στάλθηκε: {n}', askedSilent: '{n}: δεν έχει ειδοποιήσεις, θα το δει όταν ανοίξει το Parea.', askSoon: 'Μόλις ρώτησες. Περίμενε ένα λεπτό.',
  nudged: '{n} ρωτάει πού είσαι', history: 'Ιστορικό', routeOff: '{n}: δεν κρατάει διαδρομή.', histNone: 'Δεν υπάρχει κάτι για αυτή τη μέρα.', histShort: 'Κρατάει ιστορικό 24 ωρών.', histMine: 'Κρατάς ιστορικό 24 ωρών. Το αλλάζεις στο «Τι βλέπουν οι φίλοι σου».', byWalk: 'Με τα πόδια, {d}', byRun: 'Τρέξιμο, {d}', byBike: 'Με ποδήλατο, {d}', byCar: 'Με αμάξι, {d}', routeHidden: 'Κρυφή όσο {n} δεν μοιράζεται ακριβή θέση.',
  stop: 'Στάση', stopNow: 'Εδώ τώρα', trip: 'Διαδρομή {d}', top: 'έως {s}', gap: 'Χωρίς σήμα', removePerson: 'Αφαίρεση από την παρέα', removeSure: 'Να αφαιρεθεί: {n}; Χάνει αμέσως την πρόσβαση, σβήνονται τα μέρη που έβαλε και αλλάζει η πρόσκληση, για να μην ξαναμπεί με την παλιά.', remove: 'Αφαίρεση', 
  addPlace: 'Πρόσθεσε μέρος', placesNone: 'Βάλε το σπίτι, τη σχολή ή το στέκι σας, και μαθαίνετε όλοι πότε φτάνει κάποιος.', nobody: 'Κανείς εδώ', hereNow: 'Εδώ: {n}', herePl: 'Εδώ: {n}',
  movePin: 'Μετακίνησε τον χάρτη στο σημείο', placeName: 'Όνομα', placeHint: 'π.χ. Σπίτι', size: 'Μέγεθος', deletePlace: 'Διαγραφή μέρους', editPlace: 'Επεξεργασία μέρους',
  actNone: 'Εδώ θα φαίνονται αφίξεις, check-in και SOS.', today: 'Σήμερα', yesterday: 'Χθες',
  evArrive: '{n} έφτασε: {p}', evLeave: '{n} έφυγε: {p}', evJoin: '{n} μπήκε στην παρέα', evLeft: '{n} έφυγε από την παρέα', evSos: '{n} έστειλε SOS', evSafe: '{n} είναι καλά', evLapsed: 'Το SOS έκλεισε μόνο του μετά από 12 ώρες: {n}. Δεν πάτησε «Είμαι καλά».', sosLapsed: 'Το SOS σου έκλεισε μόνο του μετά από 12 ώρες. Αν χρειάζεσαι ακόμα βοήθεια, στείλε το ξανά.', evBattery: '{n}: μπαταρία στο {b}%',
  checkin: 'Check-in', checkinTo: 'Πες το στην παρέα', q1: 'Είμαι εδώ', q2: 'Έρχομαι', q3: 'Έφτασα σπίτι', q4: 'Θα αργήσω', message: 'Μήνυμα', send: 'Αποστολή', sent: 'Στάλθηκε',
  sos: 'SOS', sosTitle: 'Στείλε SOS στην παρέα', sosWhy: 'Οι φίλοι σου παίρνουν επείγουσα ειδοποίηση με την ακριβή σου θέση, ακόμα κι αν είσαι σε παύση.', sosHold: 'Κράτα το για αποστολή', sosNote: 'Πάει μόνο στους φίλους σου και θέλει σύνδεση. Θα δεις πού χτύπησε και ποιος το είδε.', 
  reachAll: 'Μπορεί να χτυπήσει σε όλους.', reachNot: 'Δεν μπορεί να χτυπήσει σε: {n}.', reachNobody: 'Αυτή τη στιγμή δεν μπορεί να χτυπήσει σε κανέναν: {n}. Πάρε κάποιον τηλέφωνο.', reachOffline: 'Δεν υπάρχει σύνδεση. Το SOS θα φύγει μόλις βρεθεί.', reachAlone: 'Δεν υπάρχει άλλος στην παρέα.',
  whyDnd: '«Μην ενοχλείτε»', dndThere: 'Έχει ανοιχτό το «Μην ενοχλείτε»: βγαίνει ειδοποίηση χωρίς ήχο.', softBattery: 'Λείπει η εξαίρεση μπαταρίας: το Android μπορεί να το κλείσει.', softFull: 'Χτυπάει, αλλά δεν ανάβει η κόκκινη οθόνη στο κλειδωμένο κινητό.',
  softOld: 'Παλιά έκδοση: καλύτερα να κάνει ενημέρωση.', softSlow: 'Δεν το ξυπνάει η Google: σε βαθύ ύπνο μπορεί να αργήσει έως 12 λεπτά.', slowTitle: 'Η Google δεν ξυπνάει αυτό το κινητό', slowWhy: 'Σε βαθύ ύπνο ένα SOS μπορεί να αργήσει εδώ έως 12 λεπτά. Αν το κινητό έχει υπηρεσίες Google, φτιάχνει μόνο του μέσα σε ένα λεπτό.',
  trialGoogle: 'Το ξύπνημα από την Google ήρθε σε {s} δευτ.', trialNoGoogle: 'Η Google δεν ξύπνησε το κινητό: σε βαθύ ύπνο ένα SOS μπορεί να αργήσει.', softIos: 'iPhone: μπορεί να μην ακουστεί σε σίγαση.', softWeb: 'Από browser: απλή ειδοποίηση, δεν ακούγεται στο αθόρυβο.', softPage: 'Μόνο όσο έχει ανοιχτό το Parea.',
  rollSaw: 'Το είδε', rollRings: 'Χτυπάει. Δεν το είδε ακόμα.', rollShown: 'Βγήκε η ειδοποίηση.', rollSent: 'Στάλθηκε. Το κινητό δεν απάντησε ακόμα και ξαναστέλνεται συνέχεια.', rollOk: 'Χτυπάει δυνατά, και στο αθόρυβο',
  softWebMine: 'Εδώ βγαίνει μόνο απλή ειδοποίηση', softWebWhy: 'Μόνο η εφαρμογή για Android χτυπάει και στο αθόρυβο.', iosMute: 'Σε σίγαση το iPhone δεν κάνει ήχο',
  iosMuteWhy: 'Αυτό το επιτρέπει μόνο η Apple, σε εφαρμογές από το App Store. Δες ότι είναι ανοιχτός ο ήχος: Ρυθμίσεις → Ειδοποιήσεις → Parea → Ήχοι.', fullTitle: 'Κόκκινη οθόνη στο κλείδωμα',
  fullWhy: 'Από το Android 14 θέλει άδεια. Χωρίς αυτήν το SOS χτυπάει, αλλά στο κλείδωμα φαίνεται μόνο ειδοποίηση.', dndTitle: 'Είναι ανοιχτό το «Μην ενοχλείτε»',
  dndWhy: 'Μέχρι να το κλείσεις, ένα SOS βγάζει εδώ ειδοποίηση χωρίς ήχο.', trialBtn: 'Δοκίμασέ το εδώ σε 10 δευτερόλεπτα', trialSoon: 'Σε {s}… Κλείδωσε το κινητό ή βάλ’ το στο αθόρυβο.',
  trialSent: 'Έφυγε, περιμένω να χτυπήσει…', trialRang: 'Χτύπησε εδώ, σε {s} δευτ.', trialDnd: 'Δεν έκανε ήχο: είναι ανοιχτό το «Μην ενοχλείτε».', trialNot: 'Δεν χτύπησε εδώ. Δες παραπάνω τι λείπει.',
  trialTitle: 'Έτσι έρχεται ένα SOS', trialMine: 'Το δοκιμάζεις εσύ. Δεν το ακούει κανείς άλλος.', readyTitle: 'Έτοιμοι για SOS;', readyMine: 'Αυτό το κινητό', readyAll: 'Οι άλλοι',
  readyOk: 'Ένα SOS χτυπάει δυνατά εδώ, και στο αθόρυβο', readyWhen: 'Όχι με «Μην ενοχλείτε», χωρίς ίντερνετ, ή μετά από «Αναγκαστική διακοπή» στις ρυθμίσεις της εφαρμογής.', eachTitle: 'Πού έφτασε το SOS σου',
  awayWhy: '«Χωρίς σήμα» σημαίνει κλειστό κινητό, χωρίς ίντερνετ, ή ότι σταμάτησαν το Parea με «Αναγκαστική διακοπή». Τότε δεν ξυπνάει με τίποτα: πάρε τηλέφωνο.', sosEach: 'Δες για τον καθένα',
  sosShown: 'Βγήκε ειδοποίηση, ίσως χωρίς ήχο, σε: {n}.', reachMost: 'Φτάνει σε όλους, αλλά όχι παντού σαν ξυπνητήρι.', shutToggle: 'SOS και με κλειστή εφαρμογή',
  shutToggleWhy: 'Έρχεται μόνο το SOS των φίλων. Η θέση σου δεν στέλνεται.',
  whyNone: 'χωρίς ειδοποιήσεις', whyOff: 'κλειστές ειδοποιήσεις στο κινητό', whyAway: 'χωρίς σήμα από τις {t}', whyAwayLong: 'χωρίς σήμα',
  drill: 'Δοκιμή: δες σε ποιον χτυπάει', drillTitle: 'Δοκιμή SOS', drillWhy: 'Θα χτυπήσει μία φορά στα κινητά της παρέας και θα γράφει ΔΟΚΙΜΗ. Δεν στέλνει τη θέση σου και δεν ανοίγει SOS.', drillNow: 'Στείλε δοκιμή', drillSent: 'Στάλθηκε. Όποιο κινητό χτυπάει, το λέει εδώ.',
  drillRang: 'Χτύπησε', drillCant: 'Δεν μπορεί να χτυπήσει', drillOld: 'Έχει παλιά έκδοση του app. Εκεί βγαίνει σαν απλή ειδοποίηση.', drillWait: 'Περιμένω…', drillSilent: 'Δεν απάντησε. Ίσως είναι κλειστό ή χωρίς σήμα.', drillFrom: 'ΔΟΚΙΜΗ SOS · {n}. Δεν χρειάζεται βοήθεια.', drillSoon: 'Μόλις έκανες δοκιμή. Περίμενε ένα λεπτό.', evDrill: '{n} έκανε δοκιμή SOS',
  sosEnd: 'Είμαι καλά', sosFrom: '{n}: χρειάζεται βοήθεια', show: 'Δες', showWhere: 'Δες πού είναι',
  shareTitle: 'Τι βλέπουν οι φίλοι σου', mExact: 'Ακριβές σημείο', mExactWhy: 'Ζωντανά στον χάρτη, με αφίξεις και διαδρομή.', mRough: 'Περίπου', mRoughWhy: 'Σε ακτίνα 1 χλμ. Χωρίς αφίξεις και διαδρομή. Το ακριβές σημείο δεν φεύγει από το κινητό.', mRoughOt: 'Σε ακτίνα 1 χλμ. Χωρίς αφίξεις και διαδρομή. Με το OwnTracks το ακριβές σημείο φτάνει στον server και θολώνει εκεί.', mPauseOt: 'Εξαφανίζεσαι από τον χάρτη. Το OwnTracks συνεχίζει να στέλνει, και ο server τα πετάει.', mPause: 'Παύση', mPauseWhy: 'Εξαφανίζεσαι από τον χάρτη και κλείνει το GPS.',
  sharingSos: 'Όσο είναι ανοιχτό το SOS, φαίνεται ακριβώς πού είσαι', sharingVague: 'Φαίνεται μόνο περίπου πού είσαι', sosVague: 'Βλέπουν μόνο περίπου πού είσαι: το κινητό δεν δίνει ακριβή τοποθεσία.',
  vagueCard: 'Το κινητό σου δίνει μόνο περίπου θέση', vagueWhy: 'Μπορεί να πέφτει έξω χιλιόμετρα, και στο SOS. Διάλεξε «Ακριβής».', vagueIos: 'Μπορεί να πέφτει έξω χιλιόμετρα, και στο SOS. Ρυθμίσεις, Απόρρητο και ασφάλεια, Υπηρεσίες τοποθεσίας, Ιστότοποι Safari, και άνοιξε την «Ακριβή τοποθεσία».', vagueAndroid: 'Μπορεί να πέφτει έξω χιλιόμετρα, και στο SOS. Πάτα το εικονίδιο αριστερά από τη διεύθυνση, μετά Άδειες, Τοποθεσία, και άνοιξε το «Χρήση ακριβούς τοποθεσίας».', afterSos: 'Το SOS δείχνει ακριβώς πού είσαι. Ό,τι διαλέξεις εδώ ισχύει μόλις πατήσεις «Είμαι καλά».',
  p1h: '1 ώρα', pTomorrow: 'Ως το πρωί', pOff: 'Μέχρι να το ανοίξω',
  keep0: 'Καθόλου', keep1: '24 ώρες', keep5: '5 ημέρες', keepWhy: 'Πόσο πίσω βλέπει η παρέα πού ήσουν. Αν διαλέξεις λιγότερο, τα υπόλοιπα σβήνονται αμέσως.', histCard: 'Ιστορικό 5 ημερών;', histCardWhy: 'Η παρέα θα βλέπει πού ήσουν τις τελευταίες 5 ημέρες, αντί για 24 ώρες. Το αλλάζεις όποτε θέλεις στο «Τι βλέπουν οι φίλοι σου».', histYes: 'Εντάξει, 5 ημέρες', histNo: 'Μόνο 24 ώρες', bgRow: 'Στο παρασκήνιο', bgRowOff: 'Κλειστό: μόνο όσο το Parea είναι ανοιχτό', bgRowOn: 'Ανοιχτό, τελευταίο σήμα {t}', bgRowWait: 'Περιμένω το πρώτο σήμα',
  bgTitle: 'Με κλειδωμένο το κινητό', bgWhy: 'Οι browsers σταματούν όταν κλειδώνει η οθόνη. Το OwnTracks είναι δωρεάν εφαρμογή ανοιχτού κώδικα που συνεχίζει και στέλνει μόνο στην παρέα σου.',
  bg2Btn: 'Αντιγραφή', bg2Why: 'Μην το δώσεις πουθενά. Όποιος το έχει μπορεί να στείλει θέση στο όνομά σου.', bgNew: 'Φτιάξε νέο link', slowCard: 'Οι φίλοι σε βλέπουν ώρες πίσω', slowWhy: 'Το OwnTracks στέλνει μόνο όταν μετακινηθείς πάνω από 500 μέτρα. Άνοιξέ το και πάτα «Move» πάνω στον χάρτη του: τότε στέλνει συνέχεια. Θέλει περισσότερη μπαταρία.',
  bg4: 'Επίτρεψε την τοποθεσία πάντα', bg4Ios: 'Ρυθμίσεις iPhone → Εφαρμογές → OwnTracks → Τοποθεσία → Πάντα, και «Ακριβής τοποθεσία» ανοιχτή.',
  ot1: 'Εγκατέστησε το OwnTracks και άνοιξέ το', ot1Why: 'Όταν ρωτήσει για την τοποθεσία, πάτα «Κατά τη χρήση της εφαρμογής».', ot2: 'Άφησε το Parea να το ρυθμίσει', ot2Why: 'Στο OwnTracks πάτα ⓘ πάνω αριστερά → Settings. Τέρμα κάτω, δεξιά στο «Remote Control», πάτα ⓘ, άνοιξε το «Allow external configuration» και πάτα Continue.', ot3: 'Γύρνα εδώ και πάτα το κουμπί', ot3Btn: 'Ρύθμισέ το', ot3Why: 'Ανοίγει το OwnTracks και δείχνει τι θα αλλάξει. Πάτα Continue: το link σου, το «Move», και μια θέση κάθε λεπτό ή κάθε 40 μέτρα μπαίνουν μόνα τους.', otEnd: 'Σε ένα λεπτό πρέπει να γράψει εδώ ότι στέλνει. Μετά βγες στην αρχική οθόνη, αλλά μην κλείσεις το OwnTracks σέρνοντάς το προς τα πάνω: τότε σταματάει. Το «Move» θέλει περισσότερη μπαταρία. Τον διακόπτη από το βήμα 2 μπορείς μετά να τον ξανακλείσεις.', otHand: 'Με το χέρι, χωρίς το κουμπί', otHandWhy: 'Στο OwnTracks: ⓘ → Settings. Mode: HTTP. URL: το link από εδώ. locatorInterval: 60. locatorDisplacement: 40. Μετά πάτα «Move» πάνω στον χάρτη του.', otSends: 'Στέλνει. Τελευταίο σήμα {t}', otShut: 'Άνοιξέ το μία φορά, και μετά βγες στην αρχική οθόνη χωρίς να το κλείσεις σέρνοντάς το προς τα πάνω.', otMove: 'Είναι στο «Move»', otMoveNo: 'Δεν είναι στο «Move»', otMoveWhy: 'Πάτα «Move» πάνω στον χάρτη του. Αλλιώς στέλνει μόνο μετά από 500 μέτρα και σωπαίνει για ώρες.', otExact: 'Ακριβής τοποθεσία', otAsk: 'Δεν το ξέρω ακόμα: το λέει το OwnTracks μόλις γίνει το βήμα 3.', tuneCard: 'Το iPhone σου μπορεί να στέλνει πιο συχνά', tuneWhy: 'Από μόνο του το OwnTracks στέλνει κάθε τρία λεπτά ή κάθε 200 μέτρα. Με δύο βήματα το Parea το βάζει στο ένα λεπτό ή στα 40 μέτρα.',
  shutCard: 'Το OwnTracks σταμάτησε', shutWhy: 'Άνοιξέ το μία φορά, και μετά βγες στην αρχική οθόνη χωρίς να το κλείσεις. Τελευταίο σήμα {t}', bgNewSure: 'Το OwnTracks σου έχει το προηγούμενο link. Με καινούριο σταματάει να στέλνει, μέχρι να το βάλεις και εκεί.', bgStop: 'Σταμάτα το παρασκήνιο', bgPause: 'Η παύση στο Parea σταματάει και αυτό.',
  settings: 'Ρυθμίσεις', profile: 'Όνομα, φωτογραφία, τηλέφωνο', alerts: 'Ειδοποιήσεις σε αυτό το κινητό', alertsOn: 'Ανοιχτές', alertsOff: 'Κλειστές', alertsBlocked: 'Κλειστές στις ρυθμίσεις του browser', alertsIos: 'Βάλε πρώτα το Parea στην οθόνη Αφετηρίας', alertsNo: 'Δεν υποστηρίζονται σε αυτόν τον browser', aPlaces: 'Αφίξεις και αναχωρήσεις', aCheckins: 'Check-in και emoji', aSos: 'Το SOS και το «Πού είσαι;» έρχονται πάντα.',
  awake: 'Κράτα την οθόνη ανοιχτή', awakeWhy: 'Για το αμάξι, όσο το Parea είναι ανοιχτό.', language: 'Γλώσσα', theme: 'Χάρτης και χρώματα', auto: 'Αυτόματα', light: 'Φωτεινά', dark: 'Σκούρα',
  install: 'Εγκατάσταση στο κινητό', installIos: 'Στο Safari πάτα Κοινή χρήση και μετά «Προσθήκη στην οθόνη Αφετηρίας». Άνοιξε το Parea από εκεί και θα είσαι ήδη μέσα.', otherDevice: 'Άνοιγμα σε άλλη συσκευή', otherWhy: 'Σκάναρε ή άνοιξε αυτό το link εκεί. Ισχύει μία φορά, για 30 λεπτά.', alone: 'Αποσύνδεση άλλων συσκευών', aloneWhy: 'Αν έχασες κινητό', aloneSure: 'Το Parea κλείνει σε όλες τις άλλες συσκευές σου, σε όλες τις παρέες, και δεν στέλνουν πια τη θέση σου. Εδώ μένεις μέσα.', aloneYes: 'Αποσύνδεση', aloneDone: 'Έγινε. Μόνο αυτή η συσκευή είναι πια συνδεδεμένη.', aloneLater: 'Δεν υπάρχει σύνδεση. Δοκίμασε ξανά σε λίγο.',
  privacy: 'Απόρρητο', privacyText: 'Η θέση σου πάει στον server που τρέχει στο Cloudflare όποιος έστησε την εφαρμογή, και από εκεί στην παρέα σου. Τεχνικά, αυτός μπορεί να τη διαβάσει. Οι φίλοι βλέπουν και πότε απάντησε τελευταία φορά το κινητό σου. Οι διαδρομές διαγράφονται σε 24 ώρες, ή σε 5 ημέρες αν το διάλεξες, και τα νέα σε 7 ημέρες, το πολύ δέκα λεπτά αργότερα. Η τελευταία σου θέση σβήνεται αν περάσουν 7 ημέρες χωρίς καινούρια. Αν φύγεις από την παρέα, σβήνονται όλα αμέσως. Το Cloudflare κρατά αντίγραφο επαναφοράς έως 30 ημέρες, που το ανοίγει μόνο όποιος έχει τον λογαριασμό. Και τα μηνύματα σβήνονται σε 7 ημέρες, και ως τότε, τεχνικά, μπορεί να τα διαβάσει όποιος τρέχει τον server. Τηλέφωνο βλέπουν μόνο αν το βάλεις. Αναφορά οδήγησης υπάρχει μόνο αν την ανοίξεις, και κρατιέται 14 ημέρες. Βλέπεις πάντα ποιος ζήτησε να ειδοποιείται για σένα. Ο χάρτης έρχεται από το OpenFreeMap, που βλέπει ποια περιοχή κοιτάς, αλλά όχι ποιος είναι εκεί.',
  group: 'Παρέα', groups: 'Οι παρέες σου', members_only: 'Νέα παρέα φτιάχνει μόνο όποιος είναι ήδη σε μία. Ζήτα πρόσκληση από έναν φίλο σου.', bossName: 'Διαχειριστής', bossWhy: 'Αφαιρεί άτομα, αλλάζει όλα τα μέρη και το link της πρόσκλησης.', placeNotYours: '{p}: το αλλάζει μόνο όποιος το έβαλε ({n}) ή ο διαχειριστής.', placesFull: 'Υπάρχουν ήδη 40 μέρη. Σβήσε πρώτα ένα.', notYours: 'Το αλλάζει μόνο όποιος το έβαλε ή ο διαχειριστής.', newGroup: 'Νέα παρέα', joinOther: 'Μπες σε άλλη', rename: 'Μετονομασία', members: '{n} άτομα', member1: '1 άτομο', leave: 'Φύγε από την παρέα', leaveSure: 'Να φύγεις από: {g}; Η θέση, η διαδρομή και τα check-in σου διαγράφονται.', 
  inviteTitle: 'Πρόσκληση: {g}', inviteWhy: 'Όποιος έχει το link μπορεί να μπει και να τους βλέπει όλους. Στείλ’ το μόνο σε φίλους.', shareLink: 'Στείλε το link', newCode: 'Άλλαξε το link', newCodeSure: 'Το παλιό link παύει να ισχύει. Όσοι είναι ήδη μέσα μένουν.', reset: 'Αλλαγή', inviteText: 'Μπες στην παρέα {g} στο Parea:',
  removed: 'Δεν είσαι πια στην παρέα {g}.', demoBar: 'Demo με φανταστικούς φίλους', demoEnd: 'Έξοδος', noMap: 'Ο χάρτης δεν ανοίγει σε αυτόν τον browser. Η λίστα δουλεύει κανονικά.', me: 'Εσύ', fit: 'Δείξε τους όλους', locate: 'Πήγαινε σε μένα', expand: 'Μέγεθος του πίνακα', menu: 'Διάλεξε παρέα', together: '{n} μαζί',
  appGet: 'Πάρε την εφαρμογή Android', appWhy: 'Η εφαρμογή Android στέλνει τη θέση και με κλειδωμένη οθόνη, και φέρνει ειδοποιήσεις.', appStep1: 'Κατέβασε και εγκατέστησέ την', appStep1Why: 'Το Android θα ζητήσει να επιτρέψεις εγκαταστάσεις από αυτόν τον browser. Είναι φυσιολογικό για εφαρμογή εκτός Play Store.', appDownload: 'Λήψη', appStep2: 'Μπες από εκεί', appStep2Why: 'Ανοίγει την εφαρμογή και είσαι ήδη στην παρέα.', appOpen: 'Άνοιγμα στην εφαρμογή',
  nbWhy: 'Σε βλέπουν και με κλειδωμένη οθόνη. Όσο είναι ανοιχτό, το Android δείχνει μια μικρή ειδοποίηση.', nbLoc: 'Τοποθεσία', nbLocWhy: 'Διάλεξε «Κατά τη χρήση της εφαρμογής» και «Ακριβής».', nbAlerts: 'Ειδοποιήσεις', nbAlertsWhy: 'Για αφίξεις και emoji, και για να χτυπάει το SOS.', nbAlways: 'Τοποθεσία πάντα', nbAlwaysWhy: 'Για να ξεκινά μόνο του μετά από επανεκκίνηση, ή αν το κλείσει το Android. Στη σελίδα που θα ανοίξει διάλεξε «Να επιτρέπεται πάντα». Αν δεν θες, δουλεύει όσο είναι ανοιχτό το Parea ή η ειδοποίησή του.', nbBattery: 'Χωρίς όριο μπαταρίας', nbBatteryWhy: 'Αλλιώς το Android μπορεί να το σταματήσει μετά από λίγο.', nbAllow: 'Επίτρεψε', nbStart: 'Άνοιξέ το', nbStop: 'Κλείσ’ το', nbIsOn: 'Ανοιχτό. Σε βλέπουν και με κλειδωμένο κινητό.', nbRow: 'Κλειστό: μόνο όσο η εφαρμογή είναι ανοιχτή', nbOnly: 'Ισχύει μόνο για την παρέα «{g}». Κάθε παρέα έχει δικό της διακόπτη.', 
  sosSending: 'Στέλνω το SOS…', sosOffline: 'Το SOS ΔΕΝ έχει φύγει ακόμα: δεν υπάρχει σύνδεση. Ξαναδοκιμάζω συνέχεια, άσε το Parea ανοιχτό.',
  sosSaw: 'Το SOS είναι ανοιχτό. Το είδε: {n}.', sosUnseen: 'Το SOS είναι ανοιχτό. Δεν το έχει δει κανείς ακόμα.', sosRings: 'Χτυπάει σε: {n}.', sosWait: 'Δεν έφτασε ακόμα: {n}.', sosNobody: 'Το SOS είναι ανοιχτό, αλλά δεν έχει χτυπήσει ακόμα σε κινητό.', sosAlone: 'Το SOS είναι ανοιχτό, αλλά δεν υπάρχει άλλος στην παρέα.',
  sosSee: 'Βλέπουν πού είσαι.', sosOld: 'Βλέπουν την τελευταία σου θέση, {t}, γιατί δεν υπάρχει σήμα GPS.', sosOldOff: 'Βλέπουν την τελευταία σου θέση, {t}: άνοιξε την τοποθεσία.', sosOldSaver: 'Βλέπουν την τελευταία σου θέση, {t}: κλείσε την εξοικονόμηση μπαταρίας.', sosOldMock: 'Βλέπουν την τελευταία αληθινή σου θέση, {t}: κλείσε την εφαρμογή με την ψεύτικη.', sosBlind: 'Δεν βλέπουν πού είσαι: δεν υπάρχει τοποθεσία.',
  sosNever: 'Το SOS που πάτησες στις {t} δεν στάλθηκε ποτέ.', sosEnding: 'Το «Είμαι καλά» θα φύγει μόλις βρεθεί σύνδεση.', sosHush: 'Σταμάτα τον ήχο', sosSound: 'Να ακούγεται και στο δικό μου κινητό όταν στέλνω SOS', sosSoundWhy: 'Παίζει SOS σε κώδικα Μορς. Κλείσ’ το αν θες να μπορείς να το στείλεις αθόρυβα.',
  pausePending: 'Δεν ισχύει ακόμα η παύση: δεν υπάρχει σύνδεση. Ως τότε βλέπουν την τελευταία σου θέση.', modePending: 'Θα αλλάξει μόλις βρεθεί σύνδεση.', notYet: 'Δεν έφυγε ακόμα. Θα σταλεί μόλις βρεθεί σύνδεση με ανοιχτό το Parea.',
  before: 'πριν {t}', lastAt: 'Τελευταία φορά: {p}, {t}', lastPlace: 'Τελευταία φορά: {p}', lastSignal: 'Τελευταίο σήμα {t}', staleWhy: 'Αυτή η θέση είναι παλιά. Το κινητό μπορεί να είναι κλειστό, χωρίς σήμα ή με κλειστό το Parea.', staleSlow: 'Αυτό το iPhone στέλνει μόνο όταν μετακινηθεί πάνω από 500 μέτρα. Αν είναι ανοιχτό, είναι ακόμα εδώ κοντά. Για να στέλνει συνέχεια, το OwnTracks του πρέπει να είναι στο «Move».', staleMove: 'Αυτό το iPhone έστελνε συνέχεια και σταμάτησε. Ή δεν έχει σήμα, ή έκλεισε το OwnTracks και πρέπει να το ανοίξει μία φορά.', lastRough: 'Κάπου εδώ, {t}', lostOff: 'Η τοποθεσία είναι κλειστή στο κινητό. Αυτή είναι η τελευταία γνωστή θέση.', lostSignal: 'Το κινητό δεν βρίσκει σήμα GPS. Αυτή είναι η τελευταία γνωστή θέση.', lostSaver: 'Η εξοικονόμηση μπαταρίας στο κινητό κρύβει τη θέση όταν σβήνει η οθόνη. Αυτή είναι η τελευταία γνωστή.', lostMock: 'Μια εφαρμογή στο κινητό δίνει ψεύτικη θέση. Αυτή είναι η τελευταία αληθινή.',
  refresh: 'Ανανέωση όλων', refreshOne: 'Ανανέωση', refreshed: 'Ενημερώθηκαν όλοι', noAnswer: 'Δεν απάντησε: {n}', secs: '{n} δευτ.',
  mvWalk: 'Περπατάει, {s}', mvRun: 'Τρέχει, {s}', mvBike: 'Με ποδήλατο, {s}', mvCar: 'Στο αμάξι, {s}', mvShip: 'Στο καράβι, {s}',
  bArrived: 'Έφτασε {t}', bLeft: 'Έφυγε {t}', bArrivedMe: 'Έφτασες {t}', bLeftMe: 'Έφυγες {t}', leftFrom: 'Έφυγε από: {p}', leftSpot: 'Έφυγε από τη στάση', arrivedAt: 'Έφτασε',
  emojiTo: 'Στείλε emoji', emojiOne: 'Emoji για: {n}', emojiOther: 'Όποιο άλλο emoji θες', evEmoji: '{n} έστειλε {e}', evEmojiYou: '{n} σου έστειλε {e}', evEmojiTo: 'Έστειλες {e} σε: {n}',
  pin: 'Κωδικός 4 ψηφίων', pinShow: 'Κωδικός για να μπουν', pinUntil: 'Ισχύει ως τις {t}. Μετά βγαίνει εδώ καινούριος.', pinWhy: 'Ο φίλος σου ανοίγει το Parea και πατάει «Έχω κωδικό».', badpin: 'Λάθος κωδικός, ή έληξε. Κρατάει 10 λεπτά, ζήτα καινούριο.', claimAs: 'Μπαίνεις στην παρέα «{g}» ως {n}.', claimSee: 'Θα βλέπουν τη θέση σου.', claimView: 'Από αυτή τη συσκευή μόνο βλέπεις, δεν στέλνεις θέση.', claimNot: 'Δεν έχει φύγει τίποτα ακόμα. Αν δεν ζήτησες εσύ αυτό το link, γύρνα πίσω.', haveLink: 'Έχω link', havePin: 'Έχω 4 ψηφία', orLink: 'Ή στείλε τους το link',
  photoMine: 'Άλλαξε τη φωτογραφία μου', cropTitle: 'Η φωτογραφία σου', cropHint: 'Σύρε για να τη μετακινήσεις, άνοιξε τα δάχτυλα για ζουμ.', cropZoom: 'Ζουμ', photoBad: 'Δεν άνοιξε αυτή η εικόνα. Δοκίμασε άλλη.',
  byHand: 'Θέση με το χέρι', handTitle: 'Βάλε τη θέση μου με το χέρι', handWhy: 'Διαλέγεις πού φαίνεσαι. Οι φίλοι σου διαβάζουν «θέση με το χέρι» κάτω από το όνομά σου. Το SOS δείχνει πάντα πού είσαι στ’ αλήθεια.', handPick: 'Μετακίνησε τον χάρτη στο σημείο', handHere: 'Δείξε με εδώ', handOn: 'Έβαλες τη θέση σου με το χέρι.', handEnd: 'Πίσω στην αληθινή', handAllow: 'Μπορεί να βάζει τη θέση με το χέρι', handAllowWhy: 'Αυτόν τον διακόπτη τον βλέπεις μόνο εσύ, ως ιδιοκτήτης της εφαρμογής.',
  leavePlaces: 'Σβήσε και τα μέρη που πρόσθεσα', leftDone: 'Έφυγες από: {g}. Σβήστηκαν όλα όσα σε αφορούν.', leftLater: 'Θα διαγραφείς από: {g}, μόλις βρεθεί σύνδεση. Άνοιξε το Parea όταν έχεις σήμα.',
  pinTitle: 'Κουμπί SOS στην αρχική οθόνη', pinWhy: 'Στέλνει SOS χωρίς να ανοίξεις το app.', pinHow: 'Κράτα πατημένη την αρχική οθόνη, διάλεξε «Widgets» και μετά Parea.',
  oemTitle: 'Αν σταματάει μόνο του', oemWhy: 'Κάποια κινητά κλείνουν εφαρμογές για την μπαταρία. Στο δικό σου:', oemOther: 'Βήματα για άλλα κινητά', oemOpen: 'Άνοιξε τις ρυθμίσεις της εφαρμογής',
  oemXiaomi: 'Ρυθμίσεις → Εφαρμογές → Διαχείριση εφαρμογών → Parea: άνοιξε την «Αυτόματη εκκίνηση». | Στην ίδια σελίδα, Εξοικονόμηση μπαταρίας → «Χωρίς περιορισμούς». | Στις πρόσφατες εφαρμογές κράτα πατημένο το Parea και πάτα το λουκέτο.',
  oemSamsung: 'Ρυθμίσεις → Μπαταρία → Όρια χρήσης στο παρασκήνιο → «Εφαρμογές που δεν κοιμούνται αυτόματα» → + → Parea. | Ρυθμίσεις → Εφαρμογές → Parea → Μπαταρία → «Χωρίς περιορισμούς».',
  oemOppo: 'Ρυθμίσεις → Εφαρμογές → Διαχείριση εφαρμογών → Parea → Χρήση μπαταρίας: επίτρεψε τη δραστηριότητα στο παρασκήνιο και την αυτόματη εκκίνηση. | Στις πρόσφατες εφαρμογές άνοιξε το μενού δίπλα στο Parea και πάτα «Κλείδωμα».',
  oemHuawei: 'Ρυθμίσεις → Μπαταρία → Εκκίνηση εφαρμογών → Parea: κλείσε την αυτόματη διαχείριση. | Στο παράθυρο που βγαίνει άνοιξε και τα τρία: αυτόματη εκκίνηση, δευτερεύουσα εκκίνηση, εκτέλεση στο παρασκήνιο.',
  newApp: 'Βγήκε νέα έκδοση της εφαρμογής', newAppWhy: 'Έχει διορθώσεις, και στο SOS. Κατέβασέ τη και άνοιξε το αρχείο. Μένεις συνδεδεμένος.', newAppBtn: 'Λήψη',
  alertsName: 'Ειδοποιήσεις', mapLabel: 'Χάρτης', mapInfo: 'Πληροφορίες χάρτη', qrLabel: 'Κωδικός QR με την πρόσκληση', placeIcon: 'Εικονίδιο', 
  c_blue: 'Μπλε', c_sky: 'Γαλάζιο', c_teal: 'Τιρκουάζ', c_green: 'Πράσινο', c_lime: 'Λαχανί', c_amber: 'Κίτρινο', c_orange: 'Πορτοκαλί', c_rose: 'Ροζ', c_magenta: 'Φούξια', c_violet: 'Μωβ', c_brown: 'Καφέ', c_slate: 'Γκρι',
  i_home: 'Σπίτι', i_school: 'Σχολή', i_work: 'Δουλειά', i_gym: 'Γυμναστήριο', i_coffee: 'Καφές', i_bar: 'Μπαρ', i_food: 'Φαγητό', i_shop: 'Μαγαζί', i_heart: 'Καρδιά', i_star: 'Αστέρι',
  // with the app closed
  awayYes: 'Σε βλέπουν και με κλειστή εφαρμογή', awayNo: 'Σε βλέπουν μόνο όσο είναι ανοιχτό το Parea', awayHow: 'Πώς',
  lackLoc: 'Δεν επιτρέπεται η τοποθεσία: δεν σε βλέπει κανείς', lackExact: 'Λείπει η «Ακριβής τοποθεσία»: σε βλέπουν μόνο περίπου', lackOn: 'Το παρασκήνιο σταμάτησε', bgAgain: 'Ξεκίνα',
  lackAlways: 'Λείπει η τοποθεσία «Πάντα»: δεν ξεκινάει μόνο του', lackBattery: 'Λείπει η εξαίρεση μπαταρίας: το Android μπορεί να το κλείσει', lackLimited: 'Το Android περιορίζει το Parea στο παρασκήνιο', limitedWhy: 'Στις ρυθμίσεις της εφαρμογής, στη «Μπαταρία», διάλεξε «Χωρίς περιορισμούς».', lackAlerts: 'Είναι κλειστές οι ειδοποιήσεις: δεν χτυπάει SOS εδώ',
  lackMove: 'Το OwnTracks δεν είναι στο «Move»: σε βλέπουν ώρες πίσω',
  lackOtAlways: 'Το OwnTracks βλέπει τη θέση σου μόνο όσο είναι ανοιχτό: λείπει το «Πάντα»', lackOt: 'Το OwnTracks σταμάτησε. Τελευταίο σήμα {t}', gapNote: 'Το Android είχε σταματήσει το Parea από τις {a} έως τις {b}', gapFix: 'Τι βοηθάει',
  setupTitle: 'Και με κλειστή εφαρμογή', setupStep: 'Βήμα {n} από {m}', setupSkip: 'Παράλειψη', setupNot: 'Όχι τώρα', setupMaker: 'Κάτι ακόμα για κινητά {m}', setupDid: 'Το έκανα', setupOpen: 'Ρυθμίσεις',
  setupLast: 'Να σε βλέπει η παρέα «{g}» και με κλειστή εφαρμογή;', setupLastWhy: 'Θα βλέπουν πού είσαι και με κλειδωμένη οθόνη. Όσο είναι ανοιχτό, το Android δείχνει μια μόνιμη ειδοποίηση. Το βάζεις σε παύση ή το κλείνεις όποτε θέλεις.', setupYes: 'Ναι, συμφωνώ', setupDone: 'Έτοιμο. Σε βλέπουν και με κλειστή εφαρμογή.',
  activeAgo: 'ενεργό {t}', silent: 'Δεν απαντάει', silentAt: 'Δεν απαντάει · {p}',
  staleSilent: 'Το κινητό δεν απαντάει από τις {t}. Μπορεί να είναι κλειστό ή χωρίς ίντερνετ. Αυτή είναι η τελευταία γνωστή θέση.', staleNoBg: 'Δεν έχει ρυθμίσει το παρασκήνιο, οπότε φαίνεται μόνο όσο έχει ανοιχτό το Parea.',
  chat: 'Chat', chatAll: 'Όλη η παρέα', chatAllNone: 'Γράψε κάτι σε όλους', chatNone: 'Γράψε μήνυμα', chatNobody: 'Μόλις μπει ένας φίλος, θα γράφετε εδώ.', chatEmpty: 'Δεν υπάρχει τίποτα ακόμα.', chatKept: 'Τα μηνύματα σβήνονται σε 7 ημέρες.',
  qWho: 'Ποιος είναι κοντά;', qWhere: 'Πού είσαι;', qCall: 'Πάρε με τηλέφωνο', qCharge: 'Φόρτισε το κινητό 🔋', qDrive: 'Οδήγα προσεκτικά 🚗', qLove: '❤️',
  call: 'Κλήση', callNone: '{n}: δεν έχει βάλει τηλέφωνο. Μπαίνει από Ρυθμίσεις → Όνομα, φωτογραφία, τηλέφωνο.', phoneNo: 'Τηλέφωνο', phoneWhy: 'Προαιρετικό. Το βλέπει η παρέα και σε παίρνει με ένα πάτημα.', phoneBad: 'Αυτός δεν είναι ολόκληρος αριθμός.',
  buzz: 'Χτύπα το κινητό', buzzSure: 'Να χτυπήσει το κινητό για να βρεθεί; ({n}) Ένα Android χτυπάει δυνατά μισό λεπτό, και στο αθόρυβο. Σε iPhone έρχεται ειδοποίηση.', buzzYes: 'Χτύπα το', buzzOk: '{n}: το κινητό χτυπάει.',
  buzzOld: '{n}: πήγε ειδοποίηση. Για να χτυπάει δυνατά, θέλει τη νέα έκδοση της εφαρμογής.', buzzPush: '{n}: στάλθηκε ειδοποίηση. Σε αυτό το κινητό δεν γίνεται να χτυπήσει δυνατά.', buzzSilent: '{n}: το κινητό δεν πιάνεται τώρα.', buzzSoon: 'Μόλις το έκανες. Ξανά σε ένα λεπτό.', buzzOff: '{n}: δεν αφήνει να χτυπάνε το κινητό.',
  buzzFrom: 'Ψάχνουν αυτό το κινητό: {n}', buzzFound: 'Το βρήκα', buzzPref: 'Οι φίλοι μπορούν να χτυπήσουν το κινητό μου', buzzPrefWhy: 'Για να βρεθεί. Το Android χτυπάει δυνατά, και στο αθόρυβο.',
  watch: 'Πες μου αν…', wTitle: 'Πες μου αν… ({n})', wLate: 'δεν φτάσει', wStill: 'δεν κουνηθεί', wPlace: 'Πού', wBy: 'Ως τις', wDays: 'Ποιες μέρες', wDaysWhy: 'Καμία: μόνο μία φορά.', wHours: 'Για πόση ώρα', wHoursN: '{h} ώρες',
  wLateWhy: 'Θα σου έρθει ειδοποίηση αν ως τότε δεν είναι εκεί και δεν έχει περάσει τις τελευταίες τρεις ώρες.', wStillWhy: 'Θα σου έρθει ειδοποίηση αν μείνει στο ίδιο σημείο τόση ώρα. Μετράει και ο ύπνος.', wKnows: '{n}: θα το ξέρει, το βλέπει στην εφαρμογή.',
  wSet: 'Εντάξει, βάλ’ το', wNoPlaces: 'Πρώτα πρόσθεσε ένα μέρος, π.χ. σπίτι ή σχολή.', wFull: 'Έχεις ήδη {n} τέτοια. Σβήσε πρώτα ένα.', wOnce: 'Μία φορά', wDaily: 'Κάθε μέρα', wWork: 'Δευτέρα ως Παρασκευή', wEnd: 'Σαββατοκύριακο',
  wLateLine: 'Δεν έφτασε ως τις {t}: {p}', wStillLine: 'Δεν κουνήθηκε για {h} ώρες', wYours: 'Θα σου έρθει ειδοποίηση αν', wAbout: 'Ποιος ειδοποιείται για σένα', wTold: 'Ειδοποιείται: {n}', wRefuse: 'Δεν θέλω', wDone: 'Μπήκε. Το βλέπει και: {n}.',
  mutePlaces: 'Πες μου όταν φτάνει ή φεύγει', muteOff: 'Κλειστό για όλους, από τις Ρυθμίσεις',
  evWatchLate: 'Αν δεν είσαι εκεί ως τις {t} ({p}), θα ειδοποιηθεί: {n}', evWatchStill: 'Αν δεν κουνηθείς για {h} ώρες, θα ειδοποιηθεί: {n}', evWatchMine: 'Ζήτησες να ειδοποιείσαι για: {n}', evNowatch: '{n}: δεν θέλει να ειδοποιείσαι', evNowatchMe: 'Αρνήθηκες: δεν ειδοποιείται πια για σένα {n}',
  evLate: '{n}: δεν έφτασε ως τις {t} ({p})', evLateMe: 'Δεν ήσουν εκεί ως τις {t} ({p}). Ειδοποιήθηκε: {n}', evStill: '{n}: χωρίς κίνηση για {h} ώρες', evStillMe: 'Δεν κουνήθηκες για {h} ώρες. Ειδοποιήθηκε: {n}',
  drive: 'Οδήγηση', drTitle: 'Οδήγηση, τελευταίες 7 ημέρες', drPref: 'Αναφορά οδήγησης', drPrefWhy: 'Στο αμάξι το κινητό σου μετράει ταχύτητα, απότομα φρένα και γκάζια, και αν το κρατάς στο χέρι. Τα βλέπει η παρέα.',
  drTrips: 'Διαδρομές', drKm: 'Απόσταση', drTop: 'Μέγιστη ταχύτητα', drBrakes: 'Απότομα φρένα', drJumps: 'Απότομα γκάζια', drFast: 'Πάνω από 130 χλμ/ώ', drHand: 'Κινητό στο χέρι', drNone: 'Καμία διαδρομή με αμάξι τις τελευταίες 7 ημέρες.', drNote: 'Το μετράει το κινητό. Δεν ξέρει ποιος οδηγεί: μπορεί να ήταν συνοδηγός.', drTrip: '{d}, έως {s}',
  guard: 'Έχετε τον νου σας', guardWhy: 'Αν δεν πεις ως τότε ότι είσαι καλά, ειδοποιούνται οι φίλοι σου και βλέπουν πού είσαι.', guardNote: 'Για ποιο λόγο (προαιρετικά)', guardHint: 'π.χ. γυρίζω σπίτι με τα πόδια', guardStart: 'Ξεκίνα',
  guardOn: 'Πες ότι είσαι καλά ως τις {t}, αλλιώς ειδοποιούνται οι φίλοι.', guardMore: '+15΄', guardOver: 'Δεν απάντησες ως τις {t} και ειδοποιήθηκαν οι φίλοι σου.', guardOf: 'Ζήτησε να έχετε τον νου σας ως τις {t}.', guardGone: '{n}: δεν είπε ότι είναι καλά ως τις {t}',
  evGuard: '{n}: ζήτησε να έχετε τον νου σας ως τις {t}', evGuardMine: 'Ζήτησες να έχουν τον νου τους ως τις {t}', evFine: '{n}: είπε ότι είναι καλά', evUnsafe: '{n}: δεν είπε ότι είναι καλά ως τις {t}', evLanded: '{n}: προσγειώθηκε, περίπου {k} χλμ. μακριά',
  m15: '15 λεπτά', m30: '30 λεπτά', h1: '1 ώρα', h2: '2 ώρες', h8: '8 ώρες', forLong: 'Για πόση ώρα',
  live2: 'Δείξε πού είμαι σε κάποιον άλλον', live2Why: 'Ένα link για κάποιον που δεν είναι στην παρέα. Δείχνει μόνο εσένα, για όση ώρα θες, και δεν χρειάζεται εφαρμογή.', liveMake: 'Φτιάξε το link', liveOn: 'Όποιος έχει το link σε βλέπει ως τις {t}.', liveStop: 'Σταμάτα', liveText: 'Δες πού είμαι, ως τις {t}:', liveGone: 'Το link δεν δουλεύει πια.',
  lvEnds: 'Λήγει στις', lvOver: 'Αυτό το link έληξε. Ζήτα καινούργιο.', lvPaused: '{n}: έχει κάνει παύση στη θέση.', lvNone: 'Δεν υπάρχει ακόμα θέση.', lvAsk: 'Τι είναι το Parea;',
  park: 'Πού πάρκαρα', parkNone: 'Δεν υπάρχει διαδρομή με αμάξι στο ιστορικό σου.', parkOff: 'Το ιστορικό σου είναι κλειστό, οπότε δεν το ξέρω.', parkOn: 'Είσαι ακόμα στον δρόμο.', parkAt: 'Πάρκαρες στις {t}', car: 'Αμάξι',
  crash: 'Εντοπισμός τρακαρίσματος (δοκιμαστικό)', crashWhy: 'Αν στο αμάξι γίνει δυνατό χτύπημα και σταματήσεις, το κινητό χτυπάει 30 δευτερόλεπτα. Αν δεν πατήσεις «Είμαι καλά», φεύγει SOS μόνο στους φίλους σου: δεν καλεί βοήθεια. Μπορεί να μην το πιάσει ή να κάνει λάθος, και δεν έχει δοκιμαστεί σε αληθινό τρακάρισμα.', sosCrash: 'Πιθανό τρακάρισμα: το κινητό ένιωσε δυνατό χτύπημα στο αμάξι και δεν απάντησε κανείς.',
  sharingRoughTo: 'Σε βλέπουν μόνο περίπου, ως τις {t}', noLimit: 'Χωρίς όριο',
  lasts: 'Πόσο θα κρατήσει η παρέα;', lastsEver: 'Για πάντα', lastsDay: 'Μία μέρα', lastsWeek: 'Μία εβδομάδα', lastsWhy: 'Μετά σβήνεται μόνη της, με όλα όσα έχει μέσα.', lastsTo: 'ως {t}', lastsOver: 'Η «{g}» ήταν προσωρινή παρέα και τελείωσε.',
  steps: 'περίπου {n} βήματα', savePlace: 'Αποθήκευση ως μέρος',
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
/** A distance: to the nearest ten metres, because no phone knows better. `to` 1 for what somebody has chosen themselves. */
export const far = (m, to = 10) => (m < 950 ? `${Math.max(10, Math.round(m / to) * to)} ${lang === 'el' ? 'μ.' : 'm'}`
  : `${(m / 1000).toLocaleString(loc(), { maximumFractionDigits: m < 9950 ? 1 : 0 })} ${lang === 'el' ? 'χλμ.' : 'km'}`);
export const fast = (ms) => `${Math.round(ms * 3.6)} ${lang === 'el' ? 'χλμ/ώ' : 'km/h'}`;

/** "now", "4 min", "3 h", "Mon" … for how long ago something was. */
export function ago(ts, now) {
  const s = Math.max(0, (now - ts) / 1000), el = lang === 'el';
  if (s < 20) return t('live');
  if (s < 90) return t('secs', { n: Math.round(s / 5) * 5 });
  if (s < 3570) return `${Math.round(s / 60)} ${el ? 'λεπ.' : 'min'}`;
  if (s < 84600) return `${Math.round(s / 3600)} ${el ? 'ώρ.' : 'h'}`;
  return new Date(ts).toLocaleDateString(loc(), { weekday: 'short' });
}

/** The same, inside a sentence: "26 min ago", or since when if it's been a day. */
export const since = (ts, now) => (now - ts < 20e3 ? t('live') : now - ts < 846e5 ? t('before', { t: ago(ts, now) }) : `${new Date(ts).toLocaleDateString(loc(), { weekday: 'long' })} ${clock(ts)}`);

/** A clock time, with the weekday added only when it could be mistaken. */
export function when(ts, now) {
  return Math.abs(now - ts) < 12 * 36e5 ? clock(ts) : `${clock(ts)} (${new Date(ts).toLocaleDateString(loc(), { weekday: 'short' })})`;
}

export function day(ts, now) {
  const d = new Date(ts).toDateString(), then = new Date(now);
  if (d === then.toDateString()) return t('today');
  then.setDate(then.getDate() - 1);                                       // not 24 hours ago: twice a year a day has 23 or 25
  if (d === then.toDateString()) return t('yesterday');
  return new Date(ts).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "8h 20m", for where there is little room. */
export function short(ms) {
  const m = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(m / 60), [a, b] = lang === 'el' ? ['ω', 'λ'] : ['h', 'm'];
  return !h ? `${m}${b}` : `${h}${a}${m % 60 ? ` ${m % 60}${b}` : ''}`;
}

/** "Wed", or "Wed 23" when that could be two days. */
export const weekday = (ts, now) => new Date(ts).toLocaleDateString(loc(), { weekday: 'short', ...(now - ts > 6 * 864e5 && { day: 'numeric' }) });

export function lasted(ms) {
  const m = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(m / 60), el = lang === 'el';
  if (!h) return `${m} ${el ? 'λεπ.' : 'min'}`;
  return `${h} ${el ? 'ώρ.' : 'h'}${m % 60 ? ` ${m % 60} ${el ? 'λεπ.' : 'min'}` : ''}`;
}
