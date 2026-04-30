// ==UserScript==
// @name         Modulr - Ecriture d email par prise de note vocale
// @namespace    https://github.com/BiggerThanTheMall/classer_mail_fiche_recentes
// @version      3.1.1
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

        // Style calqué sur le champ "Sujet"
        wrapper.style.cssText = `
            background: #fff;
            border: 1px solid #ccc;
            padding: 5px 10px;
            margin-bottom: 10px;
            border-radius: 4px;
            display: flex;
            align-items: center;
            gap: 12px;
            font-family: Arial, sans-serif;
            box-sizing: border-box;
            width: 100%;
            height: 40px;
            box-shadow: inset 0 1px 1px rgba(0,0,0,.075);
        `;

        wrapper.innerHTML = `
            <button type="button" id="v-start" style="background:#28a745; color:white; border:none; padding:4px 10px; border-radius:3px; cursor:pointer; font-weight:bold; font-size:12px;">🎤 DICTÉE</button>
            <button type="button" id="v-stop" style="display:none; background:#dc3545; color:white; border:none; padding:4px 10px; border-radius:3px; cursor:pointer; font-weight:bold; font-size:12px;">🛑 STOP</button>
            <div id="v-preview" style="color:#333; font-size:13px; flex-grow:1; overflow:hidden; white-space:nowrap; text-overflow:ellipsis;">
                <span style="color:#999;">En attente...</span>
            </div>
        `;

        target.parentNode.insertBefore(wrapper, target);

        const SpeechRecognition = window.webkitSpeechRecognition || window.SpeechRecognition;
        if (!SpeechRecognition) return;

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
            stopBtn.style.display = 'inline-block';
            preview.innerHTML = "<i>Initialisation...</i>";
        };

        stopBtn.onclick = (e) => {
            e.preventDefault();
            recognition.stop();
            startBtn.style.display = 'inline-block';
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
                    preview.innerHTML = `<span style="color:#28a745;">✔ ${transcript}</span>`;
                } else {
                    interimTranscript = transcript;
                    preview.innerHTML = `<span style="color:#666;">En cours : ${interimTranscript}</span>`;
                }
            }
        };

        recognition.onstart = () => {
             preview.innerHTML = "<span style='color:red;'>ÉCOUTE ACTIVE...</span>";
        };

        recognition.onerror = () => stopBtn.click();
    }

    const observer = new MutationObserver(() => injectInterface());
    observer.observe(document.body, { childList: true, subtree: true });

})();
