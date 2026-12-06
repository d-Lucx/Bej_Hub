'use client';

import { useEffect, useRef, useState } from 'react';
import type Phaser from 'phaser';
import { castlePath, castleStops, castleTiles, castleTile, projectCastleTile as project,
  greatHallDais, greatHallHouseTables,
  castleTileHalfWidth as halfWidth, castleTileHalfHeight as halfHeight } from '../../src/hogwarts/castle-walk';
import { castleHandoffStepMs, castleHandoffWaypoints } from '../../src/hogwarts/castle-handoff';
import { castleAmbientCharacters, castleStationCharacters } from '../../src/hogwarts/castle-ambient';

const width = 1400;
const height = 1215;

function gargoylePosition() {
  const { x, y } = project(castleTile(castleStops.headmasterThreshold)!);
  return { x: x + 19, y: y - 15 };
}

function requirementDoorPosition() {
  const { x, y } = project(castleTile(castleStops.requirementDoor)!);
  return { x: x + 18, y: y - 13 };
}

function trophyCasePosition() {
  const { x, y } = project(castleTile(castleStops.trophyCase)!);
  return { x: x + 18, y: y - 13 };
}

function restrictedRopePosition() {
  const { x, y } = project(castleTile(castleStops.restrictedThreshold)!);
  return { x: x - 21, y: y + 12 };
}

function chamberBasinPosition() {
  const { x, y } = project(castleTile(castleStops.chamberBasin)!);
  return { x: x - 16, y: y - 12 };
}

