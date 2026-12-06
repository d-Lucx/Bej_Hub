import { SlashCommandBuilder } from 'discord.js';
import { hogwartsExtendedCommands, hogwartsReadViews } from './discord-office.ts';

export function createHogwartsCommand() {
  return new SlashCommandBuilder().setName('hogwarts')
    .setDescription('Read your saved Hogwarts planning office; owner only.')
    .addStringOption(option => option.setName('view')
      .setDescription('Read status, saved plan, attention counts or native review instructions.')
      .addChoices(...hogwartsReadViews.map(value => ({ name: value, value }))));
}

/** Extended opt-in command schema preserving owner/preview-first semantics; requires separate live registration. */
export function createHogwartsExtendedCommand() {
  return new SlashCommandBuilder().setName('hogwarts')
    .setDescription('Interact with your saved Hogwarts planning office; owner only and preview-first.')
    .addStringOption(option => option.setName('view')
      .setDescription('Choose status, today, attention, review, inbox, ask, assign, or pause.')
      .addChoices(...hogwartsExtendedCommands.map(value => ({ name: value, value }))))
    .addStringOption(option => option.setName('query').setDescription('Saved-state question or task filter for ask.').setMaxLength(200))
    .addStringOption(option => option.setName('task_id').setDescription('Target task ID for previewed assignment.').setMaxLength(64))
    .addStringOption(option => option.setName('assignee').setDescription('Assignee name or agent ID for previewed assignment.').setMaxLength(64))
    .addStringOption(option => option.setName('target_state').setDescription('Target worker admission state (pause or resume) for pause command.').addChoices({ name: 'pause', value: 'pause' }, { name: 'resume', value: 'resume' }))
    .addStringOption(option => option.setName('confirm_digest').setDescription('Exact SHA-256 preview digest confirming assign or pause.').setMaxLength(64));
}
