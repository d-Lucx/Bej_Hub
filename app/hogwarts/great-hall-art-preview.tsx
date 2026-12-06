'use client';

import { useEffect, useRef, useState } from 'react';
import './great-hall-art-preview.css';

const width = 1536;
const height = 768;
const stops = [
  { label: 'Entrance', x: 768, y: 700 },
  { label: 'Lower aisle', x: 768, y: 592 },
  { label: 'Upper aisle', x: 768, y: 456 },
  { label: 'Staff dais', x: 768, y: 333 },
] as const;

export default function GreatHallArtPreview() {
  const [stop, setStop] = useState(0);
  const [arrived, setArrived] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const current = useRef({ stop, paused });
  current.current = { stop, paused };

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    let alive = true;
    let game: import('phaser').Game | undefined;
    void import('phaser').then(({ default: P }) => {
      if (!alive) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      class GreatHall extends P.Scene {
        private visitor?: Phaser.GameObjects.Sprite;
        private figure?: Phaser.GameObjects.Container;
        private flames: Phaser.GameObjects.Ellipse[] = [];
        private target = 0;
        private movement?: Phaser.Tweens.Tween;

        preload() {
          this.load.once('loaderror', () => { if (alive) setFailed(true); });
          this.load.image('hall-plate', '/hogwarts/art/great-hall-playable-plate-v1.png');
          this.load.image('hall-visitor', '/hogwarts/art/great-hall-visitor-walk-v1.png');
        }

        create() {
          if (!this.textures.exists('hall-plate') || !this.textures.exists('hall-visitor')) return;
          this.add.image(0, 0, 'hall-plate').setOrigin(0).setDisplaySize(width, height);
          for (const [x, y] of [[519, 313], [997, 312], [435, 413], [1080, 414]]) {
            this.flames.push(this.add.ellipse(x, y, 30, 39, 0xffa548, 0.11).setBlendMode(P.BlendModes.ADD));
          }
          const sheet = this.textures.get('hall-visitor');
          const { width: sheetWidth, height: sheetHeight } = sheet.getSourceImage();
          const frameWidth = Math.floor(sheetWidth / 4);
          for (let index = 0; index < 4; index++) {
            sheet.add(index, 0, index * frameWidth, 0, frameWidth, sheetHeight);
          }
          this.anims.create({
            key: 'hall-walk',
            frames: [0, 1, 2, 3].map(frame => ({ key: 'hall-visitor', frame })),
            frameRate: 7,
            repeat: -1,
          });
          this.target = current.current.stop;
          const start = stops[this.target];
          const shadow = this.add.ellipse(0, -1, 50, 12, 0x180f18, 0.46);
          this.visitor = this.add.sprite(0, 0, 'hall-visitor', 0).setOrigin(0.5, 0.94)
            .setScale(122 / sheetHeight);
          this.figure = this.add.container(start.x, start.y, [shadow, this.visitor]);
          const aisle = this.add.zone(768, 530, 140, 424).setInteractive({ useHandCursor: true });
          aisle.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            const nearest = stops.reduce((best, candidate, index) =>
              Math.abs(pointer.y - candidate.y) < Math.abs(pointer.y - stops[best].y) ? index : best, 0);
            setStop(nearest);
          });
        }

        update(time: number) {
          const visitor = this.visitor;
          const figure = this.figure;
          if (!visitor || !figure) return;
          const { stop, paused } = current.current;
          const animate = !paused && !reduced.matches;
          this.flames.forEach((flame, index) => flame.setAlpha(animate ? 0.78 + Math.sin(time / 240 + index) * 0.22 : 0.8));
          if (this.target === stop && (animate || !this.movement)) return;
          this.movement?.stop();
          this.movement = undefined;
          this.target = stop;
          const { x, y } = stops[stop];
          const scale = 0.67 + 0.33 * (y - 333) / (700 - 333);
          if (!animate) {
            visitor.anims.stop();
            visitor.setFrame(0);
            figure.setPosition(x, y).setScale(scale);
            setArrived(stop);
            return;
          }
          visitor.setFlipX(y < figure.y).play('hall-walk', true);
          this.movement = this.tweens.add({
            targets: figure, x, y, scale, duration: Math.abs(y - figure.y) * 5,
            onComplete: () => {
              visitor.anims.stop();
              visitor.setFrame(0);
              this.movement = undefined;
              setArrived(stop);
            },
          });
        }
      }
      game = new P.Game({
        type: P.CANVAS, parent, width, height, scene: GreatHall,
        backgroundColor: '#191923', scale: { mode: P.Scale.FIT, autoCenter: P.Scale.CENTER_BOTH },
        fps: { target: 30 }, audio: { noAudio: true }, banner: false,
      });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; game?.destroy(true); };
  }, []);

  return <main className="hw-hall-art">
    <header>
      <a href="/hogwarts?castle=walk&room=hall">Back to castle map</a>
      <h1>Great Hall</h1>
      <button type="button" aria-pressed={paused} onClick={() => setPaused(value => !value)}>Pause motion</button>
    </header>
    <div className="hw-hall-art-view" role="group" aria-label="Playable Great Hall preview" tabIndex={0}
      aria-describedby="hw-hall-art-help" onKeyDown={event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        setStop(value => Math.max(0, Math.min(stops.length - 1, value + (event.key === 'ArrowUp' ? 1 : -1))));
      }}>
      <div ref={host} aria-hidden="true" className="hw-hall-art-canvas" />
    </div>
    {failed && <p role="alert">The Great Hall artwork could not load.</p>}
    <p id="hw-hall-art-help">Click the red aisle to walk, or focus the scene and use Up and Down.</p>
    <p role="status">{stops[arrived].label}</p>
  </main>;
}
