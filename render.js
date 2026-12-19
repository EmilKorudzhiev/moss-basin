(function () {
    "use strict";
    const {W, H, TYPES} = Eco;
    const TILE = 12, WIDTH = W * TILE, HEIGHT = H * TILE;
    const SPRITES = [
        {
            pixels: [
                ".......d.......", "...d...4...d...", "...4..344..4...", "..334.232.343..",
                "..132.231.232..", ".312423234231.", ".233342244233.", "..12232233221..",
                ".111222222221.", "...11111111...."
            ], colors: {"1": "#172b2e", "2": "#257969", "3": "#53ba8d", "4": "#a8e8bd", d: "#d3ffe1"}
        }, {
            pixels: [
                ".............4..", "...........4..4.", ".........1344.4.", "...22...123d43..",
                "..233222234443..", "..122333344331..", "....123332223...", "..11223222312..",
                ".11331.32.121..", ".1331...2..11..", "...112......2.."
            ], colors: {"1": "#4e3335", "2": "#a75747", "3": "#e39752", "4": "#f5c46e", d: "#fff2bb"}
        }, {
            pixels: [
                "......1111......", "....11233311....", "...123444331....", "..1234333431....",
                "..12343242321...", "..12344442321.d.", "..1123344332123.", "..1112333322334.",
                ".1222222222333..", "..13333333331...", "....11111111...."
            ], colors: {"1": "#352841", "2": "#74538b", "3": "#a477bf", "4": "#d4a2d9", d: "#ffddf1"}
        }, {
            pixels: [
                "...........34......", ".......3..3344.....", ".....3333434d343...",
                "....2333433444443..", "..223343333333331..", "1232333233333311...",
                "122111231112231....", ".....121...122.....", ".....112....112....", ".......2......21..."
            ], colors: {"1": "#21293c", "2": "#3f6989", "3": "#589fb0", "4": "#8fd2db", d: "#f0f7d8"}
        }, {
            pixels: [
                "44.............44", "344....2.2....443", "23444..343..44432", "12334434d43443321",
                ".123344444443321.", "..1233444443321..", "....123343321....", "......12321......",
                ".......232.......", "........1........"
            ], colors: {"1": "#423447", "2": "#927e85", "3": "#cdbc92", "4": "#f0e2b2", d: "#27363d"}
        }, {
            pixels: [
                "...443.......344...", "..43343.....34334..", ".433223.....322334.", "..433223.3.322334..",
                "...433223d322334...", ".....342333243.....", "......324d423......", "....33224342233....",
                "...3432.333.2343...", "....43...3...34....", ".........1........."
            ], colors: {"1": "#632b4c", "2": "#a54a65", "3": "#eb7c98", "4": "#ffd0bc", d: "#fff2d6"}
        }
    ];
    const terrainColors = {
        rock: ["#131e27", "#17262e", "#1a2a33"],
        ground: ["#30473c", "#344d40", "#2e4539", "#385244"],
        mud: ["#4c5440", "#505941", "#495440"],
        water: ["#193d45", "#20474d", "#224950", "#1b434b"],
        shelter: ["#25383a", "#283c3c", "#243536"],
    };
    const shallows = ["#285154", "#305858", "#2c5355", "#285256"];
    const waterSurface = t => t?.kind === "water" || t?.ford;
    const rect = (ctx, color, x, y, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
    };

    function hash(x, y, n = 0) {
        const v = Math.sin(x * 36.345 + y * 78.24 + n * 14.19) * 52483.349;
        return v - Math.floor(v);
    }

    function sprite(ctx, kind, x, y, scale = 1, facing = 1, frame = 0, grounded = false) {
        const art = SPRITES[kind];
        const ww = Math.max(...art.pixels.map(line => line.length)), hh = art.pixels.length;
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.scale(facing, 1);
        art.pixels.forEach((line, row) => {
            [...line].forEach((pixel, col) => {
                const color = art.colors[pixel];
                if (!color) return;
                let offset = 0;
                if ((kind === 4 || kind === 5) && !grounded && Math.abs(col - 8) > 2) offset = (frame % 2 ? 1 : -1) * Math.floor(Math.abs(col - 8) / 4);
                if ((kind === 1 || kind === 3) && row > 7 && frame % 2) offset = -(col % 2);
                if (kind === 0 && row < 4 && frame % 2 && col % 3 === 0) offset = -1;
                rect(ctx, color, (col - Math.floor(ww / 2)) * scale, (row - Math.floor(hh / 2) + offset) * scale, scale, scale);
            });
        });
        ctx.restore();
    }

    function portrait(canvas, kind, scale = 1) {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (kind === -1) {
            ctx.strokeStyle = "#a4e5c7";
            ctx.lineWidth = 1;
            const x = Math.floor(canvas.width / 2) - 7, y = Math.floor(canvas.height / 2) - 7;
            ctx.strokeRect(x + .5, y + .5, 14, 14);
            rect(ctx, "#a4e5c7", x + 6, y + 6, 3, 3);
        } else sprite(ctx, kind, canvas.width / 2, canvas.height / 2, scale);
    }

    function makeTerrain(tiles) {
        const canvas = document.createElement("canvas");
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const ctx = canvas.getContext("2d");
        for (const t of tiles) {
            const {x, y, kind, grain} = t, ax = x * TILE, ay = y * TILE;
            const colors = t.ford ? shallows : terrainColors[kind];
            rect(ctx, colors[Math.floor(grain * colors.length)], ax, ay, TILE, TILE);
            if (waterSurface(t)) {
                const flecks = t.ford ? ["#3a6360", "#456a61", "#274b50"] : ["#29535a", "#2f5c5b", "#1a3945"];
                for (let i = 0; i < 5; i++) {
                    const dx = Math.floor(hash(x, y, i) * TILE), dy = Math.floor(hash(x, y, i + 21) * TILE);
                    rect(ctx, flecks[i % 3], ax + dx, ay + dy, Math.min(TILE - dx, i % 3 + 1), 1);
                }
                if (t.ford && grain < .48) {
                    const dx = 2 + Math.floor(hash(x, y, 61) * 6), dy = 2 + Math.floor(hash(x, y, 62) * 6);
                    const breadth = 2 + Math.floor(hash(x, y, 64) * 3);
                    rect(ctx, "#25444a", ax + dx, ay + dy + 1, breadth, 2);
                    rect(ctx, "#618074", ax + dx, ay + dy, breadth - 1, 1);
                    if (grain < .18) rect(ctx, "#587469", ax + dx - 1, ay + dy + 2, 2, 1);
                }
                continue;
            }
            for (let i = 0; i < 9; i++) {
                const dx = Math.floor(hash(x, y, i) * TILE), dy = Math.floor(hash(x, y, i + 30) * TILE);
                const ink = kind === "rock" ? ["#1e2d36", "#23323b", "#102026"] : kind === "mud" ? ["#65705a", "#394634", "#7a7757"] : ["#476451", "#3d5945", "#223a34", "#60806a"];
                rect(ctx, ink[i % ink.length], ax + dx, ay + dy, Math.min(TILE - dx, i % 3 + 1), 1);
            }
            if (kind === "rock") {
                rect(ctx, "#263941", ax + Math.floor(grain * 6), ay + 1, 7, 2);
                rect(ctx, "#0e1a22", ax + 1, ay + 9, 10, 3);
                rect(ctx, "#23333b", ax + 2, ay + 5, 9, 2);
            } else if (kind === "shelter") {
                rect(ctx, "#405052", ax + 1, ay + 1, 11, 3);
                rect(ctx, "#18272d", ax, ay + 4, 12, 8);
                rect(ctx, "#0e1d24", ax + 3, ay + 5, 8, 6);
                rect(ctx, "#4f5c52", ax + 1, ay + 1, 6, 1);
            } else if (grain < (t.wet > .55 ? .33 : .15)) {
                const col = kind === "mud" ? "#82906a" : "#557f61";
                rect(ctx, col, ax + 3, ay + 4, 1, 6);
                rect(ctx, col, ax + 1, ay + 5, 2, 2);
                rect(ctx, "#799871", ax + 6, ay + 1, 1, 8);
                rect(ctx, "#648b6b", ax + 7, ay + 2, 2, 1);
            }
        }
        const tile = (x, y) => x >= 0 && y >= 0 && x < W && y < H ? tiles[y * W + x] : undefined;
        for (const t of tiles) {
            if (waterSurface(t)) continue;
            const {x, y} = t;
            const top = tile(x, y - 1), bottom = tile(x, y + 1), left = tile(x - 1, y), right = tile(x + 1, y);
            const ax = x * TILE, ay = y * TILE;
            if (waterSurface(top)) rect(ctx, top.ford ? "#4d6a5a" : "#687458", ax, ay, TILE, top.ford ? 1 : 2);
            if (waterSurface(bottom)) {
                rect(ctx, "#253d37", ax, ay + (bottom.ford ? 11 : 9), TILE, bottom.ford ? 1 : 3);
                if (!bottom.ford) rect(ctx, "#607a64", ax, ay + 10, TILE, 1);
            }
            if (waterSurface(left)) rect(ctx, left.ford ? "#4d6a5a" : "#69755b", ax, ay, 1, TILE);
            if (waterSurface(right)) rect(ctx, right.ford ? "#4d6a5a" : "#687a61", ax + 11, ay, 1, TILE);
        }
        return canvas;
    }

    function preview(canvas, tiles) {
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(makeTerrain(tiles), 0, 0, canvas.width, canvas.height);
    }

    class View {
        constructor(canvas, world) {
            this.canvas = canvas;
            canvas.width = WIDTH;
            canvas.height = HEIGHT;
            this.ctx = canvas.getContext("2d");
            this.ctx.imageSmoothingEnabled = false;
            this.world = world;
            this.camera = {x: 0, y: 0, zoom: 1};
            this.rebuild();
        }

        rebuild() {
            this.background = makeTerrain(this.world.tiles);
        }

        worldPoint(x, y) {
            return {x: this.camera.x + x * WIDTH / this.camera.zoom, y: this.camera.y + y * HEIGHT / this.camera.zoom};
        }

        pan(x, y) {
            this.camera.x = Math.max(0, Math.min(WIDTH - WIDTH / this.camera.zoom, this.camera.x + x));
            this.camera.y = Math.max(0, Math.min(HEIGHT - HEIGHT / this.camera.zoom, this.camera.y + y));
        }

        zoom(zoom, x = .5, y = .5) {
            const focus = this.worldPoint(x, y);
            this.camera.zoom = Math.max(1, Math.min(4, zoom));
            const next = this.worldPoint(x, y);
            this.pan(focus.x - next.x, focus.y - next.y);
        }

        center(tile) {
            const middle = this.worldPoint(.5, .5);
            this.pan((tile.x + .5) * TILE - middle.x, (tile.y + .5) * TILE - middle.y);
        }

        draw(now, fraction, target, hovered, tool) {
            const ctx = this.ctx, world = this.world;
            ctx.save();
            ctx.scale(this.camera.zoom, this.camera.zoom);
            ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));
            ctx.drawImage(this.background, 0, 0);
            const breeze = world.tick * .27 + fraction;
            for (let i = 0; i < 116; i++) {
                const x = Math.floor(hash(i, 94) * W), y = Math.floor(hash(i, 83) * H);
                if (!waterSurface(world.tile(x, y))) continue;
                const xoff = Math.floor((breeze + hash(i, 90) * 12) % 12), yoff = Math.floor(hash(i, 88) * 12);
                rect(ctx, i % 4 ? "#397074" : "#4e8180", x * TILE + xoff, y * TILE + yoff, Math.min(4, TILE - xoff), 1);
            }
            const animals = world.life.slice().sort((a, b) => a.y - b.y || (a.kind === 0 ? -1 : 1) - (b.kind === 0 ? -1 : 1) || a.id - b.id);
            for (const c of world.carrion) {
                rect(ctx, "#243238", c.x * TILE + 3, c.y * TILE + 8, 7, 2);
                rect(ctx, "#b7a688", c.x * TILE + 5, c.y * TILE + 7, 2, 2);
            }
            for (const a of animals) {
                const x = (a.px + (a.x - a.px) * fraction) * TILE + 6, y = (a.py + (a.y - a.py) * fraction) * TILE + 6;
                const airborne = world.flying(a);
                if (x < this.camera.x - 16 || y < this.camera.y - 16 || x > this.camera.x + WIDTH / this.camera.zoom + 16 || y > this.camera.y + HEIGHT / this.camera.zoom + 16) continue;
                const visiblyMoving = a.px !== a.x || a.py !== a.y;
                const lift = airborne ? 3 + Math.round(Math.sin(breeze + a.id) * 2) : 0;
                ctx.globalAlpha = .46;
                rect(ctx, "#0d1e23", x - 5, y + 4, 10, 2);
                rect(ctx, "#0d1e23", x - 3, y + 3, 7, 4);
                ctx.globalAlpha = (a.kind === 0 ? .41 + .59 * Math.min(1, a.energy / 75) : 1);
                if (a.kind !== 0 && world.tile(a.x, a.y).kind === "shelter") ctx.globalAlpha = .75;
                sprite(ctx, a.kind, x, y - lift, a.kind === 3 ? 1.12 : 1, a.dir, airborne || visiblyMoving || a.kind === 0 ? Math.floor(breeze * 1.6) + a.id : 0, !airborne);
                ctx.globalAlpha = 1;
                if (a.kind === 5 && a.spores) rect(ctx, "#ffe5a0", x + 5, y - lift - 5, 2, 2);
                if (target === a.id) this.mark(x, y - lift, TYPES[a.kind].color, 22);
            }
            const hour = world.hour, light = Math.max(0, Math.sin((hour - 4) * Math.PI / 18));
            const night = hour < 5 || hour > 21;
            ctx.fillStyle = night ? "rgba(18,26,64,.43)" : "rgba(38,33,65," + (.20 * (1 - light)) + ")";
            ctx.fillRect(0, 0, WIDTH, HEIGHT);
            if (world.period === "dusk" || world.period === "dawn") {
                ctx.fillStyle = world.period === "dusk" ? "#bf69451a" : "#ffcd7620";
                ctx.fillRect(0, 0, WIDTH, HEIGHT);
            }
            ctx.fillStyle = world.season.tint;
            ctx.fillRect(0, 0, WIDTH, HEIGHT);
            if (world.weather === "mist") {
                for (let i = 0; i < 8; i++) {
                    const y = Math.floor(i * HEIGHT / 8 + world.tick * .13) % HEIGHT;
                    rect(ctx, "#abc9bf12", (i * 173) % 520 - 110, y, WIDTH * .66, 18);
                    rect(ctx, "#abc9bf0e", (i * 107) % 520 - 107, y + 17, WIDTH * .70, 14);
                }
            }
            if (world.weather === "rain" || world.weather === "storm") {
                const storm = world.weather === "storm";
                ctx.fillStyle = storm ? "#22324745" : "#27414c22";
                ctx.fillRect(0, 0, WIDTH, HEIGHT);
                for (let i = 0; i < (storm ? 420 : 228); i++) {
                    const y = Math.floor((hash(i, 32) * HEIGHT + breeze * (storm ? 69 : 48)) % HEIGHT);
                    const x = Math.floor((hash(i, 12) * WIDTH + breeze * 12) % WIDTH);
                    rect(ctx, "#b7d8d557", x, y, 1, 6);
                    rect(ctx, "#b7d8d530", x + 1, y - 2, 1, 3);
                }
            }
            if (hovered) {
                const allowed = tool.kind >= 0 ? world.canPlace(tool.kind, hovered.x, hovered.y) :
                    tool.kind === -2 ? ["ground", "mud"].includes(world.tile(hovered.x, hovered.y).kind) : true;
                this.mark(hovered.x * TILE + 6, hovered.y * TILE + 6, allowed ? "#faecc1" : "#f09779", 12);
                if (allowed && tool.kind >= 0) {
                    ctx.globalAlpha = .66;
                    sprite(ctx, tool.kind, hovered.x * TILE + 6, hovered.y * TILE + 6);
                    ctx.globalAlpha = 1;
                }
            }
            ctx.restore();
        }

        mark(x, y, color, size) {
            const ctx = this.ctx, s = Math.floor(size / 2);
            for (const [dx, dy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
                const ax = x + dx * s, ay = y + dy * s;
                rect(ctx, color, ax + (dx > 0 ? -4 : 0), ay, 5, 1);
                rect(ctx, color, ax, ay + (dy > 0 ? -4 : 0), 1, 5);
            }
        }
    }

    window.EcoRender = {View, portrait, preview, SPRITES};
})();