function paintCastle(g: Phaser.GameObjects.Graphics) {
  const floors = {
    'Great Hall': [0x66565a, 0x756467],
    'Side gallery': [0x6c5d60, 0x786766],
    'Trophy Room': [0x605465, 0x6e6271],
    'Central stair': [0x777b79, 0x8a8b77],
    'Teaching landing': [0x4d636a, 0x59727a],
    Library: [0x75593f, 0x846447],
    'Transfiguration Classroom': [0x625957, 0x726360],
    'Charms Classroom': [0x645b63, 0x756872],
    'Defense Against the Dark Arts': [0x4c4a58, 0x5b5361],
    'Upper landing': [0x5f696e, 0x717b7c],
    'Hospital Wing': [0x536566, 0x667777],
    'Washroom alcove': [0x535c6b, 0x636878],
    'Seventh-floor gallery': [0x675b68, 0x766976],
    'Room of Requirement threshold': [0x5d5362, 0x6b5c6b],
    'Headmaster’s Office threshold': [0x5c505e, 0x6b5d68],
    'Gryffindor Common Room': [0x72444c, 0x81565d],
    'Ravenclaw Common Room': [0x414d67, 0x52617a],
    'Kitchens': [0x66514a, 0x795c4f],
    'Kitchen passage': [0x6f6258, 0x7b6a5d],
    'Hufflepuff Common Room': [0x575846, 0x69654e],
    'Dungeon landing': [0x4d4756, 0x595060],
    'Potions Classroom': [0x504452, 0x5f5260],
    'Slytherin Common Room': [0x3c5257, 0x486268],
  };
  for (const tile of [...castleTiles].sort((a, b) => project(a).y - project(b).y)) {
    const { x, y } = project(tile);
    const left = { x: x - halfWidth, y };
    const top = { x, y: y - halfHeight };
    const right = { x: x + halfWidth, y };
    const bottom = { x, y: y + halfHeight };
    const thickness = tile.room === 'Central stair' ? 16 : 12;
    const side = (p: typeof left) => ({ x: p.x, y: p.y + thickness });
    g.fillStyle(0x252331).fillPoints([left, bottom, side(bottom), side(left)], true);
    g.fillStyle(0x34303c).fillPoints([bottom, right, side(right), side(bottom)], true);
    const color = floors[tile.room][Math.abs(tile.x + tile.y) % 2];
    g.fillStyle(color).fillPoints([left, top, right, bottom], true);
    g.lineStyle(1, 0x1b1720, 0.45).strokePoints([left, top, right, bottom], true);
    g.lineStyle(1, 0xffd895, 0.17).strokePoints([left, top, right], false);
    if (tile.room === 'Great Hall' && tile.y === 5) {
      const runner = [
        { x: top.x - 14, y: top.y + 7 }, { x: right.x - 14, y: right.y + 7 },
        { x: bottom.x + 14, y: bottom.y - 7 }, { x: left.x + 14, y: left.y - 7 },
      ];
      g.fillStyle((tile.x % 2) === 0 ? 0x78323c : 0x823841).fillPoints(runner, true);
      g.lineStyle(2, 0xc28c51).lineBetween(runner[0].x, runner[0].y, runner[1].x, runner[1].y);
      g.lineStyle(2, 0xc28c51).lineBetween(runner[3].x, runner[3].y, runner[2].x, runner[2].y);
    }
    if (tile.room === 'Central stair') {
      for (const step of [-9, 0, 9]) {
        g.lineStyle(2, 0xd7cb9e, 0.65).lineBetween(x - 23 + step, y + 4 + step, x + 8 + step, y - 11 + step);
      }
    } else if ((tile.x + tile.y) % 3 === 0) {
      g.fillStyle(0xffdc9b, 0.24).fillRect(x - 11, y + 3, 3, 2).fillRect(x + 12, y - 5, 4, 2);
    }
  }
  for (const tile of castleTiles.filter(t =>
    (t.room === 'Charms Classroom' && t.y === -4) ||
    (t.room === 'Hospital Wing' && t.y === -1) ||
    (t.room === 'Defense Against the Dark Arts' && t.y === 8) ||
    (t.room === 'Transfiguration Classroom' && t.y === 0 && t.x !== 8) ||
    ((t.room === 'Great Hall' || t.room === 'Library') && t.y === 3))) {
    const { x, y } = project(tile);
    const rise = tile.room === 'Great Hall' ? 84 :
      tile.room === 'Charms Classroom' || tile.room === 'Defense Against the Dark Arts' ? 50 : 67;
    const corners = [{ x, y: y - halfHeight }, { x: x + halfWidth, y }];
    const upper = corners.map(p => ({ x: p.x, y: p.y - rise }));
    g.fillStyle(tile.room === 'Great Hall' ? 0x3e3540 : 0x363340).fillPoints([...corners, upper[1], upper[0]], true);
    g.lineStyle(3, 0x4c475c).lineBetween(upper[0].x, upper[0].y, upper[1].x, upper[1].y);
    for (const row of [15, 30, 45, 60].filter(row => row < rise)) {
      g.lineStyle(1, 0x241f2c, 0.8).lineBetween(x, y - halfHeight - row, x + halfWidth, y - row);
    }
    g.lineStyle(3, 0x6f585f).lineBetween(x + 2, y - 12, x + 2, y - rise - 17);
    const arch = [
      { x: x + 10, y: y - rise + 32 }, { x: x + 10, y: y - rise + 9 },
      { x: x + 17, y: y - rise + 1 }, { x: x + 24, y: y - rise + 15 },
      { x: x + 24, y: y - rise + 39 },
    ];
    g.fillStyle(0x253455).fillPoints(arch, true);
    g.lineStyle(2, 0x9d765d).strokePoints(arch, true);
    g.fillStyle(0xffdb91, 0.8).fillRect(x + 14, y - rise + 17, 2, 2).fillRect(x + 19, y - rise + 25, 2, 2);
    g.fillStyle(0xffa254, 0.09).fillCircle(x + 30, y - 24, 18);
    g.fillStyle(0xffa254, 0.14).fillCircle(x + 30, y - 24, 10);
    g.fillStyle(0xe9b77c).fillRect(x + 29, y - 25, 3, 7);
    g.fillStyle(0xffebac).fillRect(x + 30, y - 29, 2, 4);
    g.fillStyle(0xb68955).fillRect(x + 26, y - 18, 9, 2);
  }
  const shelf = project(castleTile(castleStops.shelf)!);
  for (const id of ['-5,4', '-4,4', '-3,4']) {
    const { x, y } = project(castleTile(id)!);
    g.fillStyle(0x39313e).fillPoints([
      { x, y: y - halfHeight }, { x: x + halfWidth, y },
      { x: x + halfWidth, y: y - 55 }, { x, y: y - halfHeight - 55 },
    ], true);
    g.lineStyle(2, 0x6d5862).lineBetween(x, y - halfHeight - 55, x + halfWidth, y - 55);
    for (const row of [14, 28, 42]) {
      g.lineStyle(1, 0x27222d).lineBetween(x, y - halfHeight - row, x + halfWidth, y - row);
    }
    g.fillStyle(0xffa254, 0.15).fillCircle(x + 28, y - 31, 13);
    g.fillStyle(0xffe7a4).fillRect(x + 27, y - 36, 3, 6);
  }
  const trophy = trophyCasePosition();
  g.fillStyle(0x322431).fillRect(trophy.x - 22, trophy.y - 18, 44, 20);
  g.fillStyle(0x9e6b46).fillRect(trophy.x - 24, trophy.y - 25, 48, 8);
  g.fillStyle(0x8096aa, 0.36).fillRect(trophy.x - 21, trophy.y - 50, 42, 25);
  g.lineStyle(2, 0xc69d67).strokeRect(trophy.x - 21, trophy.y - 50, 42, 25);
  for (const [offset, metal] of [[-12, 0xe9b757], [0, 0xd3c7bb], [12, 0xcc8e52]]) {
    const x = trophy.x + offset;
    g.fillStyle(metal).fillRect(x - 4, trophy.y - 42, 8, 5)
      .fillRect(x - 1, trophy.y - 37, 2, 6).fillRect(x - 4, trophy.y - 31, 8, 2);
  }
  g.lineStyle(1, 0xc2d2dc, 0.75).lineBetween(trophy.x + 4, trophy.y - 47, trophy.x + 18, trophy.y - 40);
  for (const offset of [-27, 0, 27]) {
    const x = shelf.x + offset;
    const y = shelf.y - 60 + offset / 3;
    g.fillStyle(0x2a1d22).fillRect(x - 12, y, 24, 41);
    g.lineStyle(3, 0xa47047).strokeRect(x - 12, y, 24, 41);
    for (const row of [5, 17, 28]) {
      for (const [i, color] of [0xb68048, 0x74998a, 0xa96367, 0xa18bbc].entries()) {
        g.fillStyle(color).fillRect(x - 8 + i * 4, y + row, 3, 8);
      }
      g.fillStyle(0xbb8050).fillRect(x - 10, y + row + 8, 20, 2);
    }
  }
  for (const id of ['14,7', '7,2', '9,1', '9,2', '3,11', '5,12']) {
    const { x, y } = project(castleTile(id)!);
    g.fillStyle(0x292330).fillEllipse(x, y + 3, 56, 20);
    g.fillStyle(0x4b2d34).fillRect(x - 21, y - 12, 42, 13);
    g.fillStyle(0x9a6457).fillRect(x - 23, y - 18, 46, 9);
    g.fillStyle(0xe1a775).fillRect(x - 23, y - 18, 46, 2);
    g.fillStyle(0xf2cb8c).fillRect(x - 8, y - 22, 4, 4).fillRect(x + 12, y - 22, 4, 4);
  }
  const desk = project(castleTile(castleStops.transfigurationDesk)!);
  g.fillStyle(0x382932).fillRect(desk.x + 2, desk.y - 21, 39, 19);
  g.fillStyle(0x9e6a4c).fillRect(desk.x, desk.y - 27, 43, 9);
  g.fillStyle(0xe8c28e).fillRect(desk.x + 9, desk.y - 30, 12, 6);
  g.fillStyle(0xc69a54).fillRect(desk.x + 30, desk.y - 38, 5, 13)
    .fillRect(desk.x + 27, desk.y - 35, 4, 6).fillRect(desk.x + 26, desk.y - 26, 12, 2);
  for (const id of ['6,-3', '6,-2', '7,-2']) {
    const { x, y } = project(castleTile(id)!);
    g.fillStyle(0x352931).fillRect(x - 17, y - 10, 34, 14);
    g.fillStyle(0x9a684f).fillRect(x - 20, y - 16, 40, 7);
    g.fillStyle(0xdfbd8e).fillRect(x - 8, y - 18, 11, 4);
  }
  const lectern = project(castleTile(castleStops.charmsLectern)!);
  g.fillStyle(0x513742).fillRect(lectern.x + 12, lectern.y - 23, 18, 20);
  g.fillStyle(0xb38153).fillRect(lectern.x + 8, lectern.y - 28, 26, 7);
  g.fillStyle(0xfdd791, 0.18).fillCircle(lectern.x + 21, lectern.y - 38, 12);
  g.lineStyle(2, 0xf2e3bf).lineBetween(lectern.x + 15, lectern.y - 32, lectern.x + 28, lectern.y - 44);
  g.fillStyle(0xf2e3bf).fillRect(lectern.x + 19, lectern.y - 40, 9, 3);
  const exhibit = project(castleTile(castleStops.defenseDisplay)!);
  g.fillStyle(0x292430).fillRect(exhibit.x + 10, exhibit.y - 17, 37, 16);
  g.fillStyle(0x876454).fillRect(exhibit.x + 7, exhibit.y - 21, 43, 5);
  g.fillStyle(0xae9068).fillRect(exhibit.x + 23, exhibit.y - 40, 3, 19);
  g.fillStyle(0xdeb987).fillPoints([
    { x: exhibit.x + 13, y: exhibit.y - 42 }, { x: exhibit.x + 20, y: exhibit.y - 48 },
    { x: exhibit.x + 34, y: exhibit.y - 47 }, { x: exhibit.x + 47, y: exhibit.y - 37 },
    { x: exhibit.x + 42, y: exhibit.y - 32 }, { x: exhibit.x + 26, y: exhibit.y - 33 },
    { x: exhibit.x + 18, y: exhibit.y - 37 },
  ], true);
  g.fillStyle(0xffd49b).fillRect(exhibit.x + 20, exhibit.y - 48, 3, 5)
    .fillRect(exhibit.x + 28, exhibit.y - 50, 3, 5);
  g.fillStyle(0x4b3940).fillRect(exhibit.x + 33, exhibit.y - 42, 5, 4)
    .fillRect(exhibit.x + 37, exhibit.y - 35, 8, 2);
  for (const id of ['2,0', '3,0', '5,0']) {
    const { x, y } = project(castleTile(id)!);
    g.fillStyle(0x302d3b).fillRect(x - 16, y - 10, 32, 13);
    g.fillStyle(0xe3d7bf).fillRect(x - 14, y - 14, 29, 8);
    g.fillStyle(0xa7b3ad).fillRect(x - 3, y - 12, 18, 6);
    g.fillStyle(0xf6e7c9).fillRect(x - 13, y - 15, 9, 4);
    g.fillStyle(0x9f7956).fillRect(x - 16, y - 17, 2, 19).fillRect(x + 14, y - 12, 2, 14);
  }
  const recovery = project(castleTile(castleStops.hospitalDesk)!);
  g.fillStyle(0x3b343f).fillRect(recovery.x + 8, recovery.y - 21, 27, 20);
  g.fillStyle(0xa77951).fillRect(recovery.x + 6, recovery.y - 24, 31, 6);
  g.fillStyle(0xebd6aa).fillRect(recovery.x + 11, recovery.y - 27, 11, 4);
  g.fillStyle(0xb3d4c3).fillRect(recovery.x + 26, recovery.y - 32, 5, 8);
  const rail = project(castleTile(castleStops.upperStair)!);
  g.lineStyle(3, 0x98816a).lineBetween(rail.x + 2, rail.y - 29, rail.x + 31, rail.y - 14);
  g.lineStyle(2, 0xb29570).lineBetween(rail.x + 2, rail.y - 29, rail.x + 2, rail.y - 17)
    .lineBetween(rail.x + 31, rail.y - 14, rail.x + 31, rail.y - 2);
  for (const id of ['3,2', '4,2']) {
    const { x, y } = project(castleTile(id)!);
    g.fillStyle(0x3e3a4b).fillPoints([
      { x, y: y - halfHeight }, { x: x + halfWidth, y },
      { x: x + halfWidth, y: y - 16 }, { x, y: y - halfHeight - 16 },
    ], true);
    g.lineStyle(2, 0x8a7881).lineBetween(x, y - halfHeight - 16, x + halfWidth, y - 16);
    if (id === castleStops.chamberBasin) {
      g.lineBetween(x - halfWidth, y - 16, x, y - halfHeight - 16);
    }
  }
  const basin = chamberBasinPosition();
  g.fillStyle(0x252836).fillEllipse(basin.x, basin.y + 3, 49, 17);
  g.fillStyle(0x594b64).fillRect(basin.x - 19, basin.y - 17, 38, 18);
  g.fillStyle(0x8c7784).fillEllipse(basin.x, basin.y - 17, 45, 20);
  g.fillStyle(0x343848).fillEllipse(basin.x, basin.y - 17, 32, 13);
  g.fillStyle(0x596d79).fillEllipse(basin.x, basin.y - 16, 24, 7);
  g.fillStyle(0xbb9562).fillRect(basin.x - 2, basin.y - 29, 5, 12).fillRect(basin.x - 5, basin.y - 30, 10, 3);
  g.fillStyle(0x3f3548).fillRect(basin.x + 5, basin.y - 7, 8, 8);
  g.lineStyle(1, 0xe1ab67).strokeRect(basin.x + 5, basin.y - 7, 8, 8);
  const door = requirementDoorPosition();
  const arch = [
    { x: door.x - 19, y: door.y }, { x: door.x - 19, y: door.y - 28 },
    { x: door.x, y: door.y - 46 }, { x: door.x + 19, y: door.y - 28 },
    { x: door.x + 19, y: door.y },
  ];
  g.fillStyle(0x282532).fillPoints(arch, true);
  g.lineStyle(3, 0x8d706b).strokePoints(arch, false);
  g.fillStyle(0x63444a).fillRect(door.x - 12, door.y - 27, 24, 27);
  g.fillStyle(0xe2ad66).fillRect(door.x + 5, door.y - 13, 3, 3);
  const banner = project(castleTile('-5,1')!);
  g.fillStyle(0x723f55).fillRect(banner.x + 15, banner.y - 41, 20, 31);
  g.fillStyle(0xcbb07e).fillRect(banner.x + 12, banner.y - 43, 26, 3)
    .fillRect(banner.x + 23, banner.y - 34, 5, 15);
  const gargoyle = gargoylePosition();
  g.fillStyle(0x342c38).fillRect(gargoyle.x - 15, gargoyle.y - 9, 30, 12);
  g.fillStyle(0xa18a7d).fillRect(gargoyle.x - 16, gargoyle.y - 13, 32, 4);
  g.fillStyle(0x756775).fillPoints([
    { x: gargoyle.x - 15, y: gargoyle.y - 34 }, { x: gargoyle.x - 5, y: gargoyle.y - 27 },
    { x: gargoyle.x, y: gargoyle.y - 36 }, { x: gargoyle.x + 6, y: gargoyle.y - 27 },
    { x: gargoyle.x + 15, y: gargoyle.y - 34 }, { x: gargoyle.x + 11, y: gargoyle.y - 13 },
    { x: gargoyle.x - 11, y: gargoyle.y - 13 },
  ], true);
  g.fillStyle(0xc39c76).fillRect(gargoyle.x - 4, gargoyle.y - 26, 2, 2)
    .fillRect(gargoyle.x + 2, gargoyle.y - 26, 2, 2);
  for (const id of ['-1,-3', '-1,-2', '0,-3', '0,-2', '0,0', '0,-1']) {
    const { x, y } = project(castleTile(id)!);
    g.fillStyle(0x433745).fillPoints([
      { x, y: y + halfHeight }, { x: x + halfWidth, y },
      { x: x + halfWidth, y: y - 10 }, { x, y: y + halfHeight - 10 },
    ], true);
    g.lineStyle(2, 0xa48072).lineBetween(x, y + halfHeight - 10, x + halfWidth, y - 10);
  }
  const portrait = project(castleTile(castleStops.gryffindorPortrait)!);
  g.fillStyle(0x382435).fillRect(portrait.x - 27, portrait.y - 42, 22, 29);
  g.lineStyle(3, 0xb38755).strokeRect(portrait.x - 27, portrait.y - 42, 22, 29);
  g.fillStyle(0xa1586c).fillEllipse(portrait.x - 16, portrait.y - 23, 13, 13);
  g.fillStyle(0xe4ba95).fillCircle(portrait.x - 16, portrait.y - 32, 4);
  const eagle = project(castleTile(castleStops.ravenclawDoor)!);
  g.fillStyle(0x324058).fillRoundedRect(eagle.x + 6, eagle.y - 42, 21, 35, 5);
  g.lineStyle(2, 0x997958).strokeRoundedRect(eagle.x + 6, eagle.y - 42, 21, 35, 5);
  g.fillStyle(0xd0a16b).fillPoints([
    { x: eagle.x + 9, y: eagle.y - 29 }, { x: eagle.x + 16, y: eagle.y - 25 },
    { x: eagle.x + 24, y: eagle.y - 29 }, { x: eagle.x + 21, y: eagle.y - 23 },
    { x: eagle.x + 16, y: eagle.y - 20 }, { x: eagle.x + 12, y: eagle.y - 23 },
  ], true);
  const barrels = project(castleTile(castleStops.hufflepuffBarrels)!);
  for (const [dx, dy] of [[-23, -9], [-12, -6], [-17, -21]]) {
    const x = barrels.x + dx;
    const y = barrels.y + dy;
    g.fillStyle(0x3d2c35).fillRoundedRect(x - 6, y - 7, 13, 15, 3);
    g.fillStyle(0xa5704c).fillEllipse(x, y - 5, 13, 6);
    g.lineStyle(2, 0xc19b68).lineBetween(x - 6, y, x + 6, y).lineBetween(x - 5, y + 5, x + 5, y + 5);
  }
  const potions = project(castleTile(castleStops.potionsBench)!);
  g.fillStyle(0x352932).fillRect(potions.x + 7, potions.y - 17, 29, 18);
  g.fillStyle(0xa87d5a).fillRect(potions.x + 5, potions.y - 21, 33, 6);
  g.fillStyle(0x2c2936).fillEllipse(potions.x + 20, potions.y - 26, 19, 14);
  g.fillStyle(0x8d9f65).fillEllipse(potions.x + 20, potions.y - 30, 13, 5);
  g.fillStyle(0xd0ba84).fillRect(potions.x + 32, potions.y - 27, 4, 6);
  const hiddenDoor = project(castleTile(castleStops.slytherinWall)!);
  const wallX = hiddenDoor.x + 20;
  g.fillStyle(0x303b47).fillRoundedRect(wallX - 15, hiddenDoor.y - 43, 30, 39, 7);
  g.lineStyle(2, 0x697778).strokeRoundedRect(wallX - 15, hiddenDoor.y - 43, 30, 39, 7);
  for (const row of [15, 22, 29, 36]) {
    g.lineStyle(1, 0x566268).lineBetween(wallX - 12, hiddenDoor.y - row, wallX + 12, hiddenDoor.y - row);
  }
  g.fillStyle(0x8aad79, 0.28).fillCircle(wallX + 12, hiddenDoor.y - 34, 11);
  g.fillStyle(0xb3cd8e).fillRect(wallX + 10, hiddenDoor.y - 36, 4, 5);
  const rope = restrictedRopePosition();
  const posts = [
    { x: rope.x - 17, y: rope.y - 9 },
    { x: rope.x + 17, y: rope.y + 8 },
  ];
  for (const post of posts) {
    g.fillStyle(0x2b2230).fillEllipse(post.x, post.y, 12, 5);
    g.fillStyle(0xc79754).fillRect(post.x - 2, post.y - 20, 4, 20);
    g.fillStyle(0xffd994).fillCircle(post.x, post.y - 20, 3);
  }
  g.lineStyle(4, 0x9d4656).strokePoints([
    { x: posts[0].x + 2, y: posts[0].y - 15 },
    { x: rope.x, y: rope.y - 8 },
    { x: posts[1].x - 2, y: posts[1].y - 15 },
  ]);
}

