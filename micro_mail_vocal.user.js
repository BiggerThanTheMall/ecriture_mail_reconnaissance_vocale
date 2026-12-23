// ==UserScript==
// @name         Modulr - Ecriture d email par prise de note vocale
// @namespace    https://github.com/BiggerThanTheMall/classer_mail_fiche_recentes
// @version      3.2.0
// @description  Dictée dans le corps du mail avec aperçu, insertion en texte et arrêt à la fermeture de l’éditeur.
// @author       BiggerThanTheMall
// @match        https://courtage.modulr.fr/fr/scripts/documents/documents_send.php*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/BiggerThanTheMall/ecriture_mail_reconnaissance_vocale/main/micro_mail_vocal.user.js
// @downloadURL  https://raw.githubusercontent.com/BiggerThanTheMall/ecriture_mail_reconnaissance_vocale/main/micro_mail_vocal.user.js
// ==/UserScript==

(function() {
    'use strict';
    const VERSION='3.2.0';

    // Même barre compacte pour les notes, les tâches et le message TinyMCE.
    function voiceBar(kind) {
        const mail=kind==='mail';
        const shell=document.createElement('div');
        shell.className='ltoa-speech-bar'+(mail?'':' ltoa-voice');
        if(mail)shell.id='vocal-mail-wrapper';
        shell.dataset.kind=kind;
        shell.dataset.version=VERSION;
        shell.setAttribute('role','group');
        shell.setAttribute('aria-label','Dictée · '+kind);
        if (!document.getElementById('ltoa-speech-theme-v3')) {
            const style=document.createElement('style');
            style.id='ltoa-speech-theme-v3';
            style.textContent=
                '.ltoa-speech-bar{display:flex;align-items:center;gap:6px;max-width:100%;margin:5px 0 8px;flex-wrap:wrap;font-family:inherit;line-height:1.35;box-sizing:border-box}'+
                '.ltoa-speech-bar .ui_button{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;gap:6px;height:32px;min-height:32px;min-width:32px;margin:0;padding:0 11px;font:inherit;font-weight:500;font-size:13px;border:1px solid var(--mdr-color-border,#d2dae0);border-radius:var(--mdr-radius-sm,6px);color:var(--mdr-color-text,#131f2e);background:var(--mdr-color-surface,#fff);cursor:pointer}'+
                '.ltoa-speech-bar .ui_button[data-action=start]{background:var(--mdr-color-primary,#5f788a);border-color:transparent;color:#fff}'+
                '.ltoa-speech-bar .ui_button[data-action=stop]{background:#a7323f;border-color:#a7323f;color:#fff}'+
                '.ltoa-speech-bar .ui_button[data-action=settings]{padding:0 7px;background:transparent;color:var(--mdr-color-text-muted,#526677);border-color:transparent}'+
                '.ltoa-speech-bar .ui_button[data-action=settings]:hover{background:var(--mdr-color-surface-page,#eef2f5)}'+
                '.ltoa-speech-bar .ui_button:is(:hover,:focus-visible):not(:disabled){filter:brightness(.94)}'+
                '.ltoa-speech-bar .ui_button:focus-visible{outline:2px solid #547a94;outline-offset:2px}'+
                '.ltoa-speech-bar .ui_button:disabled{opacity:.55;cursor:default}'+
                '.ltoa-speech-bar svg{pointer-events:none;flex:none}'+
                '.ltoa-speech-bar [role=status]{min-width:0;max-width:100%;flex:1 1 124px;font-size:12px;line-height:1.45;margin-inline:3px;overflow-wrap:anywhere;color:var(--mdr-color-text-muted,#526575)}'+
                '.ltoa-speech-bar[data-busy=true] [role=status]{color:var(--mdr-color-text,#26384d)}'+
                '.ltoa-speech-bar [hidden]{display:none!important}';
            document.head.append(style);
        }
        const paths={
            start:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3 M9 22h6',
            stop:'M5 5h14v14H5z',
            clean:'M4 20 14 10l-2-2L2 18l2 2z M9 11l2 2 M17 2v6 M14 5h6 M18 14v6 M15 17h6 M5 3v4 M3 5h4',
            settings:'M3 6h4 M11 6h10 M3 12h10 M17 12h4 M3 18h4 M11 18h10 M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M7 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
            undo:'M9 5 4 10l5 5 M4 10h10a6 6 0 0 1 6 6v3'
        };
        function control(action,label,title) {
            const b=document.createElement('button');
            b.className='ui_button';
            b.type='button';
            b.dataset.action=action;
            if(mail)b.id='v-'+action;
            b.title=title || label;
            if(!label)b.setAttribute('aria-label',b.title);
            b.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[action]+'"/></svg>';
            if(label)b.append(label);
            shell.append(b);
            return b;
        }
        const start=control('start','Dicter','Dicter en français');
        const stop=control('stop','Arrêter','Terminer la dictée');
        stop.hidden=true;
        const clean=control('clean','Reformuler','Reformuler le texte avec Gemini');
        clean.hidden=true;
        const settings=mail?null:control('settings','','Réglages de la reformulation');
        const undo=mail?null:control('undo','Rétablir','Rétablir le texte avant reformulation');
        if(undo)undo.hidden=true;
        const info=document.createElement('span');
        if(mail)info.id='v-preview';
        info.setAttribute('role','status');
        info.setAttribute('aria-live','polite');
        shell.append(info);
        return {wrapper:shell,start,stop,clean,settings,undo,info};
    }
    const Speech=window.SpeechRecognition || window.webkitSpeechRecognition;
    function speechSession(bar, valid, writeText) {
        const {wrapper,start,stop,info}=bar;
        let session=null;
        function state() {
            const busy=!!session || !!bar.pending;
            wrapper.dataset.busy=String(busy);
            start.hidden=!!session;
            stop.hidden=!session;
            start.disabled=!Speech || !!bar.pending;
            if(bar.clean)bar.clean.disabled=busy;
            bar.syncCorrector?.();
            if(bar.settings)bar.settings.disabled=busy;
            if(bar.undo)bar.undo.disabled=busy;
        }
        function end(message='',abort=true) {
            const old=session;session=null;
            if(abort && old)try{old.abort();}catch{}
            info.textContent=message;
            state();
            if(old)bar.onended?.();
        }
        state();
        if (!Speech) {
            start.title='Dictée indisponible sur ce navigateur';
            info.textContent=start.title;
        }
        start.onclick=()=>{
            if(!Speech || session || bar.pending || !valid())return;
            bar.beforeStart?.();
            try {
                const current=session=new Speech();
                let finalThrough=0;
                current.lang='fr-FR';
                current.continuous=true;
                current.interimResults=true;
                current.onstart=()=>{if(current===session)info.textContent='Écoute en cours…';};
                current.onresult=e=>{
                    if (current!==session || !valid())return;
                    const preview=[];
                    for (let i=Math.max(e.resultIndex||0,finalThrough);i<e.results.length;i++) {
                        const chunk=e.results[i];
                        const text=chunk[0]?.transcript?.trim();
                        if (!chunk.isFinal) { if(text)preview.push(text);continue; }
                        finalThrough=i+1;
                        if(!text)continue;
                        try{
                            if(!valid() || writeText(text)===false)return end('Insertion impossible. Vérifiez le champ.');
                        }catch{return end('Insertion impossible. Vérifiez le champ.');}
                    }
                    info.textContent=preview.join(' ') || 'Écoute en cours…';
                };
                current.onerror=e=>{
                    if (current!==session)return;
                    end(e?.error==='not-allowed'?'Accès au micro refusé. Vérifiez les autorisations du site.':
                        e?.error==='no-speech'?'Aucune parole détectée.':'Dictée interrompue. Vérifiez le microphone.',false);
                };
                current.onend=()=>{if(current===session)end('Dictée terminée',false);};
                state();info.textContent='Démarrage…';
                current.start();
            } catch {end('Microphone indisponible');}
        };
        stop.onclick=()=>{try{session?.stop();}catch{end('Dictée terminée');}};
        return {state,end,running:()=>!!session};
    }


    let current=null;
    const frameIn=host=>host?.querySelector('iframe#sent_email_editor_ifr');
    function mount(host){
        const bar=voiceBar('mail');
        const {wrapper,info,start}=bar;
        host.before(wrapper);
        let frame=null,doc=null;
        const valid=()=>host.isConnected && wrapper.isConnected && frame?.isConnected && frame===frameIn(host) &&
            frame.contentDocument===doc && !!doc?.getElementById('tinymce') &&
            !host.closest('[hidden],.hidden,[aria-hidden="true"]') &&
            host.getClientRects().length>0;
        function write(text) {
            if(!valid())return false;
            const body=doc.getElementById('tinymce');
            if(body.getAttribute('contenteditable')==='false')return false;
            const editor=(window.tinymce || window.tinyMCE)?.get?.('sent_email_editor');
            if(editor?.insertContent && editor.getBody?.()===body){
                const span=document.createElement('span');
                span.textContent=text+' ';
                editor.insertContent(span.innerHTML);
                editor.nodeChanged?.();
                editor.setDirty?.(true);
                editor.fire?.('input');
                return true;
            }
            // Utiliser une plage du message ou son début, jamais la fin de la signature.
            const selection=doc.getSelection?.();
            const saved=selection?.rangeCount ? selection.getRangeAt(0) : null;
            const range=saved && body.contains(saved.commonAncestorContainer) ? saved : doc.createRange();
            if(range!==saved){range.selectNodeContents(body);range.collapse(true);}
            else range.collapse(false);
            const node=doc.createTextNode(text+' ');
            range.insertNode(node);range.setStartAfter(node);range.collapse(true);
            selection?.removeAllRanges();selection?.addRange(range);
            for(const type of ['input','change'])body.dispatchEvent(new Event(type,{bubbles:true}));
            return true;
        }
        const mic=speechSession(bar,valid,write);
        const begin=start.onclick;
        start.onclick=()=>{
            frame=frameIn(host);
            try{doc=frame?.contentDocument;}catch{doc=null;}
            if(!valid()){info.textContent='Éditeur indisponible. Attendez la fin du chargement.';return;}
            begin();
        };
        // Cliquer sur la barre ne doit pas déplacer le point d’insertion de TinyMCE.
        start.onmousedown=bar.stop.onmousedown=e=>e.preventDefault();
        if (Speech)info.textContent='Le texte sera inséré au curseur';
        // Ce raccourci réutilise le correcteur installé, sans second appel à Gemini.
        const corrector=()=>{
            const nodes=document.querySelectorAll('.gemini-correction-btn');
            return nodes.length===1 && host.contains(nodes[0]) ? nodes[0] : null;
        };
        bar.syncCorrector=()=>{
            const btn=corrector();
            if(bar.clean.hidden!==!btn)bar.clean.hidden=!btn;
            const blocked=mic.running() || !btn || !!btn.disabled;
            if(bar.clean.disabled!==blocked)bar.clean.disabled=blocked;
        };
        bar.clean.onclick=()=>{
            const btn=corrector();
            if(!btn || btn.disabled || mic.running() || !wrapper.isConnected || !frameIn(host))return;
            btn.click();bar.syncCorrector();
        };
        bar.syncCorrector();
        current={host,wrapper,mic,valid,syncCorrector:bar.syncCorrector};
    }
    function sync(){
        const area=document.getElementById('sent_email_editor_ifr')?.closest('.tox-tinymce');
        const containers=document.querySelectorAll('.tox-tinymce');
        const host=area || (containers.length===1 && !containers[0].querySelector('iframe') ? containers[0] : null);
        if(current && (current.host!==host || !current.wrapper.isConnected || current.wrapper.parentElement!==host?.parentElement)){
            current.mic.end();current.wrapper.remove();current=null;
        }
        if(current?.mic.running() && !current.valid())current.mic.end('Dictée interrompue');
        current?.syncCorrector();
        if(host && !current && !document.getElementById('vocal-mail-wrapper'))mount(host);
    }
    function cancel(){
        if(current?.mic.running())current.mic.end('Dictée interrompue');
    }
    window.addEventListener?.('pagehide',cancel);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
    document.addEventListener('submit',cancel,true);
    document.addEventListener('load',e=>{if(e.target?.id==='sent_email_editor_ifr')sync();},true);
    new MutationObserver(sync).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','aria-hidden','disabled']});
    sync();
})();
