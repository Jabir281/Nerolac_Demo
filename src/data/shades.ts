import type { Shade } from '../types';

// Official digital swatches; physical paint appearance varies. See document/SHADE_SOURCES.md.
export const shades: Shade[] = [
  {"id":"crisp","name":"Crisp","officialCode":"2660","hex":"#EBE5CF","family":"Neutrals","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/crisp"},
  {"id":"kind-words","name":"Kind Words","officialCode":"4811","hex":"#FAE3E6","family":"Pinks","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/kind-words"},
  {"id":"royalty-blue","name":"Royalty Blue","officialCode":"4249","hex":"#4B6D90","family":"Blues","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/royalty-blue"},
  {"id":"winkle","name":"Winkle","officialCode":"2339","hex":"#C3C9E2","family":"Blues","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/winkle"},
  {"id":"bison-beige","name":"Bison Beige","officialCode":"2894","hex":"#958272","family":"Neutrals","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/bison-beige"},
  {"id":"ashberry","name":"Ashberry","officialCode":"2355","hex":"#7783A2","family":"Blues","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/ashberry"},
  {"id":"haystack","name":"Haystack","officialCode":"2779","hex":"#E6D2C0","family":"Neutrals","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/haystack"},
  {"id":"refreshing-green","name":"Refreshing Green","officialCode":"4388","hex":"#9BD684","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/refreshing-green"},
  {"id":"growing-green","name":"Growing Green","officialCode":"4426","hex":"#DDDA72","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/growing-green"},
  {"id":"burnished-green","name":"Burnished Green","officialCode":"2607","hex":"#8B957B","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/burnished-green"},
  {"id":"orange-grove","name":"Orange Grove","officialCode":"2068","hex":"#FEBA70","family":"Warm","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/orange-grove"},
  {"id":"grape-mist","name":"Grape Mist","officialCode":"2290","hex":"#D8BFDB","family":"Pinks","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/grape-mist"},
  {"id":"limelite","name":"Limelite","officialCode":"4393","hex":"#C7E4B6","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/limelite"},
  {"id":"grape-popsicle","name":"Grape Popsicle","officialCode":"2293","hex":"#9C6EA9","family":"Pinks","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/grape-popsicle"},
  {"id":"red-ranch","name":"Red Ranch","officialCode":"4573","hex":"#BA5749","family":"Warm","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/red-ranch"},
  {"id":"blue-rhythm","name":"Blue Rhythm","officialCode":"4237","hex":"#95ABCE","family":"Blues","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/blue-rhythm"},
  {"id":"rolling-waves","name":"Rolling Waves","officialCode":"4925","hex":"#83A871","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/rolling-waves"},
  {"id":"light-sky","name":"Light Sky","officialCode":"2358","hex":"#E4E8E6","family":"Blues","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/light-sky"},
  {"id":"lyric-blue","name":"Lyric Blue","officialCode":"2456","hex":"#D5E7E4","family":"Blues","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/lyric-blue"},
  {"id":"cotton-rolls","name":"Cotton Rolls","officialCode":"4480","hex":"#E2D2BD","family":"Neutrals","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/cotton-rolls"},
  {"id":"burnt-toast","name":"Burnt Toast","officialCode":"2740","hex":"#AA9170","family":"Warm","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/burnt-toast"},
  {"id":"slight-smile","name":"Slight Smile","officialCode":"4500","hex":"#E6D8D4","family":"Neutrals","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/slight-smile"},
  {"id":"cornerstone","name":"Cornerstone","officialCode":"4471","hex":"#E5DBCD","family":"Neutrals","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/cornerstone"},
  {"id":"green-valley","name":"Green Valley","officialCode":"2637","hex":"#79A536","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/green-valley"},
  {"id":"crisp-green","name":"Crisp Green","officialCode":"4370","hex":"#E0E9D7","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/crisp-green"},
  {"id":"irish-green","name":"Irish Green","officialCode":"2581","hex":"#496340","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/irish-green"},
  {"id":"evo-green","name":"Evo Green","officialCode":"4365","hex":"#A4D1BC","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/evo-green"},
  {"id":"summer-green","name":"Summer Green","officialCode":"2562","hex":"#E1EDD4","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/summer-green"},
  {"id":"radiant-green","name":"Radiant Green","officialCode":"2567","hex":"#339F43","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/radiant-green"},
  {"id":"green-glaze","name":"Green Glaze","officialCode":"4342","hex":"#98D5CD","family":"Greens","verified":true,"sourceUrl":"https://www.nerolac.com/colour-catalogue/green-glaze"},
];

// Illustrative QA fixtures only, not official Nerolac shades.
export const testShades: Shade[] = [
  { id: 'test-red', name: 'Test red', hex: '#F02030', family: 'Test colours', verified: false },
  { id: 'test-blue', name: 'Test blue', hex: '#164BDF', family: 'Test colours', verified: false },
];

// Includes fixtures for explicit QA assignments. Use shades for public catalogues.
export const shadeById: Record<string, Shade> = Object.fromEntries(
  [...shades, ...testShades].map((shade) => [shade.id, shade]),
);

export const quickShades: Shade[] = [
  shadeById['light-sky'],
  shadeById['crisp'],
  shadeById['haystack'],
  shadeById['burnished-green'],
  shadeById['irish-green'],
  shadeById['royalty-blue'],
  shadeById['red-ranch'],
];
