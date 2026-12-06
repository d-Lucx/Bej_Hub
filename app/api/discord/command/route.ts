import { createDiscordCommandHandlers } from '../../../../src/hogwarts/discord-command-handler.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const {GET,POST}=createDiscordCommandHandlers();
