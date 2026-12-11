
/* ============================================
   SINTETIZADOR ADITIVO
   Web Audio API
   Comunicación con el piano mediante postMessage
============================================ */

class AdditiveSynth {

    constructor() {
        this.audioContext = null;
        this.masterGain = null;
        this.voices = new Map();

        this.parameters = {
            harmonics: 8,
            harmonicFalloff: 1,
            waveform: "sine",
            detune: 0,

            attack: 0.05,
            decay: 0.3,
            sustain: 0.7,
            release: 0.5,

            masterVolume: 0.5,

            lfo1: {
                enabled: true,
                wave: "sine",
                rate: 5,
                depth: 0.3,
                target: "pitch"
            },

            lfo2: {
                enabled: false,
                wave: "sine",
                rate: 2,
                depth: 0.3,
                target: "amplitude"
            }
        };
    }

    // Inicializar el motor de audio
    async start() {

        if (!this.audioContext) {

            this.audioContext = new (
                window.AudioContext ||
                window.webkitAudioContext
            )();

            this.masterGain =
                this.audioContext.createGain();

            this.masterGain.gain.value =
                this.parameters.masterVolume;

            this.masterGain.connect(
                this.audioContext.destination
            );
        }

        if (this.audioContext.state !== "running") {
            await this.audioContext.resume();
        }

        return this.audioContext.state === "running";
    }

    // Actualizar los parámetros del sintetizador
    setParameters(newParameters) {

        Object.assign(this.parameters, newParameters);

        if (this.masterGain && newParameters.masterVolume !== undefined) {

            this.masterGain.gain.setTargetAtTime(
                this.parameters.masterVolume,
                this.audioContext.currentTime,
                0.02
            );
        }

        // Actualizar los LFO de las notas que ya están sonando
        this.voices.forEach(voice => {

            voice.lfos.forEach((lfo, index) => {

                const config = this.parameters[
                    index === 0 ? "lfo1" : "lfo2"
                ];

                this.updateLFO(lfo, config, voice.oscillators);
            });
        });
    }

    // Calcular frecuencia a partir de MIDI
    midiToFrequency(midi) {

        return 440 * Math.pow(
            2,
            (midi - 69) / 12
        );
    }

    // Crear un LFO para una voz
    createLFO(config, oscillators, voiceGain, panner) {

        const context = this.audioContext;

        const oscillator = context.createOscillator();
        const depthGain = context.createGain();

        oscillator.type = config.wave;
        oscillator.frequency.value = config.rate;

        depthGain.gain.value = 0;

        oscillator.connect(depthGain);

        const lfo = {
            oscillator,
            depthGain,
            target: null
        };

        this.connectLFOTarget(
            lfo,
            config,
            oscillators,
            voiceGain,
            panner
        );

        oscillator.start();

        return lfo;
    }

    // Conectar el LFO al destino seleccionado
    connectLFOTarget(lfo, config, oscillators, voiceGain, panner) {

        lfo.depthGain.disconnect();

        const depth = config.enabled ? config.depth : 0;

        if (config.target === "pitch") {

            // Profundidad máxima: 100 cents
            lfo.depthGain.gain.setValueAtTime(
                depth * 100,
                this.audioContext.currentTime
            );

            oscillators.forEach(osc => {
                lfo.depthGain.connect(osc.detune);
            });

        } else if (config.target === "amplitude") {

            // Modulación de amplitud
            lfo.depthGain.gain.setValueAtTime(
                depth * 0.5,
                this.audioContext.currentTime
            );

            lfo.depthGain.connect(voiceGain.gain);

        } else if (config.target === "pan") {

            // Modulación estéreo
            lfo.depthGain.gain.setValueAtTime(
                depth,
                this.audioContext.currentTime
            );

            lfo.depthGain.connect(panner.pan);
        }

        lfo.target = config.target;
    }

    // Actualizar un LFO
    updateLFO(lfo, config, oscillators) {

        const now = this.audioContext.currentTime;

        lfo.oscillator.frequency.setTargetAtTime(
            config.rate,
            now,
            0.02
        );

        lfo.oscillator.type = config.wave;

        // Se necesita acceder a los nodos de la voz
        const voice = [...this.voices.values()].find(v =>
            v.lfos.includes(lfo)
        );

        if (!voice) return;

        this.connectLFOTarget(
            lfo,
            config,
            voice.oscillators,
            voice.gain,
            voice.panner
        );
    }

