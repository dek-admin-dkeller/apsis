# How the spatial hash works

Apsis screens about 19,500 objects in Earth orbit for close approaches roughly once a second.
Comparing every pair would take n(n−1)/2 ≈ **191 million** distance checks per tick. A **3D
spatial hash grid** finds exactly the same pairs with a few hundred checks. This page explains
the method, what it costs, how it was measured, and how the same idea predicts close
approaches hours ahead.

The reference implementation is [`src/hashing/SpatialHash.ts`](../src/hashing/SpatialHash.ts).
It stands alone and is commented to be read as an explanation of the method.
[`src/hashing/conjunction.ts`](../src/hashing/conjunction.ts) holds the brute-force and hashed
screens side by side, and `npm run bench` checks on every run that they return identical results.

You can also see it in the app. The home page's **How it works** goes through the method in
eight scenes, with the real code on screen and a live demo. The tracker's **Screening cells**
layer (`G`) draws the grid around a real close approach.

## The method

**Idea.** Two objects on opposite sides of the planet cannot be 10 km apart, so comparing
them is wasted work. Cut space into cubes exactly `d` wide. If two objects are closer than
`d`, their coordinates differ by less than `d` on every axis, so their integer cell
coordinates `floor(x / d)` differ by at most 1. A close pair is therefore always in the
same cube or in two touching cubes — and around any cube there are only 3 × 3 × 3 = 27.

```
 2D picture (the real grid is 3D: 27 cubes instead of 9 squares)

 +-----+-----+-----+-----+-----+
 |  .  |     |     |  .  |     |      .  object, never compared with A
 +-----+-----+-----+-----+-----+
 |     | : : | : o | : : |     |      A  the object being checked
 +-----+-----+-----+-----+-----+      o  a candidate: its distance to A is measured
 |  .  | : : | :A: | : : |  .  |
 +-----+-----+-----+-----+-----+      : : the 9 (in 3D: 27) cells looked up for A
 |     | : o | : : | : : |     |
 +-----+-----+-----+-----+-----+      each cell is d wide, so anything closer than d
 |     |     |  .  |     |  .  |      to A MUST be inside the dotted block
 +-----+-----+-----+-----+-----+
```

**The hash table.** `Map<number, number[]>` — key = the cell, value = the bucket of object
ids inside it.

**The hash function** (`SpatialHash.ts`):

1. `ix = floor(x / d)`, likewise `iy`, `iz` — which cube the point is in.
2. Shift each by 65,536 so it is non-negative, then pack the three numbers into one:
   `key = (ix · R + iy) · R + iz` with `R = 2^17`. That is a 3-digit number in base `R`, so
   different cubes always get different keys, and it stays below 2^53, so it is an exact
   integer in JavaScript.

A numeric key instead of a string like `"3,-2,7"` avoids building and hashing a string for
every one of the ~28 lookups per object; `npm run bench` measures it at about 4–5× faster.

**Screening** (`conjunction.ts`): insert all n objects (build), then for each object
collect the ids in its 27 surrounding buckets and measure the true distance only to those,
keeping pairs with `i < j` so each pair is reported once.

## Complexity

| | Brute force | Spatial hash |
| --- | --- | --- |
| Build | – | n inserts, O(1) expected each → **O(n)** |
| Query | n(n−1)/2 distance checks → **O(n²)** | 27 lookups per object + one check per candidate → **O(n + k)** expected, k = pairs found |
| Worst case | O(n²) | **O(n²)** — if everything lands in one cell (huge `d`, or all objects clustered), that one bucket holds all n objects, exactly like a hash table whose keys all collide |
| Space | O(1) extra | O(n) |

Measured on the development laptop with the bundled snapshot, `d` = 10 km (`npm run bench`):

| Objects | Brute force | Spatial hash | Speedup | Distance checks (brute → hash) |
| ---: | ---: | ---: | ---: | --- |
| 1,000 | 0.9 ms | 0.95 ms | 0.9× | 499,500 → 0 |
| 5,000 | 22 ms | 4.2 ms | 5× | 12.5 M → 6 |
| 10,000 | 87 ms | 9.0 ms | 10× | 50 M → 30 |
| 19,572 | 335 ms | 18 ms | 18.5× | 191.5 M → 154 |

Both methods return identical pair lists at every size (also checked on a dense random
cloud with 1,131 pairs). Below about 1,000 objects brute force is just as fast — the hash
only pays off once n² is large. Orbits are so sparse at 10 km that the fullest bucket is
the space station with its docked modules; nearly every other bucket holds one object.

## Looking ahead

The live monitor asks "who is close right now". The **Coming hours** scan asks "who *will*
be close", which needs the same question at many future instants. Sampling once a minute
and looking for pairs inside 1 km would miss almost everything, because two objects closing
at 15 km/s are that close for a fraction of a second. So `hashing/lookahead.ts` widens the
net and reasons about motion:

1. Every 60 simulated seconds, propagate everything and hash it into cells of size
   `alert distance + fastest closing speed × 30 s` (about 490 km). Any pair that passes
   close during that minute is no further apart than this at the sample, so the 27-cell
   query is guaranteed to return it.
2. For each candidate pair, treat the relative motion as a straight line for that minute
   and solve for the moment of closest approach, `t* = −(r · v) / |v|²`. Keep the pair only
   if `t*` falls inside this minute and the straight-line miss is small.
3. Refine the survivors with exact SGP4 and a golden-section search.

One hour for all 19,572 objects takes about 3.5 s: 41 million candidate pairs instead of
11 billion pair-checks. `npm run bench` also checks completeness: against brute-force
sampling every 0.2 s on a 4,000-object subset, the scan reported every crossing pair.

## Hashing elsewhere in the app

Every catalogue lookup is a built-in `Map` or `Set` —
`Map<noradId, Satellite>` for search, a prefix index `Map<prefix, ids[]>` for
autocomplete, `Map<category, Set<id>>` for the filter toggles, `Map<noradId, facts>` for
the inspector, a `Map<title, summary>` cache for Wikipedia lookups, a `Set` of starred
NORAD numbers for the watchlist, a `Map<pair, time>` that stops the look-ahead scan
reporting the same pass twice, a `Map<typed name, catalogue name>` so that "hubble" finds
the object filed as HST, a `Map<noradId, radio record>` for the radio details, the
two `Map<noradId, record>` tables that the orbit-change comparison joins, and the
`Map<object, parent>` behind the union–find that groups a station's parts (`groups.ts`).
The search field adds an inverted index (`src/ui/searchIndex.ts`): a `Map<description, topic>`
files every object under what it is (kind, purpose, operator, owner, orbit) in one pass, and a
`Map<keyword, object indices>` built from it answers "telescope" with one lookup and
"chinese weather" by intersecting two sorted lists; `searchObjects.ts` keeps a
`Map<word, objects>` of every word in the names for finding misspellings, and `data/names.ts`
a `Map<catalogue name, full name>` for "Hubble Space Telescope (HST)".

## Further reading

- [Architecture](ARCHITECTURE.md): where the screening runs (a Web Worker) and how its
  results reach the screen
- [Data sources, accuracy and limits](DATA.md): why a predicted "2 km approach" is an estimate,
  and what real conjunction analysis adds
- Christer Ericson, *Real-Time Collision Detection* (2005), chapter 7, on uniform grids and
  spatial hashing
