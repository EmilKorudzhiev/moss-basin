"use strict";
const assert = require("node:assert/strict");
const {Eco} = require("./sim.js");
const {World, W, H, TYPES, DAY, SEASONS, makeMap} = Eco;
const scenarios = [
    {populationSeed: 43597, mapSeed: 19584}, {populationSeed: 412, mapSeed: 16261},
    {populationSeed: 71, mapSeed: 2609151}, {populationSeed: 13, mapSeed: 13},
    {populationSeed: 553, mapSeed: 7}, {populationSeed: 99, mapSeed: 902177},
    {populationSeed: 1106, mapSeed: 331000205},
];
const days = 64;

function run(seeds, duration, {migration = true, learning = true} = {}) {
    const world = new World(seeds);
    world.setLearning(learning);
    world.migration = migration;
    const daily = [world.counts], periods = new Set(), seasons = new Set(), weather = new Set();
    for (let i = 1; i <= duration; i++) {
        world.advance();
        periods.add(world.period);
        seasons.add(world.season.name);
        weather.add(world.weather);
        assert.ok(world.counts.every((count, k) => count >= 0 && count <= TYPES[k].cap));
        if (i % DAY !== 0) continue;
        daily.push(world.counts);
        assert.ok(world.life.every(a => world.tile(a.x, a.y) && a.energy > 0));
        for (const [kind, groups] of world.generations.entries()) {
            assert.equal([...groups.values()].reduce((sum, c) => sum + c.alive, 0), world.counts[kind]);
            assert.equal(world.life.filter(a => a.kind === kind).length, world.counts[kind]);
        }
    }
    return {world, daily, periods, seasons, weather};
}

assert.equal(TYPES.length, 6);
assert.ok(W * H >= 3 * 64 * 36);
const worldA = new World(scenarios[0]);
const newPopulation = new World({...scenarios[0], populationSeed: 99});
const newMap = new World({...scenarios[0], mapSeed: 902177});
const positions = world => world.life.map(({x, y}) => [x, y]);
const traits = world => world.life.map(({kind, age, lifespan, energy, dir}) => [kind, age, lifespan, energy, dir]);
assert.deepEqual(worldA.tiles, newPopulation.tiles);
assert.notDeepEqual(positions(worldA), positions(newPopulation));
assert.deepEqual(traits(worldA), traits(newMap));
assert.notDeepEqual(positions(worldA), positions(newMap));
assert.notDeepEqual(worldA.random(), newPopulation.random());
const differentCells = worldA.tiles.filter((tile, i) => tile.kind !== newMap.tiles[i].kind).length;
assert.ok(differentCells > W * H * .20, "Changing only the map seed generates different geography");
for (let i = 0; i < 600; i++) {
    worldA.advance();
    newPopulation.advance();
    assert.equal(worldA.weather, newPopulation.weather);
}
assert.deepEqual(makeMap(0), makeMap(0));
assert.deepEqual(makeMap(4294967295), makeMap(4294967295));

for (const mapSeed of [0, 1, 4294967295, ...scenarios.map(t => t.mapSeed)]) {
    const terrain = makeMap(mapSeed);
    const isLand = t => t && t.kind !== "water" && t.kind !== "rock";
    const walkable = terrain.filter(isLand);
    const reached = new Set([walkable[0]]);
    const frontier = [walkable[0]];
    for (let i = 0; i < frontier.length; i++) {
        const {x, y} = frontier[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const tile = terrain[ny * W + nx];
            if (!isLand(tile) || reached.has(tile)) continue;
            reached.add(tile);
            frontier.push(tile);
        }
    }
    assert.equal(frontier.length, walkable.length, "Ground habitats have walkable connections");
    assert.ok(terrain.some(t => t.ford));
    assert.ok(terrain.filter(t => t.kind === "water").length > 550);
    assert.ok(terrain.filter(t => t.kind === "shelter").length > 90);
}

