(function (root) {
    "use strict";
    const W = 112, H = 63, DAY = 240, SEASON_DAYS = 4;
    const DEFAULT_POPULATION_SEED = 43597, DEFAULT_MAP_SEED = 19584;
    const LICHEN = 0, HOPPER = 1, SHELL = 2, STALKER = 3, GLIDER = 4, CARRIER = 5;
    const TYPES = [
        {
            name: "Светлолишей",
            short: "Лишеи",
            color: "#6ce4b5",
            role: "Производител",
            cap: 236,
            initial: 142,
            detail: "Расте на влажна суша. Образува спори, губи биомаса от паша и може да изсъхне или да загине от старост."
        },
        {
            name: "Янтарен скакалец",
            short: "Скакалци",
            color: "#f2a953",
            role: "Тревопасно",
            cap: 102,
            initial: 49,
            cost: .32,
            pace: 1,
            breed: 85,
            life: 1140,
            detail: "Храни се с лишеи. Местата с укрития са по-безопасни за паша."
        },
        {
            name: "Виолетова черупка",
            short: "Черупки",
            color: "#c199e9",
            role: "Пасищен детритояд",
            cap: 73,
            initial: 36,
            cost: .27,
            pace: 2,
            breed: 91,
            life: 1400,
            detail: "Пасе лишеи и разгражда остатъци. При разграждане обогатява почвата наоколо и така подпомага новите колонии."
        },
        {
            name: "Тръстиков дебнач",
            short: "Дебначи",
            color: "#69bfeb",
            role: "Наземен хищник",
            cap: 33,
            initial: 17,
            cost: .21,
            pace: 1,
            breed: 81,
            life: 1390,
            detail: "Скакалците са основната му плячка. Другата храна го поддържа, а размножаването зависи от скорошен успешен лов на скакалец."
        },
        {
            name: "Блед нощник",
            short: "Нощници",
            color: "#f4e3a8",
            role: "Нощен хищник",
            cap: 29,
            initial: 15,
            cost: .23,
            pace: 1,
            breed: 88,
            life: 1320,
            detail: "Ловува по здрач и нощем. Спорокрилките са основната му плячка за размножаване. При порой се приземява."
        },
        {
            name: "Коралова спорокрилка",
            short: "Спорокрилки",
            color: "#ff91ad",
            role: "Разносвач на спори",
            cap: 61,
            initial: 33,
            cost: .26,
            pace: 1,
            breed: 85,
            life: 1060,
            detail: "Храни се по повърхността на лишеи и пренася спорите им до празни влажни участъци."
        },
    ];
    const MAIN_PREY = {[STALKER]: HOPPER, [GLIDER]: CARRIER};
    const BREEDING_MEAL_WINDOW = DAY * 1.5;
    const WEATHER = {clear: "Ясно", mist: "Мъгла", rain: "Дъжд", storm: "Порой"};
    const SEASONS = [
        {name: "Пролет", weather: [.27, .53, .95], growth: .21, breeding: 1.55, cost: 1, tint: "#7bdc9130"},
        {name: "Лято", weather: [.79, .90, .98], growth: -.18, breeding: .76, cost: 1.12, tint: "#e6bf5630"},
        {name: "Есен", weather: [.28, .61, .90], growth: .08, breeding: 1.08, cost: .96, tint: "#da926f30"},
        {name: "Зима", weather: [.26, .72, .95], growth: -.14, breeding: .43, cost: .78, tint: "#9ac4ff35"},
    ];
    const ACTIONS = ["Храни се", "Търси укритие", "Проучва", "Почива"];
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

    function rng(seed) {
        let n = seed >>> 0;
        return () => {
            n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
            return n / 4294967296;
        };
    }

    function smoothNoise(seed, x, y, spacing) {
        const gx = Math.floor(x / spacing), gy = Math.floor(y / spacing);
        const fx = x / spacing - gx, fy = y / spacing - gy;
        const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);

        function offset(px, py) {
            let n = (seed ^ Math.imul(px, 0x1bf5) ^ Math.imul(py, 0x2197)) >>> 0;
            n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
            n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
            return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
        }

        const a = offset(gx, gy) * (1 - u) + offset(gx + 1, gy) * u;
        const b = offset(gx, gy + 1) * (1 - u) + offset(gx + 1, gy + 1) * u;
        return a * (1 - v) + b * v;
    }

    function keepMainland(tiles) {
        const visited = new Uint8Array(tiles.length);
        let largest = [];
        for (const start of tiles) {
            const key = start.y * W + start.x;
            if (visited[key] || start.kind === "rock" || start.kind === "water") continue;
            const connected = [start];
            visited[key] = 1;
            for (let i = 0; i < connected.length; i++) {
                const t = connected[i];
                for (const [dx, dy] of DIRS) {
                    const x = t.x + dx, y = t.y + dy, nextKey = y * W + x;
                    if (x < 0 || y < 0 || x >= W || y >= H || visited[nextKey]) continue;
                    const n = tiles[nextKey];
                    if (n.kind === "rock" || n.kind === "water") continue;
                    visited[nextKey] = 1;
                    connected.push(n);
                }
            }
            if (connected.length > largest.length) largest = connected;
        }
        const mainland = new Set(largest);
        for (const t of tiles) if ((t.kind === "mud" || t.kind === "ground") && !mainland.has(t)) {
            t.kind = t.wet > .60 ? "water" : "rock";
            t.ford = false;
        }
    }

    function makeMap(seed) {
        const mix = rng(seed ^ 0x91872);
        const horizontal = mix() < .44;
        const longitudinal = horizontal ? W : H, cross = horizontal ? H : W;
        const phase = mix() * Math.PI * 2;
        const bend = (mix() - .5) * .24;
        const amplitude = cross * (.065 + mix() * .075);
        const center = cross * (.43 + mix() * .14);
        const riverAt = u => center + bend * cross * (2 * u / longitudinal - 1)
            + amplitude * Math.sin(u / longitudinal * Math.PI * 2 + phase)
            + cross * .038 * Math.sin(u / longitudinal * Math.PI * 5 + phase * .6);
        const fords = [.19, .41, .63, .83].map((p, index) => {
            const row = Math.round((p + (mix() - .5) * .10) * longitudinal);
            const slope = (index % 2 === 0 ? 1 : -1) * (.18 + .21 * Math.abs(Math.sin(phase + index * 2)));
            return {row, slope, center: riverAt(row)};
        });
        const pools = [];
        for (const side of [-1, 1]) {
            const slots = mix() < .37 ? [.21, .49, .79] : [.25, .72];
            for (const slot of slots) {
                const u = (slot + (mix() - .5) * .13) * longitudinal;
                const v = clamp(riverAt(u) + side * cross * (.17 + mix() * .13), cross * .12, cross * .88);
                const rx = 6 + mix() * 8, ry = 4 + mix() * 6;
                pools.push({x: horizontal ? u : v, y: horizontal ? v : u, rx, ry, angle: (mix() - .5) * 1.5});
            }
        }
        const rockSeed = seed ^ 0x12d502, shoreSeed = seed ^ 0x6da63;
        const tiles = Array.from({length: W * H}, (_, i) => {
            const x = i % W, y = Math.floor(i / W), u = horizontal ? x : y, v = horizontal ? y : x;
            const bank = Math.abs(v - riverAt(u));
            const channel = 2.1 + smoothNoise(shoreSeed, x, y, 9) * 2.1;
            const edge = Math.min(x, W - 1 - x, y, H - 1 - y);
            const ford = fords.some(({row, slope, center}) => {
                const offset = v - center;
                const path = row + offset * slope + Math.sin(offset * .48) * .65;
                const breadth = 1.38 + smoothNoise(shoreSeed ^ 0x21ae9, x, y, 4) * .68;
                return Math.abs(path - u) <= breadth;
            });
            const shore = (smoothNoise(shoreSeed, x, y, 6) - .5) * .52;
            let basin = Infinity;
            for (const {x: px, y: py, rx, ry, angle} of pools) {
                const dx = x - px, dy = y - py, c = Math.cos(angle), s = Math.sin(angle);
                basin = Math.min(basin, ((dx * c - dy * s) / rx) ** 2 + ((dx * s + dy * c) / ry) ** 2 + shore);
            }
            const rock = smoothNoise(rockSeed, x, y, 12) * .76 + smoothNoise(rockSeed ^ 0x9223, x, y, 4) * .24;
            const wet = clamp(Math.max(1 - bank / (channel + 12), 1 - basin * .62) + (smoothNoise(shoreSeed, x, y, 17) - .29) * .41, 0, 1);
            const river = bank <= channel;
            const shallow = ford && bank <= channel + 1.45 && (river || basin < .75);
            const water = (river || basin < .75) && !shallow;
            const bankLand = bank < channel + 3.7 || basin < 1.17;
            const kind = edge < 1 || edge < 3 && rock > .57 ? "rock" : water ? "water" : bankLand ? "mud" : rock > (wet > .45 ? .79 : .69) ? "rock" : "ground";
            return {x, y, kind, wet, grain: mix(), ford: shallow && kind === "mud"};
        });
        keepMainland(tiles);
        const shelters = [];
        for (let i = 0; i < 210 && shelters.length < 16; i++) {
            const anchor = tiles[Math.floor(mix() * tiles.length)];
            const {x, y} = anchor;
            if (anchor.kind !== "ground" || Math.min(x, W - 1 - x, y, H - 1 - y) < 5 || shelters.some(t => distance(anchor, t) < 15)) continue;
            const width = 2.4 + mix() * 3.5, height = 1.5 + mix() * 1.7;
            let built = 0;
            for (let dy = -Math.ceil(height); dy <= height; dy++) for (let dx = -Math.ceil(width); dx <= width; dx++) {
                const t = tiles[(y + dy) * W + x + dx];
                if (t?.kind === "ground" && (dx / width) ** 2 + (dy / height) ** 2 < 1 + (t.grain - .5) * .28) {
                    t.kind = "shelter";
                    built++;
                }
            }
            if (built >= 4) shelters.push(anchor);
        }
        return tiles;
    }

    class World {
        constructor(options = {}) {
            this.reset(options);
        }

        reset({
                  populationSeed = this.populationSeed ?? DEFAULT_POPULATION_SEED,
                  mapSeed = this.mapSeed ?? DEFAULT_MAP_SEED,
                  populate = true,
                  migration = populate
              } = {}) {
            this.populationSeed = populationSeed >>> 0;
            this.mapSeed = mapSeed >>> 0;
            this.random = rng(this.populationSeed);
            this.climate = rng(this.mapSeed ^ 0x6ba32);
            this.tiles = makeMap(this.mapSeed);
            this.denMap = [];
            this.cacheShelters();
            this.land = this.tiles.filter(t => this.walkable(t));
            this.margins = this.land.filter(t => Math.min(t.x, W - 1 - t.x, t.y, H - 1 - t.y) < 10);
            this.lichenTiles = new Map();
            this.sporeBank = new Map();
            this.tick = 0;
            this.id = 0;
            this.life = [];
            this.carrion = [];
            this.events = [];
            this.history = [];
            this.population = TYPES.map(() => 0);
            this.generations = TYPES.map(() => new Map());
            this.learning = true;
            this.migration = migration;
            this.weatherMode = "auto";
            this.weather = "mist";
            this.nextWeather = 72;
            this.births = 0;
            this.losses = 0;
            this.episodes = 0;
            this.stats = {
                eaten: 0,
                predation: 0,
                decay: 0,
                naturalSpores: 0,
                dormantSpores: 0,
                transportedSpores: 0,
                recycled: 0,
                enrichedColonies: 0,
                visits: 0,
                immigrants: TYPES.map(() => 0)
            };
            if (populate) {
                const placement = rng(this.populationSeed ^ 0xe7d18);
                const humidGround = this.land.filter(t => t.wet > .27 && t.kind !== "shelter");
                for (let kind = 0; kind < TYPES.length; kind++) {
                    const places = kind === LICHEN ? humidGround : this.land;
                    for (let index = 0; index < TYPES[kind].initial && places.length; index++) {
                        const choice = Math.floor(placement() * places.length);
                        const tile = places[choice];
                        this.spawn(kind, tile.x, tile.y);
                        if (kind === LICHEN) {
                            places[choice] = places[places.length - 1];
                            places.pop();
                        }
                    }
                }
            }
            this.record();
        }

        get day() {
            return Math.floor((this.tick + 70) / DAY) + 1;
        }

        get phase() {
            return ((this.tick + 70) % DAY) / DAY;
        }

        get hour() {
            return this.phase * 24;
        }

        get period() {
            return this.hour < 5 || this.hour >= 21 ? "night" : this.hour >= 18 ? "dusk" : this.hour < 8 ? "dawn" : "day";
        }

        get seasonIndex() {
            return Math.floor((this.day - 1) / SEASON_DAYS) % SEASONS.length;
        }

        get season() {
            return SEASONS[this.seasonIndex];
        }

        get seasonDay() {
            return (this.day - 1) % SEASON_DAYS + 1;
        }

        get year() {
            return Math.floor((this.day - 1) / (SEASON_DAYS * SEASONS.length)) + 1;
        }

        get counts() {
            return this.population.slice();
        }

        pick(values) {
            return values[Math.floor(this.random() * values.length)];
        }

        key(x, y) {
            return y * W + x;
        }

        tile(x, y) {
            return x >= 0 && y >= 0 && x < W && y < H ? this.tiles[this.key(x, y)] : undefined;
        }

        walkable(t, flying = false) {
            return !!t && (flying || (t.kind !== "rock" && t.kind !== "water"));
        }

        cacheShelters() {
            const queue = this.tiles.filter(t => t.kind === "shelter");
            const closest = Array(this.tiles.length);
            for (const t of queue) closest[this.key(t.x, t.y)] = t;
            for (let i = 0; i < queue.length; i++) {
                const t = queue[i];
                const den = closest[this.key(t.x, t.y)];
                if (distance(t, den) >= 16) continue;
                for (const [dx, dy] of DIRS) {
                    const n = this.tile(t.x + dx, t.y + dy), key = this.key(t.x + dx, t.y + dy);
                    if (!this.walkable(n) || closest[key]) continue;
                    closest[key] = den;
                    queue.push(n);
                }
            }
            this.denMap = closest;
        }

        log(message, kind = -1) {
            this.events.unshift({message, kind, day: this.day, hour: this.hour});
            if (this.events.length > 30) this.events.pop();
        }

        record() {
            const sample = {tick: this.tick, counts: this.counts, season: this.seasonIndex};
            if (this.history.at(-1)?.tick === this.tick) this.history[this.history.length - 1] = sample;
            else this.history.push(sample);
            if (this.history.length > 320) this.history.shift();
        }

        canPlace(kind, x, y) {
            const t = this.tile(x, y);
            return this.walkable(t) && (kind !== LICHEN || (t.kind !== "shelter" && !this.lichenTiles.has(this.key(x, y))));
        }

        spawn(kind, x, y, options = {}) {
            if (!TYPES[kind] || !this.canPlace(kind, x, y) || this.population[kind] >= TYPES[kind].cap) return null;
            const parent = options.parent;
            const generation = parent ? parent.generation + 1 : 1;
            const ancestry = new Map();
            if (this.learning && parent?.memory) for (const [key, estimate] of parent.memory) ancestry.set(key, estimate.q);
            const a = {
                id: ++this.id,
                kind,
                x,
                y,
                px: x,
                py: y,
                alive: true,
                dir: this.random() < .5 ? -1 : 1,
                age: options.born ? 0 : 30 + Math.floor(this.random() * 200),
                lifespan: (TYPES[kind].life || 1340) * (.70 + this.random() * .65),
                energy: kind === LICHEN ? (options.born ? 48 : 65 + this.random() * 29) : (options.born ? 54 : 86 + this.random() * 16),
                cooldown: 25 + Math.floor(this.random() * 80),
                action: 2,
                goal: null,
                decision: null,
                reward: 0,
                turn: 0,
                trail: [],
                offspring: 0,
                meals: 0,
                lastHunt: -20,
                lastMeal: -20,
                lastMainMeal: -Infinity,
                spores: null,
                visits: 0,
                ancestry,
                memory: new Map(),
                generation,
                parentId: parent?.id ?? null,
                inherited: ancestry.size,
                episodes: 0,
                decisions: 0,
                mistakes: 0,
                lastMistake: null,
                trialMistake: null
            };
            if (!this.generations[kind].has(generation)) {
                this.generations[kind].set(generation, {
                    generation,
                    born: 0,
                    alive: 0,
                    episodes: 0,
                    mistakes: 0,
                    meanReturn: 0,
                    lastMistake: null
                });
            }
            const cohort = this.generations[kind].get(generation);
            cohort.born++;
            cohort.alive++;
            this.population[kind]++;
            if (kind === LICHEN) {
                const key = this.key(x, y);
                this.lichenTiles.set(key, a);
                if (this.tile(x, y).wet > .41) this.sporeBank.set(key, {parent: a, until: this.tick + DAY * 17});
            }
            this.life.push(a);
            if (options.manual) this.log("Поставен вид: " + TYPES[kind].name, kind);
            if (options.born) this.births++;
            return a;
        }

        shelter(x, y) {
            const t = this.tile(x, y);
            if (!t || !["mud", "ground"].includes(t.kind) || this.lichenTiles.has(this.key(x, y))) return false;
            t.kind = "shelter";
            this.cacheShelters();
            this.log("Добавено укритие");
            return true;
        }

        setWeather(mode) {
            if (mode !== "auto" && !WEATHER[mode]) return;
            this.weatherMode = mode;
            if (mode === "auto") this.nextWeather = this.tick + 1;
            else this.weather = mode;
        }

        kill(a, reason, corpse = true) {
            if (!a.alive) return;
            if (a.kind !== LICHEN && reason !== "край на живота") this.mistake(a, reason === "уловен" ? "Уловен от хищник" : "Изчерпана енергия", 16);
            this.flush(a);
            a.alive = false;
            this.population[a.kind]--;
            this.generations[a.kind].get(a.generation).alive--;
            this.losses++;
            if (a.kind === LICHEN) {
                this.lichenTiles.delete(this.key(a.x, a.y));
                this.stats.decay++;
            } else if (corpse) this.carrion.push({x: a.x, y: a.y, ttl: 135, food: 32});
            if (a.kind !== LICHEN && (this.tick % 5 === 0 || reason === "уловен")) this.log(TYPES[a.kind].name + " · " + reason, a.kind);
        }

        mistake(a, reason, penalty) {
            a.reward -= penalty;
            if (this.learning && a.decision) a.trialMistake = {reason, action: a.action};
        }

        flush(a, terminal = true) {
            if (a.decision) a.trail.push({key: a.decision, value: a.reward, mistake: a.trialMistake});
            a.decision = null;
            a.trialMistake = null;
            a.reward = 0;
            if (!terminal || !this.learning || !a.trail.length) return;
            let total = 0;
            const returns = new Array(a.trail.length);
            for (let i = a.trail.length - 1; i >= 0; i--) {
                total = a.trail[i].value + .90 * total;
                returns[i] = total;
            }
            const changes = new Map();
            const cohort = this.generations[a.kind].get(a.generation);
            for (let i = 0; i < a.trail.length; i++) {
                const {key} = a.trail[i];
                if (changes.has(key)) continue;
                const estimate = a.memory.get(key) || {n: 0, q: 0};
                const before = estimate.q;
                estimate.n++;
                const rate = Math.max(.12, 1 / estimate.n);
                estimate.q += (returns[i] - estimate.q) * rate;
                a.memory.set(key, estimate);
                changes.set(key, {before, after: estimate.q});
            }
            for (const {key, mistake} of a.trail) {
                if (!mistake) continue;
                a.mistakes++;
                cohort.mistakes++;
                a.lastMistake = {...mistake, ...changes.get(key), id: a.id, generation: a.generation};
                cohort.lastMistake = a.lastMistake;
            }
            a.trail = [];
            a.episodes++;
            cohort.episodes++;
            cohort.meanReturn += (returns[0] - cohort.meanReturn) / cohort.episodes;
            this.episodes++;
        }

        isPredator(kind) {
            return kind === STALKER || kind === GLIDER;
        }

        grounded(a) {
            return this.weather === "storm" || (a.kind === GLIDER && this.hour >= 8 && this.hour < 17.5);
        }

        flying(a) {
            return (a.kind === GLIDER || a.kind === CARRIER) && !this.grounded(a);
        }

        prey(hunter, target) {
            if (hunter === target || !target.alive) return false;
            if (hunter.kind === STALKER) return target.kind === HOPPER || target.kind === CARRIER && !this.flying(target) ||
                target.kind === SHELL && this.tile(target.x, target.y).kind !== "shelter" || target.kind === GLIDER && this.grounded(target);
            if (hunter.kind === GLIDER) return !this.grounded(hunter) && (target.kind === HOPPER || target.kind === CARRIER ||
                target.kind === STALKER && (target.energy < 36 || target.age < 100));
            return false;
        }

        context(a) {
            const predator = this.isPredator(a.kind);
            const sight = (this.weather === "mist" ? 10 : 16) + (predator ? 3 : 0);
            let food = null, danger = null, foodScore = Infinity, dangerDist = 6;
            for (const b of this.life) {
                if (!b.alive || b === a) continue;
                const d = distance(a, b);
                if (d < dangerDist && this.prey(b, a)) {
                    danger = b;
                    dangerDist = d;
                }
                if (d > sight) continue;
                const score = d + (predator && b.kind !== MAIN_PREY[a.kind] ? 5 : 0);
                if (score >= foodScore) continue;
                if (predator ? this.prey(a, b) : b.kind === LICHEN && b.energy > (a.kind === CARRIER ? 22 : 24)) {
                    if (a.kind === CARRIER && a.lastLichen === b.id && d < 2) continue;
                    food = b;
                    foodScore = score;
                }
            }
            if (a.kind === SHELL || predator) for (const c of this.carrion) {
                const d = distance(a, c), score = d + (predator ? 7 : -4);
                if (c.food > 0 && d <= sight && score < foodScore) {
                    food = c;
                    foodScore = score;
                }
            }
            const t = this.tile(a.x, a.y);
            const safe = t.kind === "shelter";
            const den = this.denMap[this.key(a.x, a.y)];
            const badWeather = this.weather === "storm" || this.weather === "rain" && a.kind === STALKER;
            return {food, danger, den, safe, badWeather, ground: a.kind === GLIDER && this.grounded(a)};
        }

        decide(a, c) {
            const state = [a.energy < 45 ? 0 : a.energy < 80 ? 1 : 2, Number(!!c.danger), Number(!!c.food),
                Number(c.safe), Number(c.badWeather || c.ground)].join("/");
            const available = [2];
            if (c.food) available.push(0);
            if (c.den || c.danger) available.push(1);
            if (a.energy > 28 || !c.food) available.push(3);
            let best = available[0];
            if (!this.learning) {
                const scores = [c.food ? (a.energy < 83 ? 9 : 4) : -3, c.danger ? 12 : c.badWeather || c.ground ? 7 : -3, c.food ? 2 : 7, c.safe && c.ground ? 9 : 3];
                best = available.reduce((previous, action) => scores[action] > scores[previous] ? action : previous);
            } else if (a.decisions < 8 || this.random() < .13) {
                best = this.pick(available);
            } else {
                let bestScore = -Infinity;
                for (const action of available) {
                    const key = state + "/" + action;
                    const own = a.memory.get(key);
                    const prior = a.episodes >= 2 && own ? (a.ancestry.get(key) ?? own.q) : 0;
                    const score = own?.n ? own.q * .84 + prior * .16 + 1.6 / Math.sqrt(own.n) + this.random() * .55 : 2.4 + this.random() * .9;
                    if (score > bestScore) {
                        best = action;
                        bestScore = score;
                    }
                }
            }
            a.decisions++;
            a.action = best;
            if (this.learning) a.decision = state + "/" + best;
            if (best === 0) a.goal = c.food;
            if (best === 1) a.goal = c.den || {x: clamp(a.x + (a.x < c.danger.x ? -7 : 7), 1, W - 2), y: a.y};
            if (best === 2) a.goal = {
                x: clamp(a.x + Math.floor(this.random() * 23) - 11, 1, W - 2),
                y: clamp(a.y + Math.floor(this.random() * 19) - 9, 1, H - 2)
            };
            if (best === 3) a.goal = null;
            a.turn = best === 0 ? clamp(distance(a, a.goal) + 2, 4, 10) : 4;
        }

        routeAround(a, target) {
            const start = this.tile(a.x, a.y), seen = new Set([this.key(a.x, a.y)]), queue = [{t: start, first: null}];
            let best = null, bestDist = distance(start, target);
            for (let i = 0; i < queue.length && i < 74; i++) {
                const {t, first} = queue[i];
                for (const [dx, dy] of DIRS) {
                    const n = this.tile(t.x + dx, t.y + dy), key = this.key(t.x + dx, t.y + dy);
                    if (!this.walkable(n) || seen.has(key)) continue;
                    const initial = first || n;
                    seen.add(key);
                    queue.push({t: n, first: initial});
                    const d = distance(n, target);
                    if (d < bestDist) {
                        best = initial;
                        bestDist = d;
                    }
                    if (d <= 1) return initial;
                }
            }
            return best;
        }

        move(a) {
            if (!a.goal || distance(a, a.goal) === 0) return;
            const flying = this.flying(a);
            let winner = null, score = Infinity;
            const previousDist = distance(a, a.goal);
            for (const [dx, dy] of DIRS) {
                const t = this.tile(a.x + dx, a.y + dy);
                if (!this.walkable(t, flying)) continue;
                const value = distance(t, a.goal) + this.random() * .70 + (a.fromX === t.x && a.fromY === t.y ? .75 : 0);
                if (value < score) {
                    score = value;
                    winner = t;
                }
            }
            if (!flying && (!winner || distance(winner, a.goal) >= previousDist)) {
                winner = this.routeAround(a, a.goal) || winner;
            }
            if (winner) {
                a.fromX = a.x;
                a.fromY = a.y;
                if (winner.x !== a.x) a.dir = winner.x > a.x ? 1 : -1;
                a.x = winner.x;
                a.y = winner.y;
                if (a.action === 0 && distance(a, a.goal) < previousDist) a.reward += .10;
                if (a.action === 1 && winner.kind === "shelter" && this.weather === "storm") a.reward += .8;
            }
        }

        enriched(tile) {
            return (tile.fertileUntil ?? 0) > this.tick;
        }

        recycle(remains) {
            this.stats.recycled++;
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
                if (Math.abs(dx) + Math.abs(dy) > 3) continue;
                const t = this.tile(remains.x + dx, remains.y + dy);
                if (this.walkable(t) && t.kind !== "shelter") t.fertileUntil = this.tick + DAY * 2;
            }
        }

        breedingDietMet(a) {
            return !this.isPredator(a.kind) || this.tick - a.lastMainMeal <= BREEDING_MEAL_WINDOW;
        }

        eat(a) {
            const t = a.goal;
            if (!t || distance(a, t) > 1) return;
            let energy = 0;
            if (t.kind === LICHEN && t.alive && t.energy >= 24 && this.tick - a.lastMeal >= 8 && !this.isPredator(a.kind)) {
                if (a.kind === CARRIER) {
                    energy = 17;
                    t.energy -= 2;
                    a.lastLichen = t.id;
                    a.spores = {parent: t, x: t.x, y: t.y, expires: this.tick + 110};
                    a.visits++;
                    this.stats.visits++;
                } else {
                    const grazing = a.kind === HOPPER ? 20 : 17;
                    energy = Math.min(t.energy, grazing);
                    t.energy -= energy;
                    this.stats.eaten++;
                    if (t.energy < 6) this.kill(t, "изпасен", false);
                }
            } else if (t.food > 0 && (a.kind === SHELL || this.isPredator(a.kind))) {
                const amount = Math.min(t.food, a.kind === SHELL ? 26 : 15);
                t.food -= amount;
                energy = amount * (a.kind === SHELL ? 1 : .65);
                if (a.kind === SHELL) this.recycle(t);
            } else if (this.prey(a, t) && this.tick - a.lastHunt >= 11) {
                let success = t.kind === SHELL ? .32 : t.kind === GLIDER ? .074 : .40;
                if (this.tile(t.x, t.y).kind === "shelter") success *= .14;
                if (this.weather === "storm") success *= .48;
                success *= Math.min(1, .024 + (this.population[t.kind] / 24) ** 2);
                a.lastHunt = this.tick;
                if (this.random() < success) {
                    this.kill(t, "уловен", false);
                    const main = t.kind === MAIN_PREY[a.kind];
                    energy = main ? 52 : 32;
                    if (main) a.lastMainMeal = this.tick;
                    this.carrion.push({x: t.x, y: t.y, ttl: 105, food: 20});
                    this.stats.predation++;
                } else this.mistake(a, "Неуспешен лов", 2.5);
            }
            if (energy > 0) {
                a.lastMeal = this.tick;
                a.energy = Math.min(108, a.energy + energy);
                a.reward += energy * .42;
                a.meals++;
                a.goal = null;
                a.turn = 0;
            }
        }

        seedLichen(parent, t, transported) {
            if (!t || !this.canPlace(LICHEN, t.x, t.y)) return false;
            const fertile = this.enriched(t);
            if (t.wet < (transported ? .26 : .34) - (fertile ? .08 : 0)) return false;
            if (!this.spawn(LICHEN, t.x, t.y, {parent, born: true})) return false;
            if (fertile) this.stats.enrichedColonies++;
            this.stats[transported ? "transportedSpores" : "naturalSpores"]++;
            return true;
        }

        deliverSpores(a) {
            const cargo = a.spores;
            if (!cargo) return;
            if (cargo.expires < this.tick) {
                a.spores = null;
                return;
            }
            if (distance(a, cargo) < 5 || this.tick % 6 !== a.id % 6 || this.random() > .57) return;
            const t = this.tile(a.x + Math.floor(this.random() * 5) - 2, a.y + Math.floor(this.random() * 5) - 2);
            if (this.seedLichen(cargo.parent, t, true)) {
                a.spores = null;
                a.reward += 3;
            }
        }

        birth(a, spec) {
            if (!this.breedingDietMet(a)) return;
            let neighbors = 0;
            for (const b of this.life) if (b.alive && b.kind === a.kind && distance(a, b) < 5) neighbors++;
            if (neighbors > 5 || this.population[a.kind] >= spec.cap) return;
            const t = this.pick(DIRS.map(([dx, dy]) => this.tile(a.x + dx, a.y + dy))
                .filter(t => t && this.canPlace(a.kind, t.x, t.y)));
            if (!t) return;
            const young = this.spawn(a.kind, t.x, t.y, {born: true, parent: a});
            if (young) {
                a.energy -= 37;
                a.cooldown = a.kind === HOPPER || a.kind === CARRIER ? 64 : 108;
                a.offspring++;
                a.reward += 9;
                if (this.generations[a.kind].get(young.generation).born === 1) this.log("Поколение " + young.generation + " · " + spec.name, a.kind);
            }
        }

        germinate() {
            const damp = this.weather === "rain" || this.weather === "storm";
            let sprouts = 0;
            for (const [key, spore] of this.sporeBank) {
                if (spore.until < this.tick) {
                    this.sporeBank.delete(key);
                    continue;
                }
                if (!damp || this.season.growth < 0 || this.population[LICHEN] > 96 || sprouts >= 5 || this.lichenTiles.has(key)) continue;
                if (this.random() < .30 && this.spawn(LICHEN, spore.parent.x, spore.parent.y, {
                    born: true,
                    parent: spore.parent
                })) {
                    this.stats.dormantSpores++;
                    sprouts++;
                }
            }
        }

        setMigration(enabled) {
            if (this.migration === enabled) return;
            this.migration = enabled;
            this.log(enabled ? "Границите са отворени за миграция" : "Границите са затворени за миграция");
        }

        migrate() {
            if (!this.migration || this.weather === "storm") return;
            const targets = [0, 21, 16, 9, 8, 17];
            for (let kind = 1; kind < TYPES.length; kind++) {
                const gap = targets[kind] - this.population[kind];
                if (gap <= 0 || this.population[LICHEN] < 14) continue;
                const arrivals = Math.min(this.isPredator(kind) ? 3 : 4, Math.ceil(gap / 3));
                let immigrants = 0;
                for (let i = 0; i < arrivals; i++) {
                    const t = this.pick(this.margins);
                    if (this.spawn(kind, t.x, t.y)) {
                        this.stats.immigrants[kind]++;
                        immigrants++;
                    }
                }
                if (immigrants) this.log("Миграция от границата · " + TYPES[kind].short + " +" + immigrants, kind);
            }
        }

        advance() {
            const oldSeason = this.seasonIndex;
            this.tick++;
            if (this.seasonIndex !== oldSeason) this.log("Сезон · " + this.season.name);
            if (this.weatherMode === "auto" && this.tick >= this.nextWeather) {
                const old = this.weather, roll = this.climate();
                const [clear, mist, rain] = this.season.weather;
                this.weather = roll < clear ? "clear" : roll < mist ? "mist" : roll < rain ? "rain" : "storm";
                this.nextWeather = this.tick + 59 + Math.floor(this.climate() * 73);
                if (old !== this.weather) this.log("Време · " + WEATHER[this.weather]);
            }
            if ((this.tick + 70) % DAY === 78) this.migrate();
            if (this.tick % 38 === 0) this.germinate();
            for (const a of this.life.slice()) {
                a.px = a.x;
                a.py = a.y;
                if (!a.alive) continue;
                a.age++;
                const spec = TYPES[a.kind], tile = this.tile(a.x, a.y);
                if (a.kind === LICHEN) {
                    const wet = this.weather === "rain" || this.weather === "storm";
                    const dryness = tile.wet < .27 ? .24 : 0;
                    const fertile = this.enriched(tile);
                    a.energy = Math.min(100, a.energy + this.season.growth + tile.wet * .29 + (wet ? .29 : 0) - dryness + (fertile ? .18 : 0));
                    if (a.energy < 5 || a.age > a.lifespan) {
                        this.kill(a, a.energy < 5 ? "изсъхна" : "край на живота", false);
                        continue;
                    }
                    if (a.energy > 69 && this.tick % 13 === a.id % 13 && this.random() < (fertile ? .072 : .042) * this.season.breeding) {
                        const t = this.tile(a.x + Math.floor(this.random() * 9) - 4, a.y + Math.floor(this.random() * 9) - 4);
                        if (this.seedLichen(a, t, false)) a.energy -= 11;
                    }
                    continue;
                }
                const resting = a.action === 3, refuge = tile.kind === "shelter";
                const roost = a.kind === GLIDER && this.grounded(a) ? .48 : 1;
                const cost = spec.cost * this.season.cost * (a.age < 75 ? .78 : 1) * (resting ? .59 : 1) * roost * (this.weather === "storm" && !refuge ? 1.64 : 1);
                a.energy -= cost;
                a.reward -= cost * .28;
                if (resting && a.energy > 69 && (refuge || roost < 1)) a.reward += .07;
                if (this.weather === "storm" && !refuge && a.turn === 1 && a.action !== 1) this.mistake(a, "На открито при порой", 1.3);
                a.cooldown--;
                if (a.energy <= 0 || a.age > a.lifespan) {
                    this.kill(a, a.energy <= 0 ? "изчерпана енергия" : "край на живота");
                    continue;
                }
                if (a.turn-- <= 0 || !a.goal && a.action === 0 || a.goal?.alive === false) {
                    this.flush(a, false);
                    if (a.trail.length >= 8) this.flush(a);
                    this.decide(a, this.context(a));
                }
                if (a.action !== 3 && this.tick % spec.pace === 0) this.move(a);
                if (a.action === 0 && a.energy < (this.isPredator(a.kind) ? 95 : 104)) this.eat(a);
                if (a.kind === CARRIER) this.deliverSpores(a);
                const crowd = 1 - this.population[a.kind] / spec.cap;
                const ready = a.cooldown <= 0 && a.age > 42 && a.energy >= spec.breed;
                if (ready && this.random() < .086 * this.season.breeding * Math.max(0, crowd)) this.birth(a, spec);
            }
            for (const c of this.carrion) c.ttl--;
            this.carrion = this.carrion.filter(c => c.ttl > 0 && c.food > 0);
            this.life = this.life.filter(a => a.alive);
            if (this.tick % 24 === 0) this.record();
        }

        setLearning(enabled) {
            this.learning = enabled;
            for (const a of this.life) {
                a.trail = [];
                a.decision = null;
                a.trialMistake = null;
                a.reward = 0;
                a.turn = 0;
            }
        }
    }

    root.Eco = {
        W,
        H,
        DAY,
        SEASON_DAYS,
        DEFAULT_MAP_SEED,
        DEFAULT_POPULATION_SEED,
        TYPES,
        WEATHER,
        SEASONS,
        ACTIONS,
        MAIN_PREY,
        World,
        distance,
        makeMap
    };
})(typeof module === "undefined" ? window : module.exports);
