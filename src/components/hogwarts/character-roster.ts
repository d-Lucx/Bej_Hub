/** Visual character names and color groups from the Gemini office roster. */
export const castlePortraits = [
  { id: 'dumbledore', name: 'Albus Dumbledore', house: 'Staff', officeId: 'albus-dumbledore' },
  { id: 'mcgonagall', name: 'Minerva McGonagall', house: 'Gryffindor', officeId: 'minerva-mcgonagall' },
  { id: 'hermione', name: 'Hermione Granger', house: 'Ravenclaw', officeId: 'hermione-granger' },
  { id: 'harry', name: 'Harry Potter', house: 'Gryffindor', officeId: 'harry-potter' },
  { id: 'cedric', name: 'Cedric Diggory', house: 'Hufflepuff', officeId: 'cedric-diggory' },
  { id: 'snape', name: 'Severus Snape', house: 'Slytherin', officeId: 'severus-snape' },
  { id: 'pomfrey', name: 'Poppy Pomfrey', house: 'Staff', officeId: 'poppy-pomfrey' },
  { id: 'pince', name: 'Irma Pince', house: 'Staff', officeId: 'irma-pince' },
  { id: 'flitwick', name: 'Filius Flitwick', house: 'Ravenclaw', officeId: 'filius-flitwick' },
  { id: 'moody', name: 'Alastor Moody', house: 'Staff', officeId: 'alastor-moody' },
  { id: 'luna', name: 'Luna Lovegood', house: 'Ravenclaw', officeId: 'luna-lovegood' },
  { id: 'dobby', name: 'Dobby', house: 'Hufflepuff', officeId: 'dobby' },
  { id: 'ron', name: 'Ron Weasley', house: 'Gryffindor', officeId: 'ron-weasley' },
  { id: 'neville', name: 'Neville Longbottom', house: 'Hufflepuff', officeId: 'neville-longbottom' },
  { id: 'hagrid', name: 'Rubeus Hagrid', house: 'Staff', officeId: 'rubeus-hagrid' },
  { id: 'ginny', name: 'Ginny Weasley', house: 'Gryffindor', officeId: 'ginny-weasley' },
  { id: 'cho', name: 'Cho Chang', house: 'Ravenclaw', officeId: 'cho-chang' },
  { id: 'sprout', name: 'Pomona Sprout', house: 'Hufflepuff', officeId: 'pomona-sprout' },
  { id: 'lupin', name: 'Remus Lupin', house: 'Gryffindor', officeId: 'remus-lupin' },
  { id: 'arthur', name: 'Arthur Weasley', house: 'Gryffindor', officeId: 'arthur-weasley' },
  { id: 'molly', name: 'Molly Weasley', house: 'Gryffindor', officeId: 'molly-weasley' },
  { id: 'bill', name: 'Bill Weasley', house: 'Gryffindor', officeId: 'bill-weasley' },
  { id: 'charlie', name: 'Charlie Weasley', house: 'Gryffindor', officeId: 'charlie-weasley' },
  { id: 'fred', name: 'Fred Weasley', house: 'Gryffindor', officeId: 'fred-weasley' },
  { id: 'george', name: 'George Weasley', house: 'Gryffindor', officeId: 'george-weasley' },
  { id: 'percy', name: 'Percy Weasley', house: 'Gryffindor', officeId: 'percy-weasley' },
  { id: 'tonks', name: 'Nymphadora Tonks', house: 'Hufflepuff', officeId: 'nymphadora-tonks' },
  { id: 'kreacher', name: 'Kreacher', house: 'Slytherin', officeId: 'kreacher' },
  { id: 'hedwig', name: 'Hedwig', house: 'Staff', officeId: 'hedwig' },
  { id: 'sorting_hat', name: 'Sorting Hat', house: 'Staff', officeId: 'sorting-hat' },
] as const;

export type CastlePortrait = (typeof castlePortraits)[number];
export type CharacterId = CastlePortrait['id'];
export type PortraitHouse = CastlePortrait['house'];

export function findCastlePortrait(id: string): CastlePortrait | undefined {
  return castlePortraits.find(portrait => portrait.id === id || portrait.officeId === id);
}