    // Crear y reproducir una nota MIDI
    noteOn(midi, velocity = 1) {

        if (!this.audioContext ||
            this.audioContext.state !== "running") {
            return;
        }

        // Evitar voces duplicadas
        if (this.voices.has(midi)) {
            this.noteOff(midi);
        }

        const context = this.audioContext;
        const now = context.currentTime;

        const fundamental = this.midiToFrequency(midi);

        const voiceGain = context.createGain();
        const panner = context.createStereoPanner();

        const oscillators = [];

        const harmonicCount = this.parameters.harmonics;
        const falloff = this.parameters.harmonicFalloff;

        // Generación de armónicos
        let normalization = 0;

        for (let n = 1; n <= harmonicCount; n++) {

            normalization += 1 / Math.pow(n, falloff);
        }

        for (let n = 1; n <= harmonicCount; n++) {

            const oscillator = context.createOscillator();
            const harmonicGain = context.createGain();

            oscillator.type = this.parameters.waveform;

            oscillator.frequency.value =
                fundamental * n;

            oscillator.detune.value =
                this.parameters.detune;

            // Amplitud de cada armónico
            const amplitude =
                (1 / Math.pow(n, falloff)) / normalization;

            harmonicGain.gain.value = amplitude;

            oscillator.connect(harmonicGain);
            harmonicGain.connect(voiceGain);

            oscillator.start();

            oscillators.push(oscillator);
        }

        voiceGain.connect(panner);
        panner.connect(this.masterGain);

        // Envolvente ADSR
        const attack = this.parameters.attack;
        const decay = this.parameters.decay;
        const sustain = this.parameters.sustain;

        const peak = Math.max(0.0001, velocity);

        voiceGain.gain.setValueAtTime(0, now);

        voiceGain.gain.linearRampToValueAtTime(
            peak,
            now + attack
        );

        voiceGain.gain.linearRampToValueAtTime(
            peak * sustain,
            now + attack + decay
        );

        // Crear los dos LFO
        const lfo1 = this.createLFO(
            this.parameters.lfo1,
            oscillators,
            voiceGain,
            panner
        );

        const lfo2 = this.createLFO(
            this.parameters.lfo2,
            oscillators,
            voiceGain,
            panner
        );

        const voice = {
            gain: voiceGain,
            oscillators,
            panner,
            lfos: [lfo1, lfo2],
            released: false
        };

        this.voices.set(midi, voice);
    }

    // Liberar una nota
    noteOff(midi) {

        const voice = this.voices.get(midi);

        if (!voice || voice.released) return;

        voice.released = true;

        const context = this.audioContext;
        const now = context.currentTime;

        const release = this.parameters.release;

        const gainParam = voice.gain.gain;

        // Mantener el nivel actual de la envolvente
        if (typeof gainParam.cancelAndHoldAtTime === "function") {
            gainParam.cancelAndHoldAtTime(now);
        } else {
            const currentValue = gainParam.value;

            gainParam.cancelScheduledValues(now);
            gainParam.setValueAtTime(currentValue, now);
        }

        gainParam.linearRampToValueAtTime(
            0,
            now + release
        );

        // Detener todos los osciladores después del release
        voice.oscillators.forEach(osc => {
            osc.stop(now + release + 0.05);
        });

        voice.lfos.forEach(lfo => {
            lfo.oscillator.stop(now + release + 0.05);
        });

        setTimeout(() => {

            if (this.voices.get(midi) === voice) {
                this.voices.delete(midi);
            }

        }, (release + 0.15) * 1000);
    }

    // Liberar todas las notas
    stopAll() {

        [...this.voices.keys()].forEach(midi => {
            this.noteOff(midi);
        });
    }

}


// ============================================
// INTERFAZ Y CONTROLES
// ============================================

const synth = new AdditiveSynth();

const getValue = id => {
    const element = document.getElementById(id);
    return element ? element.value : null;
};

const getChecked = id => {
    const element = document.getElementById(id);
    return element ? element.checked : false;
};

