(function (root) {
  const SAMPLE = [
    "Morning light moved across the kitchen table and caught the edge of a glass of water. The room was quiet except for the low hum of the fridge and a radio in the next apartment. A notebook lay open beside a cup of coffee that had already gone cold. Outside, a bus sighed to a stop and a few people stepped off, pulling their coats tighter against the wind. The street was still wet from an early rain, and the shop signs reflected in the puddles like loose pieces of color.",
    "I walked the long way to the park, not because I needed the time, but because the air felt cleaner after the rain. A dog strained at its lead near the gate. Two children counted steps on the path and argued, without heat, about who had reached twenty first. On a bench, a man in a grey coat turned the pages of a newspaper and then folded it neatly, as if the news could be put away until later.",
    "By the pond the water was almost still. A single bird crossed it, leaving a thin trail that closed behind it at once. I sat and watched the surface until my thoughts slowed to match it. There is a kind of attention that does not chase anything. It simply stays, and the world arrives in small, ordinary pieces: a leaf, a voice, the shift of cloud over the roofs.",
    "When I stood to leave, the coffee shop on the corner had opened its door, and the smell of bread reached the pavement. I bought a loaf, warm in its paper, and carried it home. The day had not asked much of me, and I had not asked much of it. That seemed, for once, like a fair exchange.",
  ].join("\n\n");

  const api = { SAMPLE: SAMPLE };
  root.OWR = Object.assign(root.OWR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
