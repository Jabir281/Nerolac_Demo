import { rooms } from './rooms';
import { shadeById } from './shades';
import type { RoomId } from '../types';

const compositions: [RoomId, string, string][] = [
  ['living', 'crisp', 'haystack'],
  ['bedroom', 'burnished-green', 'crisp'],
  ['dining', 'red-ranch', 'cotton-rolls'],
  ['living', 'royalty-blue', 'light-sky'],
  ['bedroom', 'burnt-toast', 'haystack'],
  ['dining', 'cornerstone', 'bison-beige'],
  ['bedroom', 'ashberry', 'light-sky'],
  ['living', 'irish-green', 'crisp-green'],
  ['dining', 'haystack', 'slight-smile'],
];

export const exhibits = compositions.map(([roomId, primary, companion]) => ({
  room: rooms.find(room => room.id === roomId)!,
  shade: shadeById[primary],
  companion: shadeById[companion],
  image: `/exhibits/${primary}.webp`,
}));
