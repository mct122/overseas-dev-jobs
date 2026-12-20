[out:json][timeout:180][bbox:49.00,-123.30,49.40,-122.65];
(
  way["natural"="coastline"];
  way["natural"="water"];
  relation["natural"="water"];
  way["waterway"="riverbank"];
  way["leisure"~"^(park|nature_reserve)$"];
  relation["leisure"~"^(park|nature_reserve)$"];
  way["highway"~"^(motorway|trunk|primary)$"];
);
out geom;
