[out:json][timeout:60][bbox:49.238,-123.275,49.281,-123.215];
(nwr["highway"~"^(steps|crossing|street_lamp|bus_stop|footway|cycleway|pedestrian|service|residential|tertiary|secondary|primary|unclassified)$"];
nwr["amenity"~"^(bench|bicycle_parking|waste_basket|fountain|clock|shelter)$"];
nwr["barrier"];nwr["natural"~"^(tree_row|shrubbery|shrub)$"];nwr["man_made"];nwr["leisure"~"^(pitch|track|garden)$"];nwr["tourism"="artwork"];nwr["historic"];
way["building"];relation["building"];way["building:part"];);
out body geom;
