if (!navigator.gpu) throw new Error("WebGPU is not supported");

async function init() {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    const device = await adapter.requestDevice();

    const canvas = document.querySelector("#canvas");
    const context = canvas.getContext("webgpu");

    // Настройка контекста
    context.configure({
        device: device,
        format: navigator.gpu.getPreferredCanvasFormat()
    });

    let v = new Verticles(30, 30);
    let verticles = [];    

    v.verticles.forEach(ver => {
        let R = Math.random();
        let G = Math.random();
        let B = Math.random();

        verticles.push(ver.x);        
        verticles.push(ver.y);
        verticles.push(ver.z);

        verticles.push(R);
        verticles.push(G);
        verticles.push(B);
    });

    verticles = new Float32Array(verticles);
 

    // Создание буфера вершин
    const vertexBuffer = device.createBuffer({
        size: verticles.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        mappedAtCreation: true
    });
    new Float32Array(vertexBuffer.getMappedRange()).set(verticles);
    vertexBuffer.unmap();

    // Создание индексного буфера
    const indicesTyped = new Uint32Array(v.indices); 
    const indexBuffer = device.createBuffer({
        size: indicesTyped.byteLength, 
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
        mappedAtCreation: true
    });
    new Uint32Array(indexBuffer.getMappedRange()).set(indicesTyped); 
    indexBuffer.unmap();

    // Шейдеры

    const fragmentShaderCode = `
        @group(0) @binding(0) var<uniform> time: f32;

        struct FragmentInput {
            @location(0) @interpolate(flat) in_color: vec3f
        }

        @fragment
        fn main(input: FragmentInput) -> @location(0) vec4f {
            return vec4f(input.in_color, 1.0);
        }`;

    const vertexShaderCode = `
    struct VertexInput {
        @location(0) position: vec3f,
        @location(1) @interpolate(flat) color: vec3f
    }

    struct VertexOutput {
        @builtin(position) clip_position: vec4f,
        @location(0) @interpolate(flat) out_color: vec3f
    }

    struct Uniforms {
        time: f32,
        width: f32,
        height: f32,
        xmax: f32,
        ymax: f32,
        xmin: f32,
        ymin: f32,
        gravityEnabled: f32 
    };

    @group(0) @binding(0) var<uniform> uniforms: Uniforms;

    @vertex
    fn main(input: VertexInput) -> VertexOutput {
        var output: VertexOutput;

        // Координаты вершины
        let pos = input.position.xy;

        // Центр ткани
        let center = vec2f(0.0, 0.0);

        // Параметры анимации
        let amplitudeY = 0.03;  
        let amplitudeZ = 0.03;
        let freqY = 7.0;
        let freqZ = 4.0;
        let speedY = 2.0;
        let speedZ = 2.0;

        // Определение углов (с учётом погрешности)
        let epsilon = 0.001;
        let isCorner = 
            ((abs(pos.x - uniforms.xmin) < epsilon) && (abs(pos.y - uniforms.ymin) < epsilon)) ||
            ((abs(pos.x - uniforms.xmax) < epsilon) && (abs(pos.y - uniforms.ymin) < epsilon)) ||
            ((abs(pos.x - uniforms.xmin) < epsilon) && (abs(pos.y - uniforms.ymax) < epsilon)) ||
            ((abs(pos.x - uniforms.xmax) < epsilon) && (abs(pos.y - uniforms.ymax) < epsilon));

        if (isCorner) {
            let newPosition = vec3f(pos.x, pos.y, input.position.z); 
            output.clip_position = vec4f(newPosition, 1.0);
            output.out_color = input.color;
            return output;
        }

        // Расстояние до центра
        let distFromCenter = length(pos - center);
        // Нормализация расстояния (0 в центре, 1 на краю)
        let maxDist = sqrt(
            pow(uniforms.width / 2.0, 2.0) + 
            pow(uniforms.height / 2.0, 2.0)
        );        
        
        let normalizedDistance = distFromCenter / maxDist;

        // Сильное экспоненциальное затухание (показатель степени увеличен до 30)
        let attenuationFactor = exp(-5000.0 * normalizedDistance * normalizedDistance);

        // Расчёт смещения с затуханием
        var deltaY = amplitudeY * sin(uniforms.time * speedY - distFromCenter * freqY) * attenuationFactor;
        var deltaZ = amplitudeZ * sin(uniforms.time * speedZ - distFromCenter * freqZ) * attenuationFactor;
        
        // Гравитация (если включена)
        if (uniforms.gravityEnabled > 0.5) {
            deltaY -= 0.001 * uniforms.time; 
        }

        // Новая позиция
        let newPosition = vec3f(
            pos.x,
            pos.y + deltaY,
            input.position.z + deltaZ
        );

        output.clip_position = vec4f(newPosition, 1.0);
        output.out_color = input.color;
        return output;
    }`;

    const uniformsBuffer = device.createBuffer({
        size: 8 * 4, // time, width, height, xmax, ymax, xmin, ymin, gravityEnabled
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });

    const bindGroupLayout = device.createBindGroupLayout({
        entries: [{
            binding: 0,
            visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, // ✅ Добавлен VERTEX
            buffer: {
                type: "uniform"
            }
        }]
    });


    const pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [bindGroupLayout]
    });

    const renderPipeline = device.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
            module: device.createShaderModule({ code: vertexShaderCode }),
            entryPoint: 'main',
            buffers: [{
                arrayStride: 6 * Float32Array.BYTES_PER_ELEMENT,
                attributes: [
                    {
                        shaderLocation: 0,
                        offset: 0,
                        format: "float32x3"
                    },
                    {
                        shaderLocation: 1,
                        offset: 3 * Float32Array.BYTES_PER_ELEMENT,
                        format: "float32x3"
                    }
                ]
            }]
        },
        fragment: {
            module: device.createShaderModule({ code: fragmentShaderCode }),
            entryPoint: 'main',
            targets: [
                { format: navigator.gpu.getPreferredCanvasFormat() }
            ]
        },
        primitive: {
            topology: 'triangle-list',
            cullMode: 'none',           // Отключаем отсечение задних граней
            frontFace: 'ccw'            // Используем CCW как переднюю грань
        }
    });


    // Создание бинд-группы
    const bindGroup = device.createBindGroup({
        layout: bindGroupLayout,
        entries: [{
            binding: 0,
            resource: { buffer: uniformsBuffer }
        }]
    });

    async function renderFrame(timestamp) {    
        // Обработка чекбокса
        const gravityCheckbox = document.getElementById('gravityCheckbox');

        // Обновление времени в буфере
        const time = timestamp / 1000;
        let array = new Float32Array([
            time, v.width, v.height, v.xmax, v.ymax, v.xmin, v.ymin, gravityCheckbox.checked ? 1.0 : 0.0
        ]);

        device.queue.writeBuffer(uniformsBuffer, 0, array);

        const encoder = device.createCommandEncoder();
        const passEncoder = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
                    loadOp: 'clear',
                    storeOp: 'store'
                }
            ]
        });

        passEncoder.setPipeline(renderPipeline);
        passEncoder.setVertexBuffer(0, vertexBuffer);
        passEncoder.setIndexBuffer(indexBuffer, "uint32"); 
        passEncoder.setBindGroup(0, bindGroup);

        passEncoder.drawIndexed(v.indices.length, 1, 0, 0, 0); 

        passEncoder.end();
        device.queue.submit([encoder.finish()]);
        requestAnimationFrame(renderFrame);
    }

    requestAnimationFrame(renderFrame);
}

// Запуск инициализации
init().catch(error => {
    console.error('Ошибка инициализации WebGPU:', error);
});
