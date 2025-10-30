class Verticles {
    width = 0;
    height = 0;

    xmax = 0;
    ymax = 0;
    xmin = 999;
    ymin = 999;

    constructor(width, height) {
        this.verticles = [];
        this.indices = [];

        this.width = width;
        this.height = height;

        let startx = -Math.ceil(this.width / 2);
        let starty = -Math.ceil(this.height / 2);

        let z = 0.50;

        // Генерация вершин
        for (let i = 0; i < this.width; i++) {
            for (let j = 0; j < this.height; j++) {
                let x = startx + i;
                let y = starty + j;

                this.addVerticle(x, y, z);
            }
        }

        // Генерация индексов для треугольников
        this.generateIndices();
    }

    addVerticle(x, y, z) {
        let nx = x * 0.8 / this.width;
        let ny = y * 0.8 / this.height;

        if (nx > this.xmax) {
            this.xmax = nx;
        }

        if (ny > this.ymax) {
            this.ymax = ny;
        }
    
        if (nx < this.xmin) {
            this.xmin = nx;
        }

        if (ny < this.ymin) {
            this.ymin = ny;
        }

        this.verticles.push({
            x: nx,
            y: ny,
            z: z
        });
    }

    generateIndices() {
        for (let i = 0; i < this.width - 1; i++) {
            for (let j = 0; j < this.height - 1; j++) {
                const base = i * this.height + j;
                // Два треугольника на ячейку
                this.indices.push(base);           // A
                this.indices.push(base + 1);       // B
                this.indices.push(base + this.height); // C
                this.indices.push(base + 1);       // B
                this.indices.push(base + this.height + 1); // D
                this.indices.push(base + this.height); // C
            }
        }
    }
}
