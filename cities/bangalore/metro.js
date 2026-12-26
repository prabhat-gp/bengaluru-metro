/* What the trip planner and the drawing of the lines need to know about Namma Metro, besides public/data/bangalore/net.json */

// as reported on 23 December 2026
const NEWS = {
  pink: 'All of it runs underground. Trains have been tested there since 5 December 2026. In October the stations were 90% finished.',
  blueA: 'Test trains have been running from KR Pura since 24 November 2026.',
  blueB: 'Airport to Hebbala is planned for the end of 2027, and Hebbala to KR Pura for early 2028.',
  phase3:
    'The central government approved it in August 2024. Buildings in the way are being cleared. Work on the line itself has not started.',
  red: 'The state approved it in December 2024. The central government has not decided yet.',
};
const BMRCL = ['BMRCL, 22 Oct 2026', 'https://nammaward.in/wardpulse/metro-review-seeks-faster-work-and-restored-road-space'];
const SOURCES = {
  pink: [BMRCL, ['bengalurumetro.in', 'https://bengalurumetro.in/bangalore-metro-pink-line.html']],
  blueA: [BMRCL, ['bengalurumetro.in', 'https://bengalurumetro.in/bangalore-metro-blue-line.html']],
  blueB: [BMRCL],
  phase3: [
    [
      'Deccan Herald',
      'https://www.deccanherald.com/india/karnataka/bengaluru/japan-to-lend-rs-6100-crore-for-namma-metros-phase-3-project-deadline-pushed-to-april-2032-3943140',
    ],
    ['mypropertypoint.com', 'https://mypropertypoint.com/blog/namma-metro-phase-3-stations-list-orange-line-2026'],
  ],
  red: [
    ['trak.in', 'https://trak.in/stories/namma-metros-hebbal-sarjapur-corridor-delayed-to-april-2033/'],
    ['News First', 'https://newsfirstprime.com/bengaluru/no-timeline-yet-for-namma-metro-red-line-approval-says-centre-12208029'],
  ],
};

export const METRO = {
  lineNames: {
    PURPLE: 'Purple Line',
    GREEN: 'Green Line',
    YELLOW: 'Yellow Line',
    PINK: 'Pink Line',
    BLUE: 'Blue Line',
    ORANGE: 'Orange Line',
    GREY: 'Grey Line',
    RED: 'Red Line',
  },
  lineLetters: { PURPLE: 'P', GREEN: 'G', YELLOW: 'Y', PINK: 'Pk', BLUE: 'B', ORANGE: 'O', GREY: 'Gy', RED: 'R' },
  trackLetters: { P: 'PURPLE', G: 'GREEN', Y: 'YELLOW', K: 'PINK' }, // in the plans of the stations where people change
  fronts: { PURPLE: ['round', 0], GREEN: ['round', 0], YELLOW: ['slanted', 1], PINK: ['slanted', 2] }, // see textures/train.js
  high: {
    YELLOW: { from: 'RGDT', to: 'SBJT', height: 18.5, slope: 420 }, // on top of a road flyover
    PINK: { from: 'JDHP', to: 'JDHP', height: 27.5, slope: 480 }, // over the Yellow Line
  },
  low: { GREEN: 'KGWA' },
  flyover: { line: 'YELLOW', from: 'RGDT', to: 'SBJT', height: 8.6 },
  quickPicks: ['KGWA', 'WHTM', 'ETCT'],
  wellKnown: ['MAGR', 'IDN', 'ETCT', 'BYPH', 'YPM', 'ITPL', 'BSNK', 'JYN'], // named on the map before the others
  popular: ['KGWA', 'MAGR', 'WHTM', 'ETCT', 'IDN', 'BSNK'],
  sample: { from: 'ISKCON Temple', to: 'Church Street', text: 'ISKCON Temple to Church Street, door to door' },
  middle: { x: 70, z: 2676 }, // of the district
  named: ['KGWA', 'WHTM', 'CLGA', 'BIET', 'GTGR', 'BMSD', 'RVR'],
  namedWhenLarge: ['KGWA', 'WHTM', 'CLGA', 'BIET', 'APTS', 'BMSD', 'GTGR', 'MAGR', 'ETCT', 'YPM', 'RVR'],
  openNote: '{n} stations are open. Three of them join two lines.',
  future: { years: [0, 2027, 2028, 2039], news: NEWS, sources: SOURCES },
};
