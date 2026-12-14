import { SPRITE_STATES, type SpriteState } from '../../src/hogwarts/asset-catalog.ts';

export type HallCharacterPose = SpriteState | 'auto';

export default function HallCharacterPoseControl({ value, onChange }: {
  value: HallCharacterPose;
  onChange: (value: HallCharacterPose) => void;
}) {
  return <label>Character pose <select value={value} onChange={event => {
    const selected = event.currentTarget.value;
    onChange(SPRITE_STATES.find(state => state === selected) ?? 'auto');
  }}>
    <option value="auto">Automatic</option>
    {SPRITE_STATES.map(state => <option key={state} value={state}>{state}</option>)}
  </select></label>;
}