function paintGreatHallFurniture(scene: Phaser.Scene) {
  for (const [index, id] of greatHallHouseTables.entries()) {
    const { x, y } = project(castleTile(id)!);
    const table = scene.add.graphics().setPosition(x, y).setDepth(y + 5);
    for (const offset of [-11, 11]) {
      table.lineStyle(5, 0x36252d).lineBetween(-23 + offset, -10 - offset / 2, 23 + offset, 13 - offset / 2);
      table.lineStyle(2, 0xa67655).lineBetween(-23 + offset, -12 - offset / 2, 23 + offset, 11 - offset / 2);
    }
    const top = [{ x: -26, y: -18 }, { x: -9, y: -27 }, { x: 28, y: -9 }, { x: 11, y: 0 }];
    table.fillStyle(0x422a2e).fillPoints([top[0], top[3], top[2], { x: 28, y: 0 },
      { x: 11, y: 9 }, { x: -26, y: -9 }], true);
    table.fillStyle(0x9e6947).fillPoints(top, true);
    const linens = [0xa94848, 0x456a64, 0x927340, 0x4f6390];
    table.lineStyle(5, linens[index]).lineBetween(-17, -22, 19, -4);
    table.fillStyle(0xd4a167).fillRect(-3, -20, 5, 7);
    table.fillStyle(0xffdf83).fillRect(-2, -24, 3, 5);
  }
  const dais = project(castleTile(greatHallDais)!);
  const platform = scene.add.graphics().setPosition(dais.x, dais.y).setDepth(dais.y + 6);
  platform.fillStyle(0x42323a).fillPoints([{ x: -35, y: -2 }, { x: 0, y: 16 }, { x: 35, y: -2 },
    { x: 35, y: 5 }, { x: 0, y: 23 }, { x: -35, y: 5 }], true);
  platform.fillStyle(0x793a43).fillPoints([{ x: -35, y: -2 }, { x: 0, y: -20 },
    { x: 35, y: -2 }, { x: 0, y: 16 }], true);
  platform.fillStyle(0x54332d).fillRect(-19, -18, 38, 13);
  platform.fillStyle(0xa7724b).fillRect(-21, -23, 42, 6);
  platform.fillStyle(0xf3d398).fillRect(-5, -25, 10, 4);

  const entry = project(castleTile(castleStops.hall)!);
  const threshold = scene.add.graphics().setPosition(entry.x, entry.y).setDepth(entry.y - 1);
  threshold.lineStyle(7, 0x423642).lineBetween(-38, 0, -1, 18);
  threshold.lineStyle(2, 0xc5945d).lineBetween(-38, -3, -1, 15);
  for (const [x, y] of [[-36, 0], [-3, 16]]) {
    threshold.fillStyle(0x75616a).fillRect(x - 3, y - 14, 6, 14);
    threshold.fillStyle(0xc5945d).fillRect(x - 4, y - 15, 8, 3);
  }
}