function readParameters() {

    return {

        harmonics: Number(getValue("harmonics")),

        harmonicFalloff: Number(
            getValue("harmonicFalloff")
        ),

        waveform: getValue("waveform"),

        detune: Number(getValue("detune")),

        attack: Number(getValue("attack")),
        decay: Number(getValue("decay")),
        sustain: Number(getValue("sustain")),
        release: Number(getValue("release")),

        masterVolume: Number(getValue("masterVolume")),

        lfo1: {
            enabled: getChecked("lfo1Enabled"),
            wave: getValue("lfo1Wave"),
            rate: Number(getValue("lfo1Rate")),
            depth: Number(getValue("lfo1Depth")),
            target: getValue("lfo1Target")
        },

        lfo2: {
            enabled: getChecked("lfo2Enabled"),
            wave: getValue("lfo2Wave"),
            rate: Number(getValue("lfo2Rate")),
            depth: Number(getValue("lfo2Depth")),
            target: getValue("lfo2Target")
        }
    };
}


// Actualizar parámetros
function updateSynth() {

    synth.setParameters(readParameters());
}


// Actualizar valores visibles
function updateOutput(inputId, outputId, suffix = "") {

    const input = document.getElementById(inputId);
    const output = document.getElementById(outputId);

    if (!input || !output) return;

    const update = () => {

        const value = Number(input.value);

        output.textContent =
            value.toFixed(2) + suffix;
    };

    input.addEventListener("input", update);
    update();
}


// Asociar todos los controles
const controlIds = [

    "harmonics",
    "harmonicFalloff",
    "waveform",
    "detune",

    "attack",
    "decay",
    "sustain",
    "release",

    "lfo1Enabled",
    "lfo1Wave",
    "lfo1Rate",
    "lfo1Depth",
    "lfo1Target",

    "lfo2Enabled",
    "lfo2Wave",
    "lfo2Rate",
    "lfo2Depth",
    "lfo2Target",

    "masterVolume"
];

controlIds.forEach(id => {

    const element = document.getElementById(id);

    if (element) {
        element.addEventListener("input", updateSynth);
        element.addEventListener("change", updateSynth);
    }
});


// Mostrar los valores de los controles
updateOutput("harmonics", "harmonicsValue");
updateOutput("harmonicFalloff", "harmonicFalloffValue");
updateOutput("detune", "detuneValue", " cents");

updateOutput("attack", "attackValue", " s");
updateOutput("decay", "decayValue", " s");
updateOutput("sustain", "sustainValue");
updateOutput("release", "releaseValue", " s");

updateOutput("lfo1Rate", "lfo1RateValue", " Hz");
updateOutput("lfo1Depth", "lfo1DepthValue");

updateOutput("lfo2Rate", "lfo2RateValue", " Hz");
updateOutput("lfo2Depth", "lfo2DepthValue");

updateOutput("masterVolume", "masterVolumeValue");


// Activar audio mediante un clic del usuario
const audioStartButton =
    document.getElementById("audioStart");

const audioStatus =
    document.getElementById("audioStatus");

audioStartButton.addEventListener("click", async () => {

    try {

        await synth.start();

        updateSynth();

        audioStatus.textContent =
            "Audio activado correctamente";

        audioStartButton.textContent =
            "Audio activado";

        audioStartButton.disabled = true;

        window.parent.postMessage(
            { type: "synth-ready" },
            window.location.origin
        );

    } catch (error) {

        console.error("Error de audio:", error);

        audioStatus.textContent =
            "No se pudo activar el audio";
    }
});


// ============================================
// COMUNICACIÓN CON EL PIANO
// ============================================

window.addEventListener("message", async event => {

    // Aceptar mensajes únicamente del piano padre
    if (event.source !== window.parent) return;

    const message = event.data;

    if (!message || typeof message !== "object") return;

    if (message.type === "note-on") {

        if (synth.audioContext &&
            synth.audioContext.state === "running") {

            synth.noteOn(
                Number(message.midi),
                Number(message.velocity ?? 1)
            );
        }

    } else if (message.type === "note-off") {

        synth.noteOff(Number(message.midi));

    } else if (message.type === "stop-all") {

        synth.stopAll();

    } else if (message.type === "volume") {

        synth.setParameters({
            masterVolume: Number(message.value)
        });
    }
});


// Aplicar los parámetros iniciales
updateSynth();
