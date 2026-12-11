
/* ============================================
   PIANO - INTERFAZ Y CONTROL DE NOTAS
   El audio lo genera el sintetizador externo
============================================ */

const pianoKeys = document.querySelectorAll(
    ".piano-keys .key"
);

const volumeSlider = document.querySelector(
    ".volume-slider input"
);

const keysCheckbox = document.querySelector(
    ".keys-checkbox input"
);


// ============================================
// RELACIÓN DE TECLAS Y NOTAS MIDI
// ============================================

// Las 17 teclas representan C4 hasta E5.
const keyToMidi = new Map();

pianoKeys.forEach((key, index) => {

    keyToMidi.set(
        key.dataset.key,
        60 + index
    );

});


// ============================================
// COMUNICACIÓN CON index.html
// ============================================

const sendToMain = (message) => {

    window.parent.postMessage(
        message,
        window.location.origin
    );

};


// ============================================
// CONTROL DE NOTAS
// ============================================

const pressedKeys = new Set();
const pointerNotes = new Map();


// Presionar una nota
const noteOn = (keyCode) => {

    if (!keyToMidi.has(keyCode)) return;

    if (pressedKeys.has(keyCode)) return;

    pressedKeys.add(keyCode);

    const midi = keyToMidi.get(keyCode);

    sendToMain({
        type: "note-on",
        midi: midi,
        velocity: 1
    });

    const clickedKey = document.querySelector(
        `[data-key="${keyCode}"]`
    );

    if (clickedKey) {
        clickedKey.classList.add("active");
    }

};


// Soltar una nota
const noteOff = (keyCode) => {

    if (!pressedKeys.has(keyCode)) return;

    pressedKeys.delete(keyCode);

    const midi = keyToMidi.get(keyCode);

    sendToMain({
        type: "note-off",
        midi: midi
    });

    const clickedKey = document.querySelector(
        `[data-key="${keyCode}"]`
    );

    if (clickedKey) {
        clickedKey.classList.remove("active");
    }

};


// ============================================
// REPRODUCCIÓN CON RATÓN O PANTALLA TÁCTIL
// ============================================

pianoKeys.forEach(key => {

    const keyCode = key.dataset.key;

    key.addEventListener("pointerdown", event => {

        event.preventDefault();

        if (pointerNotes.has(event.pointerId)) return;

        pointerNotes.set(event.pointerId, keyCode);

        noteOn(keyCode);

    });

});


// Liberar la nota al soltar el puntero
const releasePointer = (event) => {

    const keyCode = pointerNotes.get(event.pointerId);

    if (!keyCode) return;

    pointerNotes.delete(event.pointerId);

    noteOff(keyCode);

};

document.addEventListener("pointerup", releasePointer);

document.addEventListener("pointercancel", releasePointer);


// ============================================
// REPRODUCCIÓN CON TECLADO FÍSICO
// ============================================

document.addEventListener("keydown", event => {

    if (event.repeat) return;

    const keyCode = event.key.toLowerCase();

    if (keyToMidi.has(keyCode)) {

        event.preventDefault();

        noteOn(keyCode);

    }

});


document.addEventListener("keyup", event => {

    const keyCode = event.key.toLowerCase();

    if (keyToMidi.has(keyCode)) {

        noteOff(keyCode);

    }

});


// ============================================
// LIBERAR NOTAS AL PERDER EL FOCO
// ============================================

window.addEventListener("blur", () => {

    [...pressedKeys].forEach(keyCode => {
        noteOff(keyCode);
    });

    pointerNotes.clear();

});


// ============================================
// CONTROL DE VOLUMEN
// ============================================

const handleVolume = (event) => {

    sendToMain({
        type: "volume",
        value: Number(event.target.value)
    });

};

volumeSlider.addEventListener("input", handleVolume);


// ============================================
// MOSTRAR U OCULTAR LAS LETRAS
// ============================================

const showHideKeys = () => {

    pianoKeys.forEach(key => {
        key.classList.toggle("hide");
    });

};

keysCheckbox.addEventListener("change", showHideKeys);


// ============================================
// AVISAR AL SINTETIZADOR QUE EL PIANO EXISTE
// ============================================

console.log(
    "Piano cargado. Esperando conexión con el sintetizador."
);
