import { makeBus, door, modernFront, plainFront, rear, wear, windows } from '../../src/engine/vehicles/buses.js';
import { makeCar, makeVan } from '../../src/engine/vehicles/cars.js';
import { makeRickshaw } from '../../src/engine/vehicles/rickshaws.js';
import { makeMotorbike, makeScooter } from '../../src/engine/vehicles/two-wheelers.js';
import { MATT } from '../../src/engine/vehicles/sheets.js';

// painted after photos of the real ones on Wikimedia Commons
const DEEP_BLUE = '#284887',
  SKY_BLUE = '#3f9cc4',
  BOARDS = [
    '500-D  ಹೆಬ್ಬಾಳ HEBBAL',
    '335-E  ಮೆಜೆಸ್ಟಿಕ್ MAJESTIC',
    '201-R  ಜಯನಗರ JAYANAGAR',
    '401-K  ಯಶವಂತಪುರ YESHWANTHPUR',
    '365    ಬನ್ನೇರುಘಟ್ಟ BANNERGHATTA',
    'V-500CA  ITPL',
  ];

const electricBus = () =>
  makeBus({
    length: 11.9,
    height: 3.15,
    hump: [
      [2.2, 5.3, 0.34, '#3f9cc4'],
      [-4.6, -1.6, 0.26, '#d8dde0'],
    ],
    roof: [0.09, 0.32, 0.5],
    paint: {
      boards: BOARDS,
      side: (p) => {
        p.rect(p.back, p.front, 2.68, 3.15, SKY_BLUE, MATT);
        // white and light blue waves towards the front
        p.area(
          [
            [2.4, 0.3],
            [3.3, 0.3],
            [5.6, 1.25],
            [5.95, 1.25],
            [5.95, 1.02],
            [4.1, 0.3],
          ],
          '#4fbce6',
        );
        p.area(
          [
            [1.7, 0.3],
            [2.1, 0.3],
            [5.3, 1.25],
            [4.8, 1.25],
          ],
          '#e8f1f5',
        );
        for (let i = 0; i < 5; i++) p.disc(1.2 - i * 0.42, 0.55 + i * 0.09, 0.09 - i * 0.012, '#dbe9f0');
        windows(p, -5.55, p.isLeft ? 4.35 : 5.3, 1.34, 2.5, p.isLeft ? 6 : 7);
        if (p.isLeft) {
          door(p, 4.55, 5.7, 0.4, 2.55);
          door(p, -0.95, 0.45, 0.4, 2.55);
        }
        p.disc(-2.6, 0.92, 0.3, '#e9efe4');
        p.disc(-2.6, 0.92, 0.26, '#4f9a45');
        p.text('ELECTRIC', -2.6, 0.92, 0.09, '#ffffff', { long: 0.5 });
        p.text('ಬಿ.ಎಂ.ಟಿ.ಸಿ  BMTC', -4.35, 0.98, 0.2, '#ffffff', { long: 2 });
        wear(p, 0.28);
      },
      front: (p) => modernFront(p, { name: 'ಬಿ.ಎಂ.ಟಿ.ಸಿ BMTC', number: 'KA 51 AK 4178' }),
      back: (p) => {
        p.rect(-1.26, 1.26, 2.68, 3.15, SKY_BLUE, MATT);
        rear(p, { name: 'BMTC', number: 'KA 51 AK 4178' });
      },
    },
  });
// cream above, dark blue below, sliding windows with bars
const ordinaryBus = () =>
  makeBus({
    length: 11,
    height: 3.05,
    isLow: false,
    roof: [0.62, 0.61, 0.55],
    paint: {
      boards: BOARDS,
      side: (p) => {
        p.rect(p.back, p.front, 0.98, 1.06, '#2f7fc4', MATT);
        p.rect(p.back, p.front, 0.3, 0.98, '#20386f', MATT);
        windows(p, -5.15, p.isLeft ? 3.9 : 4.6, 1.42, 2.36, p.isLeft ? 7 : 8, { isOpen: true, frame: '#aeb2ae' });
        if (p.isLeft) {
          door(p, 4.05, 5.05, 0.45, 2.4, '#6d7478');
          door(p, -5.1, -4.15, 0.45, 2.4, '#6d7478');
        }
        p.text('ಬೆಂಗಳೂರು ಮಹಾನಗರ ಸಾರಿಗೆ ಸಂಸ್ಥೆ', 0.3, 2.72, 0.2, '#20386f', { long: 6 });
        p.text('BMTC', 1.2, 0.76, 0.22, '#e8e4d2', { long: 2 });
        wear(p, 0.4);
      },
      front: (p) => {
        p.rect(-1.26, 1.26, 0.3, 1.16, '#20386f', MATT);
        plainFront(p, { name: 'ಬಿ.ಎಂ.ಟಿ.ಸಿ BMTC', number: 'KA 57 F 2231' });
      },
      back: (p) => {
        p.rect(-1.26, 1.26, 0.3, 1.16, '#20386f', MATT);
        rear(p, { name: 'BMTC', number: 'KA 57 F 2231', up: 2.35 });
      },
    },
  });
