// ==UserScript==
// @name         Modulr - Ecriture d email par prise de note vocale
// @namespace    https://github.com/BiggerThanTheMall/classer_mail_fiche_recentes
// @version      3.1.2
// @description  Permet de parler oralement pour ecrire un email.
// @author       BiggerThanTheMall
// @match        https://courtage.modulr.fr/fr/scripts/documents/documents_send.php*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/BiggerThanTheMall/ecriture_mail_reconnaissance_vocale/main/micro_mail_vocal.user.js
// @downloadURL  https://raw.githubusercontent.com/BiggerThanTheMall/ecriture_mail_reconnaissance_vocale/main/micro_mail_vocal.user.js
// ==/UserScript==

(function() {
    'use strict';

    // Fonction robuste pour écrire dans TinyMCE
    function insertIntoEditor(text) {
        const iframe = document.getElementById('sent_email_editor_ifr');
        if (!iframe) return;

        // On essaie de passer par l'API TinyMCE si elle est accessible
        if (window.tinyMCE && window.tinyMCE.get('sent_email_editor')) {
            window.tinyMCE.get('sent_email_editor').insertContent(text + ' ');
        } else {
            // Méthode de secours manuelle si l'API est bloquée
            const doc = iframe.contentDocument || iframe.contentWindow.document;
            const editorBody = doc.getElementById('tinymce');
            if (editorBody) {
                const p = doc.createElement('span');
                p.textContent = text + ' ';
                editorBody.appendChild(p);

                // On force l'événement pour que le système Modulr enregistre le changement
                editorBody.dispatchEvent(new Event('input', { bubbles: true }));
                editorBody.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    }

    function injectInterface() {
        const target = document.querySelector('.tox-tinymce');
        if (!target || document.getElementById('vocal-mail-wrapper')) return;

        const wrapper = document.createElement('div');
        wrapper.id = 'vocal-mail-wrapper';

        wrapper.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;max-width:100%;font-family:inherit';
        wrapper.innerHTML = `
            <button type="button" class="ui_button" id="v-start"><span class="fa fa-microphone" aria-hidden="true"></span>Dictée</button>
            <button type="button" class="ui_button" id="v-stop" style="display:none"><span class="fa fa-stop" aria-hidden="true"></span>Arrêter</button>
            <div id="v-preview" role="status" style="color:var(--mdr-color-text-muted,#56616e);font-size:12px;flex:1 1 120px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Prêt pour la dictée</div>
        `;

        target.parentNode.insertBefore(wrapper, target);

        const SpeechRecognition = window.webkitSpeechRecognition || window.SpeechRecognition;
        if (!SpeechRecognition) {
            wrapper.querySelector('#v-start').disabled = true;
            wrapper.querySelector('#v-preview').textContent = 'Dictée indisponible sur ce navigateur';
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = 'fr-FR';
        recognition.continuous = true;
        recognition.interimResults = true;

        const startBtn = document.getElementById('v-start');
        const stopBtn = document.getElementById('v-stop');
        const preview = document.getElementById('v-preview');

        startBtn.onclick = (e) => {
            e.preventDefault();
            recognition.start();
            startBtn.style.display = 'none';
            stopBtn.style.display = '';
            preview.innerHTML = "<i>Initialisation...</i>";
        };

        stopBtn.onclick = (e) => {
            e.preventDefault();
            recognition.stop();
            startBtn.style.display = '';
            stopBtn.style.display = 'none';
            preview.innerHTML = "<span style='color:#28a745;'>Prêt.</span>";
        };

        recognition.onresult = (event) => {
            let interimTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                const transcript = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    // C'est ici qu'on insère le texte final dans l'éditeur
                    insertIntoEditor(transcript);
                    preview.textContent = '✓ ' + transcript;
                } else {
                    interimTranscript = transcript;
                    preview.textContent = interimTranscript;
                }
            }
        };

        recognition.onstart = () => {
             preview.innerHTML = "<span style='color:red;'>ÉCOUTE ACTIVE...</span>";
        };

        recognition.onend = () => {
            startBtn.style.display = '';
            stopBtn.style.display = 'none';
            preview.textContent = 'Dictée terminée';
        };
        recognition.onerror = () => {
            startBtn.style.display = '';
            stopBtn.style.display = 'none';
            preview.textContent = 'Dictée interrompue';
        };
    }

    injectInterface();
    const observer = new MutationObserver(() => injectInterface());
    observer.observe(document.body, { childList: true, subtree: true });

})();