function wizard(g: Phaser.GameObjects.Graphics, robe: number, trim: number) {
  g.fillStyle(0x171524, 0.72).fillEllipse(0, 0, 29, 10);
  g.fillStyle(0x1f1b2d).fillRect(-8, -36, 16, 35).fillRect(-11, -22, 22, 17);
  g.fillStyle(robe).fillRect(-7, -27, 14, 22).fillRect(-9, -17, 18, 12);
  g.fillStyle(trim).fillRect(-7, -8, 14, 3).fillRect(-1, -26, 3, 16);
  g.fillStyle(0xe4b491).fillRect(-5, -35, 11, 10).fillRect(-11, -16, 4, 5).fillRect(7, -16, 4, 5);
  g.fillStyle(0x34293d).fillRect(2, -32, 2, 2);
  g.fillStyle(robe).fillRect(-10, -37, 20, 4).fillRect(-6, -44, 12, 7).fillRect(-2, -49, 7, 5);
  g.fillStyle(trim).fillRect(-6, -39, 12, 2);
}

function mascot(g: Phaser.GameObjects.Graphics, shape: 'elf' | 'owl' | 'hat', robe: number, trim: number) {
  g.fillStyle(0x171524, 0.72).fillEllipse(0, 0, 27, 9);
  if (shape === 'elf') {
    g.fillStyle(robe).fillRect(-7, -17, 14, 16);
    g.fillStyle(trim).fillRect(-7, -29, 14, 13).fillTriangle(-7, -25, -16, -30, -7, -19)
      .fillTriangle(7, -25, 16, -30, 7, -19);
    g.fillStyle(0x42412c).fillRect(-4, -24, 2, 2).fillRect(2, -24, 2, 2);
  } else if (shape === 'owl') {
    g.fillStyle(robe).fillEllipse(0, -13, 19, 22).fillEllipse(0, -23, 17, 12);
    g.fillStyle(trim).fillRect(-8, -15, 3, 6).fillRect(5, -15, 3, 6);
    g.fillStyle(0x9f7447).fillRect(-5, -25, 3, 3).fillRect(2, -25, 3, 3).fillRect(-1, -21, 2, 3);
  } else {
    g.fillStyle(robe).fillEllipse(0, -3, 26, 8).fillTriangle(-10, -4, 8, -4, -2, -25);
    g.fillStyle(trim).fillRect(-8, -8, 14, 3).fillRect(-3, -13, 7, 2);
  }
}

