
/* ============================================
   CONTROL PRINCIPAL DE LA APLICACIÓN
============================================ */

// ============================================
// REFERENCIAS A LOS MÓDULOS
// ============================================

const pianoFrame = document.getElementById("pianoFrame");
const synthFrame = document.getElementById("synthFrame");

const navbarButtons = document.querySelectorAll(
    ".navbar-button"
);

const moduleViews = document.querySelectorAll(
    ".module-view"
);


// ============================================
// NAVEGACIÓN ENTRE PESTAÑAS
// ============================================

navbarButtons.forEach(button => {

    button.addEventListener("click", () => {

        const targetId = button.dataset.target;

        // Desactivar todos los botones
        navbarButtons.forEach(item => {
            item.classList.remove("active");
        });

        // Ocultar todas las vistas
        moduleViews.forEach(view => {
            view.hidden = true;
            view.classList.remove("active");
        });

        // Activar el botón seleccionado
        button.classList.add("active");

        // Mostrar el módulo seleccionado
        const targetView = document.getElementById(targetId);

        targetView.hidden = false;
        targetView.classList.add("active");

    });

});


// ============================================
// COMUNICACIÓN ENTRE PIANO Y SINTETIZADOR
// ============================================

window.addEventListener("message", event => {

    // Ambos módulos deben pertenecer al mismo origen
    if (event.origin !== window.location.origin) return;

    const message = event.data;

    if (!message || typeof message !== "object") return;


    // Mensajes provenientes del piano
    if (event.source === pianoFrame.contentWindow) {

        const allowedTypes = [
            "note-on",
            "note-off",
            "volume",
            "stop-all"
        ];

        if (!allowedTypes.includes(message.type)) return;

        // Reenviar el mensaje al sintetizador
        if (synthFrame.contentWindow) {

            synthFrame.contentWindow.postMessage(
                message,
                window.location.origin
            );

        }

    }


    // Mensajes provenientes del sintetizador
    if (event.source === synthFrame.contentWindow) {

        if (message.type === "synth-ready") {

            console.log(
                "El sintetizador está preparado para reproducir audio."
            );

        }

    }

});