for (const scenario of scenarios) {
    const {world, daily, periods, seasons, weather} = run(scenario, DAY * days);
    assert.equal(periods.size, 4);
    assert.equal(seasons.size, 4);
    assert.equal(weather.size, 4);
    assert.equal(world.year, 5);
    assert.ok(world.counts.every(Boolean), "All six species present after four annual cycles");
    assert.ok(world.stats.decay > 0 && world.stats.transportedSpores > 0 && world.stats.naturalSpores > 0);
    assert.ok(world.stats.eaten > 0 && world.stats.predation > 0 && world.births > 0 && world.losses > 0);
    assert.ok(world.generations.slice(1).every(groups => [...groups.values()].some(cohort => cohort.episodes > 0)));
    const spans = TYPES.map((_, k) => {
        const values = daily.map(sample => sample[k]);
        assert.ok(values.some((v, i) => i > 0 && v < values[i - 1]));
        assert.ok(values.some((v, i) => i > 0 && v > values[i - 1]));
        return [Math.min(...values), Math.max(...values)];
    });
    assert.ok(spans[3][0] > 0 && spans[4][0] > 0, "Both predator populations stay present at every daily census");
    assert.ok(spans[3][1] - spans[3][0] >= 8 && spans[4][1] - spans[4][0] >= 4);
    console.log("Seeds", scenario.populationSeed + "/" + scenario.mapSeed, "– 64-day ranges", spans.map(s => s.join("–")).join("/"),
        "| carrier colonies", world.stats.transportedSpores, "| predator arrivals", world.stats.immigrants.slice(3, 5).join("/"));
}
const closedScenarios = [scenarios[0], {populationSeed: 59001, mapSeed: 0}, {
    populationSeed: 227314,
    mapSeed: 4294967295
}];
for (const scenario of closedScenarios) {
    const closed = run(scenario, DAY * 64, {migration: false});
    assert.ok(closed.daily.every(counts => counts[3] > 0), "Stalkers persist in the closed-basin checks");
    assert.notDeepEqual(closed.daily[1], closed.daily.at(-1));
}
const initial = run(scenarios[0], DAY * 4).world;
const repeat = run(scenarios[0], DAY * 4).world;
const rules = run(scenarios[0], DAY * 4, {learning: false}).world;
assert.deepEqual(initial.history, repeat.history);
assert.equal(rules.episodes, 0);
assert.notDeepEqual(initial.history, rules.history);

const world = new World(scenarios[0]);
world.reset({...scenarios[0], populate: false});
assert.equal(world.migration, false);
const wet = world.land.filter(t => t.kind !== "shelter" && t.wet > .4).slice(0, 16);
wet.forEach(t => world.spawn(0, t.x, t.y));
world.setWeather("clear");
const migrationCheck = world.counts;
world.migrate();
assert.deepEqual(world.counts, migrationCheck);
world.setMigration(true);
world.migrate();
assert.ok(world.counts[3] > 0 && world.counts[4] > 0);
const reopened = world.counts;
world.setMigration(false);
world.migrate();
assert.deepEqual(world.counts, reopened);
assert.equal(world.tick, 0);
world.reset({...scenarios[0], populate: false});
const target = world.tiles.find(t => t.kind === "ground");
const water = world.tiles.find(t => t.kind === "water");
const glider = world.spawn(4, target.x, target.y);
world.setWeather("storm");
assert.equal(world.grounded(glider), true);
assert.equal(world.spawn(1, water.x, water.y), null);
assert.equal(world.shelter(water.x, water.y), false);
assert.ok(world.shelter(target.x, target.y));
assert.ok(world.denMap[world.key(target.x, target.y)]);
assert.ok(world.tiles.some(t => t.kind === "mud" && t.ford));
for (const [k, spec] of TYPES.entries()) {
    world.reset({...scenarios[0], populate: false});
    const tiles = world.tiles.filter(t => world.canPlace(k, t.x, t.y)).slice(0, spec.cap + 1);
    for (const t of tiles) world.spawn(k, t.x, t.y);
    assert.equal(world.counts[k], spec.cap);
}

const field = new World(scenarios[0]);
field.reset({...scenarios[0], populate: false});
const dry = field.land.find(t => t.kind === "ground" && t.wet < .08);
const dying = field.spawn(0, dry.x, dry.y);
dying.energy = 5.01;
field.setWeather("clear");
field.tick = DAY * 4 - 70;
field.advance();
assert.equal(field.season, SEASONS[1]);
assert.equal(dying.alive, false, "Lichens die when the substrate dries");
assert.equal(field.stats.decay, 1);
const patch = field.land.find(t => t.kind !== "shelter" && t.wet > .5);
const donor = field.spawn(0, patch.x, patch.y);
const carrier = field.spawn(5, patch.x, patch.y);
carrier.goal = donor;
field.eat(carrier);
assert.equal(carrier.spores.parent, donor);
const distant = field.land.find(t => t.kind !== "shelter" && t.wet > .55 && Eco.distance(patch, t) > 6);
carrier.x = distant.x;
carrier.y = distant.y;
field.tick += ((carrier.id - field.tick) % 6 + 6) % 6;
const random = field.random;
field.random = () => .46;
field.deliverSpores(carrier);
assert.equal(field.stats.transportedSpores, 1);
const newLichen = field.lichenTiles.get(field.key(distant.x, distant.y));
assert.equal(newLichen.parentId, donor.id);
assert.equal(newLichen.generation, donor.generation + 1);
assert.equal(carrier.spores, null);
field.random = () => .1;
field.kill(donor, "изсъхна", false);
field.tick = 1;
field.setWeather("rain");
field.germinate();
assert.equal(field.stats.dormantSpores, 1);
assert.ok(field.lichenTiles.has(field.key(patch.x, patch.y)));
field.random = random;
const stalker = field.spawn(3, patch.x, patch.y);
const hopper = field.spawn(1, patch.x, patch.y);
assert.ok(field.prey(stalker, hopper));
field.setWeather("storm");
assert.ok(field.prey(stalker, carrier));
field.setWeather("clear");
field.tick = 150;
const gliding = field.spawn(4, patch.x, patch.y);
assert.ok(field.prey(gliding, carrier));
stalker.goal = {x: stalker.x, y: stalker.y, food: 19};
const stock = stalker.energy = 50;
field.eat(stalker);
assert.ok(stalker.energy > stock);
assert.equal(field.breedingDietMet(stalker), false, "Scavenging sustains the predator without satisfying its breeding diet");