type SceneProps = {
  tile: string;
  onChoose: (id: string, interactOnArrival?: boolean) => void;
  flight: number | null;
  working: boolean;
  live: boolean;
  motionPaused: boolean;
  onHandoffArrival: (revision: number) => void;
};

export default function CastleWalkScene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  const [failed, setFailed] = useState(false);
  current.current = props;

  useEffect(() => {
    const { flight, onHandoffArrival } = current.current;
    if (failed && flight !== null) onHandoffArrival(flight);
  }, [failed, props.flight]);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    let alive = true;
    let game: Phaser.Game | undefined;
    void import('phaser').then(({ default: P }) => {
      if (!alive) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      class WalkScene extends P.Scene {
        private player?: Phaser.GameObjects.Graphics;
        private lastTile?: string;
        private activeFlight: number | null = null;
        private scroll?: Phaser.GameObjects.Graphics;
        private scrollFlight?: Phaser.Tweens.TweenChain;
        private workingBadge?: Phaser.GameObjects.Text;
        private workingLamp?: Phaser.GameObjects.Graphics;
        private ambientWalks: Phaser.Tweens.TweenChain[] = [];
        private ambientPaused?: boolean;

        create() {
          paintCastle(this.add.graphics());
          paintGreatHallFurniture(this);
          for (const person of castleStationCharacters) {
            const position = project(castleTile(person.tile)!);
            wizard(this.add.graphics().setPosition(position.x + person.offset, position.y).setDepth(position.y), person.robe, person.trim);
          }
          for (const [index, character] of castleAmbientCharacters.entries()) {
            const [start, ...waypoints] = character.route.map(id => project(castleTile(id)!));
            const sprite = this.add.graphics().setPosition(start.x, start.y).setDepth(start.y)
              .setScale(character.scale ?? 1);
            if (character.shape) mascot(sprite, character.shape, character.robe, character.trim);
            else wizard(sprite, character.robe, character.trim);
            if (waypoints.length === 0) continue;
            this.ambientWalks.push(this.tweens.chain({
              targets: sprite,
              paused: true,
              loop: -1,
              loopDelay: 2200 + index * 600,
              tweens: waypoints.map(point => ({
                ...point,
                delay: 450,
                duration: 520,
                onUpdate: () => sprite.setDepth(sprite.y),
              })),
            }));
          }
          const station = project(castleTile(castleHandoffWaypoints[castleHandoffWaypoints.length - 1])!);
          const receivingDesk = this.add.graphics().setPosition(station.x + 27, station.y).setDepth(station.y);
          receivingDesk.fillStyle(0x30232c).fillRect(-14, -12, 28, 13);
          receivingDesk.fillStyle(0x9e6a4c).fillRect(-16, -17, 32, 7);
          receivingDesk.fillStyle(0xb9976d).fillRect(-12, -19, 12, 5);
          receivingDesk.fillStyle(0xa58159).fillRect(6, -15, 7, 2).fillRect(9, -23, 2, 8);
          this.workingLamp = this.add.graphics().setPosition(station.x + 27, station.y)
            .setDepth(station.y + 0.5).setVisible(false);
          this.workingLamp.fillStyle(0xffa254, 0.18).fillCircle(10, -25, 16)
            .fillStyle(0xffcb76, 0.28).fillCircle(10, -25, 9)
            .fillStyle(0xffe09a).fillRect(9, -28, 2, 5)
            .fillStyle(0xe8c28e).fillRect(-11, -20, 11, 5)
            .fillStyle(0x956541).fillRect(-9, -18, 6, 1);
          this.workingBadge = this.add.text(station.x, station.y - 53, current.current.live ? 'WORKING' : 'SAMPLE WORKING', {
            fontFamily: 'monospace', fontSize: '14px', color: '#ffdc99',
            backgroundColor: '#2e252c', padding: { x: 5, y: 3 },
          }).setOrigin(0.5, 1).setDepth(901).setVisible(false);
          this.scroll = this.add.graphics().setDepth(902).setVisible(false);
          this.scroll.fillStyle(0xf6b95d, 0.25).fillCircle(0, 0, 16);
          this.scroll.fillStyle(0x9d6542).fillRect(-11, -6, 22, 13);
          this.scroll.fillStyle(0xffdf9e).fillRect(-9, -5, 18, 10);
          this.scroll.fillStyle(0xa44257).fillRect(-2, -5, 4, 11);
          const labels = [
            { tile: castleStops.hall, caption: 'ENTRANCE', dx: -16, dy: 34 },
            { tile: '-4,4', caption: 'TROPHY ROOM', dx: 12, dy: -91 },
            { tile: '1,3', caption: 'GREAT HALL', dx: -65, dy: -100 },
            { tile: castleStops.landing, caption: 'TEACHING LANDING', dx: -58, dy: -64 },
            { tile: '15,3', caption: 'LIBRARY', dx: -2, dy: -89 },
            { tile: '7,0', caption: 'TRANSFIGURATION', dx: 14, dy: -92 },
            { tile: '7,-4', caption: 'CHARMS', dx: 9, dy: -76 },
            { tile: '10,10', caption: 'DEFENSE AGAINST THE DARK ARTS', dx: 0, dy: 37 },
            { tile: '3,-1', caption: 'HOSPITAL WING', dx: 14, dy: -79 },
            { tile: castleStops.chamberBasin, caption: 'SEALED CHAMBER ENTRANCE', dx: -16, dy: 33 },
            { tile: castleStops.requirementDoor, caption: 'ROOM OF REQUIREMENT', dx: 16, dy: -65 },
            { tile: castleStops.headmasterThreshold, caption: 'HEADMASTER’S OFFICE', dx: 8, dy: -78 },
            { tile: castleStops.gryffindorPortrait, caption: 'GRYFFINDOR', dx: -15, dy: -62 },
            { tile: castleStops.ravenclawDoor, caption: 'RAVENCLAW', dx: 53, dy: -40 },
            { tile: '4,12', caption: 'KITCHENS', dx: 2, dy: 38 },
            { tile: '0,13', caption: 'HUFFLEPUFF', dx: 0, dy: 32 },
            { tile: '3,18', caption: 'POTIONS', dx: 0, dy: 30 },
            { tile: '8,17', caption: 'SLYTHERIN', dx: 0, dy: 34 },
            { tile: castleStops.restrictedThreshold, caption: 'RESTRICTED SECTION', dx: 8, dy: 37 },
          ];
          for (const label of labels) {
            const { x, y } = project(castleTile(label.tile)!);
            this.add.text(x + label.dx, y + label.dy, label.caption, {
              fontFamily: 'monospace', fontSize: '16px', color: '#ffe3ae', backgroundColor: '#201c2c', padding: { x: 9, y: 5 },
            }).setOrigin(0.5).setDepth(900);
          }
          this.player = this.add.graphics();
          this.player.lineStyle(2, 0xf9d49a).strokeEllipse(0, 0, 38, 14);
          wizard(this.player, 0x577db0, 0xffd88b);
          const shelf = project(castleTile(castleStops.shelf)!);
          const trophy = trophyCasePosition();
          const rope = restrictedRopePosition();
          const desk = project(castleTile(castleStops.transfigurationDesk)!);
          const lectern = project(castleTile(castleStops.charmsLectern)!);
          const exhibit = project(castleTile(castleStops.defenseDisplay)!);
          const recovery = project(castleTile(castleStops.hospitalDesk)!);
          const basin = chamberBasinPosition();
          const requirement = requirementDoorPosition();
          const gargoyle = gargoylePosition();
          const portrait = project(castleTile(castleStops.gryffindorPortrait)!);
          const eagle = project(castleTile(castleStops.ravenclawDoor)!);
          const kitchen = project(castleTile(castleStops.kitchenTable)!);
          const barrels = project(castleTile(castleStops.hufflepuffBarrels)!);
          const potions = project(castleTile(castleStops.potionsBench)!);
          const hiddenDoor = project(castleTile(castleStops.slytherinWall)!);
          const landing = project(castleTile(castleStops.landing)!);
          this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            if (pointer.x >= potions.x + 5 && pointer.x <= potions.x + 38 && pointer.y >= potions.y - 35 && pointer.y <= potions.y) {
              current.current.onChoose(castleStops.potionsBench, true);
              return;
            }
            if (pointer.x >= hiddenDoor.x + 5 && pointer.x <= hiddenDoor.x + 35 && pointer.y >= hiddenDoor.y - 43 && pointer.y <= hiddenDoor.y - 3) {
              current.current.onChoose(castleStops.slytherinWall, true);
              return;
            }
            if (Math.abs(pointer.x - kitchen.x) <= 23 && pointer.y >= kitchen.y - 23 && pointer.y <= kitchen.y) {
              current.current.onChoose(castleStops.kitchenTable, true);
              return;
            }
            if (pointer.x >= barrels.x - 30 && pointer.x <= barrels.x - 5 && pointer.y >= barrels.y - 29 && pointer.y <= barrels.y) {
              current.current.onChoose(castleStops.hufflepuffBarrels, true);
              return;
            }
            if (pointer.x >= portrait.x - 29 && pointer.x <= portrait.x - 3 && pointer.y >= portrait.y - 44 && pointer.y <= portrait.y - 11) {
              current.current.onChoose(castleStops.gryffindorPortrait, true);
              return;
            }
            if (pointer.x >= eagle.x + 4 && pointer.x <= eagle.x + 29 && pointer.y >= eagle.y - 44 && pointer.y <= eagle.y - 5) {
              current.current.onChoose(castleStops.ravenclawDoor, true);
              return;
            }
            if (Math.abs(pointer.x - gargoyle.x) <= 16 && pointer.y >= gargoyle.y - 37 && pointer.y <= gargoyle.y + 3) {
              current.current.onChoose(castleStops.headmasterThreshold, true);
              return;
            }
            if (Math.abs(pointer.x - requirement.x) <= 20 && pointer.y >= requirement.y - 47 && pointer.y <= requirement.y) {
              current.current.onChoose(castleStops.requirementDoor, true);
              return;
            }
            if (Math.abs(pointer.x - basin.x) <= 23 && pointer.y >= basin.y - 30 && pointer.y <= basin.y + 7) {
              current.current.onChoose(castleStops.chamberBasin, true);
              return;
            }
            if (pointer.x >= recovery.x + 6 && pointer.x <= recovery.x + 37 && pointer.y >= recovery.y - 32 && pointer.y <= recovery.y) {
              current.current.onChoose(castleStops.hospitalDesk, true);
              return;
            }
            if (pointer.x >= exhibit.x + 7 && pointer.x <= exhibit.x + 50 && pointer.y >= exhibit.y - 50 && pointer.y <= exhibit.y - 1) {
              current.current.onChoose(castleStops.defenseDisplay, true);
              return;
            }
            if (pointer.x >= lectern.x + 8 && pointer.x <= lectern.x + 34 && pointer.y >= lectern.y - 46 && pointer.y <= lectern.y - 3) {
              current.current.onChoose(castleStops.charmsLectern, true);
              return;
            }
            if (pointer.x >= desk.x && pointer.x <= desk.x + 43 && pointer.y >= desk.y - 38 && pointer.y <= desk.y - 2) {
              current.current.onChoose(castleStops.transfigurationDesk, true);
              return;
            }
            if (Math.abs(pointer.x - rope.x) <= 23 && pointer.y >= rope.y - 32 && pointer.y <= rope.y + 10) {
              current.current.onChoose(castleStops.restrictedThreshold, true);
              return;
            }
            if (Math.abs(pointer.x - trophy.x) <= 23 && pointer.y >= trophy.y - 50 && pointer.y <= trophy.y + 2) {
              current.current.onChoose(castleStops.trophyCase, true);
              return;
            }
            if (Math.abs(pointer.x - shelf.x) <= 42 && pointer.y >= shelf.y - 70 && pointer.y <= shelf.y - 14) {
              current.current.onChoose(castleStops.shelf, true);
              return;
            }
            if (Math.abs(pointer.x - (landing.x - 18)) <= 13 && pointer.y >= landing.y - 50 && pointer.y <= landing.y) {
              current.current.onChoose(castleStops.landing, true);
              return;
            }
            const target = [...castleTiles].reverse().find(candidate => {
              const { x, y } = project(candidate);
              return Math.abs(pointer.x - x) / halfWidth + Math.abs(pointer.y - y) / halfHeight <= 1;
            });
            if (target) current.current.onChoose(target.id);
          });
          this.update();
        }

        update() {
          const { tile, flight, working, motionPaused } = current.current;
          const ambientPaused = reduced.matches || motionPaused;
          if (ambientPaused !== this.ambientPaused) {
            for (const walk of this.ambientWalks) {
              if (ambientPaused) walk.pause();
              else walk.resume();
            }
            this.ambientPaused = ambientPaused;
          }
          this.workingBadge?.setVisible(working);
          this.workingLamp?.setVisible(working);
          if (this.scroll && flight !== this.activeFlight) {
            this.activeFlight = flight;
            this.scrollFlight?.stop();
            this.scrollFlight = undefined;
            this.scroll.setVisible(false);
            if (flight !== null && !reduced.matches && !motionPaused) {
              const points = castleHandoffWaypoints.map(id => {
                const position = project(castleTile(id)!);
                return { x: position.x, y: position.y - 37 };
              });
              this.scroll.setPosition(points[0].x, points[0].y).setVisible(true);
              this.scrollFlight = this.tweens.chain({
                targets: this.scroll,
                tweens: points.slice(1).map(point => ({ ...point, duration: castleHandoffStepMs })),
                onComplete: () => current.current.onHandoffArrival(flight),
              });
            }
          }
          if (!this.player || this.lastTile === tile) return;
          const next = castleTile(tile);
          if (!next) return;
          const position = project(next);
          this.tweens.killTweensOf(this.player);
          if (!this.lastTile || reduced.matches || motionPaused || castlePath(this.lastTile, next.id)?.length !== 1) this.player.setPosition(position.x, position.y);
          else this.tweens.add({ targets: this.player, ...position, duration: 105 });
          this.player.setDepth(position.y + 1);
          this.lastTile = next.id;
        }
      }
      game = new P.Game({
        type: P.CANVAS, parent, width, height, pixelArt: true, backgroundColor: '#171421',
        scene: WalkScene, scale: { mode: P.Scale.FIT, autoCenter: P.Scale.CENTER_BOTH },
        fps: { target: 30 }, audio: { noAudio: true }, banner: false,
      });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; game?.destroy(true); };
  }, []);

  return <div className="hw-walk-map">
    <div ref={host} className="hw-walk-canvas" aria-hidden="true" />
    {failed && <p role="status">The illustration could not load. You can still use the navigation controls.</p>}
  </div>;
}
