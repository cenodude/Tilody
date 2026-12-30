// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Handpicked nature photos (Unsplash licence), loaded through Lorem Picsum only when this source is chosen.
export const PHOTOS = [
  ['1015', 'Alexey Topolyanskiy', '-oWyJoSqBRM'], ['1039', 'Andrew Coelho', 'VB-w_3dnyvI'], ['1016', 'Philippe Wuyts', '_h7aBovKia4'], ['1043', 'Christian Joudrey', 'mWRR1xj95hg'], ['1019', 'Patrick Fore', 'V6s1cmE39XM'],
  ['1018', 'Andrew Ridley', 'Kt5hRENuotI'], ['1022', 'Vashishtha Jogi', 'bClr95glx6k'], ['1050', 'Joseph Barrientos', 'xcC5ozHk_N8'], ['1036', 'Wolfgang Lutz', 'yOujaSETXlo'], ['1021', 'Frances Gunn', '8BmNurlVR6M'],
  ['1041', 'Tim Marshall', 'yEOCA6oiVqg'], ['1044', 'Steve Carter', 'Ixp4YhCKZkI'], ['10', 'Paul Jarvis', '6J--NXulQCs'], ['29', 'Go Wild', 'V0yAek6BgGk'], ['28', 'Jerry Adney', '_WiFMBRT7Aw'],
  ['11', 'Paul Jarvis', 'Cm7oKel-X2Q'], ['15', 'Paul Jarvis', 'NYDo21ssGao'], ['16', 'Paul Jarvis', 'gkT4FfgHO5o'], ['13', 'Paul Jarvis', '3MtiSMdnoCo'], ['1053', 'Anna Popović', 'x7HJdJZqplo'],
].map(([id, by, page]) => ({ id, by, page: 'https://unsplash.com/photos/' + page }));
export const PHOTO_IDS = PHOTOS.map(p => p.id);
export const photoUrl = (id, w, h) => `https://picsum.photos/id/${id}/${w}/${h}.webp`;