const coolBus = () =>
  makeBus({
    length: 12,
    height: 3.2,
    hump: [[-3.4, 0.6, 0.2, '#cfd8dc']],
    roof: [0.5, 0.56, 0.6],
    paint: {
      boards: [
        'V-335E  ITPL',
        'KIA-9  ವಿಮಾನ ನಿಲ್ದಾಣ AIRPORT',
        'V-356CW  E-CITY',
        'KIA-8  AIRPORT',
        'V-500D  ಹೆಬ್ಬಾಳ',
        'KIA-14 AIRPORT',
      ],
      side: (p) => {
        p.rect(p.back, p.front, 1.14, 1.2, '#f3b81c', MATT);
        p.area(
          [
            [-6, 0.3],
            [-3.2, 0.3],
            [-0.6, 1.14],
            [-6, 1.14],
          ],
          '#e9f1f4',
        );
        windows(p, -5.6, p.isLeft ? 4.3 : 5.4, 1.4, 2.62, p.isLeft ? 5 : 6);
        if (p.isLeft) {
          door(p, 4.5, 5.75, 0.38, 2.6);
          door(p, -0.7, 0.75, 0.38, 2.6);
        }
        p.text('ವಜ್ರ  VAJRA', 0.6, 0.76, 0.3, '#ffffff', { long: 2.4 });
        wear(p, 0.22);
      },
      front: (p) => modernFront(p, { name: 'ವಜ್ರ VAJRA', number: 'KA 57 F 0817' }),
      back: (p) => rear(p, { name: 'VAJRA', number: 'KA 57 F 0817' }),
    },
  });

// KSRTC, to other towns: red with white, windows that open
const redCoach = () =>
  makeBus({
    length: 11.6,
    height: 3.2,
    isLow: false,
    roof: [0.5, 0.09, 0.07],
    paint: {
      boards: ['ಮೈಸೂರು MYSURU', 'ತುಮಕೂರು TUMAKURU', 'ಹಾಸನ HASSAN', 'ಮಂಗಳೂರು MANGALURU', 'ಕೋಲಾರ KOLAR', 'ಶಿವಮೊಗ್ಗ SHIVAMOGGA'],
      side: (p) => {
        p.rect(p.back, p.front, 1.02, 1.3, '#ece7dc', MATT);
        p.area(
          [
            [p.back, 1.02],
            [-1.5, 1.02],
            [-3.4, 0.3],
            [p.back, 0.3],
          ],
          '#ece7dc',
          MATT,
        );
        windows(p, -5.4, p.isLeft ? 4.4 : 5.1, 1.5, 2.45, 8, { isOpen: true, frame: '#a9aca9' });
        if (p.isLeft) door(p, 4.55, 5.45, 0.45, 2.45, '#7d1a14');
        p.text('ಕರ್ನಾಟಕ ಸಾರಿಗೆ', 0.6, 2.82, 0.24, '#f4efe2', { long: 4 });
        p.text('KSRTC', 2.5, 0.68, 0.26, '#f4efe2', { long: 2 });
        wear(p, 0.42);
      },
      front: (p) => plainFront(p, { name: 'ಕ.ರಾ.ರ.ಸಾ.ಸಂ KSRTC', number: 'KA 57 F 1184' }),
      back: (p) => rear(p, { name: 'KSRTC', number: 'KA 57 F 1184', up: 2.4 }),
    },
  });

const auto = (words) => () =>
  makeRickshaw({ colours: { body: '#17633a', hood: '#eab308', band: '#eab308' }, words, plate: 'KA 04 AB 3190' });

/** What drives in Bangalore. role and share: see src/engine/city/traffic.js. mix: how often each role is seen */
export const VEHICLES = {
  mix: { two: 42, car: 30, rickshaw: 17, bus: 8, van: 3, coach: 1 },
  types: [
    { role: 'bus', share: 44, make: electricBus, paints: [DEEP_BLUE] },
    { role: 'bus', share: 44, make: ordinaryBus, paints: ['#ece4c9'] },
    { role: 'bus', share: 12, make: coolBus, paints: ['#5b9dbb'] },
    { role: 'coach', share: 100, make: redCoach, paints: ['#a81f1a', '#a81f1a', '#b8302a'] },
    { role: 'rickshaw', share: 60, make: auto('ನಮ್ಮ ಆಟೋ'), paints: ['#ffffff'] },
    { role: 'rickshaw', share: 40, make: auto('ಶುಭ ಪ್ರಯಾಣ'), paints: ['#ffffff'] },
    {
      role: 'car',
      share: 42,
      make: () => makeCar('hatchback'),
      paints: ['#f2f2ee', '#f2f2ee', '#b9bcbe', '#8f1d1a', '#5d6063', '#1f3f74'],
    },
    {
      role: 'car',
      share: 30,
      make: () => makeCar('suv', { plate: 'KA 03 NB 6620' }),
      paints: ['#f2f2ee', '#16181b', '#5d6063', '#7a1a18', '#24405c'],
    },
    {
      role: 'car',
      share: 16,
      make: () => makeCar('sedan', { plate: 'KA 01 MR 9054' }),
      paints: ['#f2f2ee', '#b9bcbe', '#16181b', '#4a3a30'],
    },
    {
      role: 'car',
      share: 12,
      make: () => makeCar('sedan', { plate: 'KA 05 AH 7713', plateColour: '#f2b807' }),
      paints: ['#f5f5f1'],
    },
    { role: 'two', share: 34, make: () => makeScooter(), paints: ['#e9e9e6', '#7c1f1f', '#2c4a7a', '#23262b', '#6b7a80'] },
    { role: 'two', share: 12, make: () => makeScooter({ hasPassenger: true }), paints: ['#a8752a', '#c9cbcc', '#23262b'] },
    { role: 'two', share: 38, make: () => makeMotorbike(), paints: ['#23262b', '#7c1f1f', '#1d3a63', '#5a5d60'] },
    {
      role: 'two',
      share: 16,
      make: () => makeMotorbike({ hasPassenger: true, helmet: [0.04, 0.04, 0.045] }),
      paints: ['#2f3a2a', '#23262b'],
    },
    { role: 'van', share: 100, make: () => makeVan({ words: 'ನಂದಿ TRANSPORT' }), paints: ['#f0efe9', '#e9e4d4', '#b8c4cc'] },
  ],
};