const breeding = new World({...scenarios[0], populate: false});
breeding.setWeather("clear");
const site = breeding.land.find(t => t.kind === "shelter" && breeding.canPlace(3, t.x + 1, t.y));
const parent = breeding.spawn(3, site.x, site.y);
parent.age = 150;
parent.cooldown = 0;
parent.energy = 82;
parent.lastMainMeal = breeding.tick;
breeding.random = () => 0;
breeding.advance();
assert.equal(parent.offspring, 1, "A fed adult stalker can breed below the former energy threshold of 84");

const sheltered = field.spawn(2, patch.x, patch.y);
sheltered.goal = {x: patch.x, y: patch.y, food: 30};
field.eat(sheltered);
assert.equal(field.stats.recycled, 1);
assert.ok(field.enriched(field.tile(patch.x, patch.y)));
const edge = field.land.find(t => t.wet >= .26 && t.wet < .34 && t.kind !== "shelter" && field.canPlace(0, t.x, t.y));
assert.ok(edge);
assert.equal(field.seedLichen(donor, edge, false), false);
edge.fertileUntil = field.tick + DAY;
assert.ok(field.seedLichen(donor, edge, false));
assert.equal(field.stats.enrichedColonies, 1);
field.random = () => 0;
stalker.goal = hopper;
field.eat(stalker);
assert.equal(hopper.alive, false);
assert.ok(field.breedingDietMet(stalker));
field.tick += DAY * 2;
assert.equal(field.breedingDietMet(stalker), false);

function without(kind) {
    const world = new World({...scenarios[0], migration: false});
    for (const a of world.life) if (a.kind === kind) world.kill(a, "изваден от опита", false);
    const daily = [];
    for (let i = 1; i <= DAY * 12; i++) {
        world.advance();
        if (i >= DAY * 4 && i % DAY === 0) daily.push(world.counts);
    }
    return {world, mean: k => daily.reduce((total, row) => total + row[k], 0) / daily.length};
}

const complete = without(null);
const withoutHoppers = without(1);
const withoutShells = without(2);
const withoutStalkers = without(3);
const withoutGliders = without(4);
const withoutCarriers = without(5);
assert.ok(withoutHoppers.mean(3) < complete.mean(3) * .35);
assert.ok(withoutStalkers.mean(1) > complete.mean(1) * 1.25);
assert.equal(withoutShells.world.stats.enrichedColonies, 0);
assert.ok(complete.world.stats.enrichedColonies > 0);
assert.ok(withoutGliders.mean(5) > complete.mean(5));
assert.ok(withoutCarriers.mean(4) < complete.mean(4) * .35);
assert.ok(withoutCarriers.mean(0) < complete.mean(0) * .55);
console.log("Closed-basin comparison – stalkers", Math.round(complete.mean(3)), "→", Math.round(withoutHoppers.mean(3)),
    "without hoppers; gliders", Math.round(complete.mean(4)), "→", Math.round(withoutCarriers.mean(4)),
    "and lichens", Math.round(complete.mean(0)), "→", Math.round(withoutCarriers.mean(0)), "without carriers.");

const training = new World(scenarios[0]);
training.reset({...scenarios[0], populate: false});
const spot = training.land.find(tile => tile.kind === "ground" && training.tile(tile.x + 1, tile.y).kind === "ground");
const founder = training.spawn(1, spot.x, spot.y);
const key = "0/1/1/0/0/0";
assert.equal(founder.memory.size, 0);
founder.action = 0;
founder.decision = key;
training.mistake(founder, "Уловен от хищник", 6);
training.flush(founder);
assert.equal(founder.memory.get(key).q, -6);
training.birth(founder, TYPES[1]);
const child = training.life.find(a => a.parentId === founder.id);
assert.equal(child.generation, 2);
assert.equal(child.ancestry.get(key), -6);
assert.equal(child.memory.size, 0, "Every descendant starts with an empty personal model");
assert.equal(child.decisions, 0);
training.random = () => 0;
training.decide(child, {food: founder, danger: null, den: null, safe: false, badWeather: false, ground: false});
assert.equal(child.action, 2, "First decisions use exploration");
child.action = 0;
child.decision = key;
training.mistake(child, "На открито при порой", 12);
training.flush(child);
assert.equal(founder.memory.get(key).q, -6);
assert.equal(child.memory.get(key).q, -12);
assert.equal(child.episodes, 1);
assert.equal(child.lastMistake.before, 0);
const cohort = training.generations[1].get(2);
assert.equal(cohort.episodes, 1);
assert.equal(cohort.mistakes, 1);
training.kill(child, "изчерпана енергия");
assert.equal(cohort.alive, 0);
assert.equal(cohort.lastMistake.id, child.id);
console.log("Passed: independent and repeatable seeds, connected maps, live migration, seasons, spores and generational learning.");
