// Trails, roads, crossings, stop signs, car parks and toilets on and around campus, for build-beach.mjs and build-cars.mjs.
// Run it at https://overpass-turbo.eu or https://overpass-api.de/api/interpreter
[out:json][timeout:120][bbox:49.238,-123.275,49.281,-123.215];
(way["highway"];node["highway"];way["natural"];relation["natural"];node["natural"~"^(rock|stone|cliff|beach|peak)$"];
nwr["historic"];nwr["military"];nwr["man_made"];nwr["leisure"];nwr["tourism"];nwr["amenity"~"^(parking|parking_space|toilets|drinking_water|shelter)$"];
way["landuse"];relation["landuse"];node["barrier"];way["barrier"];nwr["building"~"bunker|tower|ruins"];nwr["name"~"Trail|Wreck|Tower|Searchlight|Acadia|Oasis",i];relation["type"="restriction"];);
out body geom;
