/*!
 * DocAssist widget — embeddable chat popup.
 * Usage:
 *   <script src="https://YOUR-FRONT/widget.js" data-key="pk_..." data-api="https://YOUR-API" defer></script>
 * Optional attributes: data-title, data-welcome, data-color, data-position (right|left), data-teaser, data-placeholder
 */
(function () {
  'use strict'

  var NOT_FOUND = 'Je ne trouve pas cette information dans les documents.'

  var ICONS = {
    chat: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4V5Z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01" stroke-width="2.6"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
    reset: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    min: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  // Minimal markdown: escape first, then bold / italic / code / lists / citations.
  function format(text, maxCite) {
    var html = esc(text.trim())
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[(\d+)\]/g, function (m, n) {
        return Number(n) <= maxCite ? '<sup class="cite">' + n + '</sup>' : ''
      })
    return html
      .split(/\n{2,}/)
      .map(function (block) {
        var lines = block.split('\n')
        if (lines.every(function (l) { return /^\s*([-*•]|\d+[.)])\s+/.test(l) })) {
          return '<ul>' + lines.map(function (l) { return '<li>' + l.replace(/^\s*([-*•]|\d+[.)])\s+/, '') + '</li>' }).join('') + '</ul>'
        }
        return '<p>' + lines.join('<br>') + '</p>'
      })
      .join('')
  }

  function readableOn(hex) {
    var h = hex.replace('#', '')
    if (h.length === 3) h = h.split('').map(function (c) { return c + c }).join('')
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16)
    return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#1b1a17' : '#ffffff'
  }

  function css(o) {
    var side = o.position === 'left' ? 'left' : 'right'
    var pos = o.inline ? 'absolute' : 'fixed'
    var mono = '"IBM Plex Mono",ui-monospace,Consolas,monospace'
    return (
      ':host{all:initial}' +
      '*{box-sizing:border-box;margin:0;padding:0}' +
      '.da{--c:' + o.color + ';--on:' + readableOn(o.color) + ';--ink:#0c0f1a;--ink2:#4a5060;--ink3:#8a90a0;--line:#e0e3e9;--line2:#c8cdd7;--sunken:#f6f7f9;--lime:#d7ff3b;' +
      'font:14.5px/1.5 Archivo,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}' +
      '.launcher{position:' + pos + ';' + side + ':22px;bottom:22px;width:58px;height:58px;border-radius:6px;border:0;cursor:pointer;background:var(--c);color:var(--on);' +
      'display:grid;place-items:center;box-shadow:0 14px 30px -10px rgba(12,15,26,.5);transition:transform .2s cubic-bezier(.2,.8,.2,1),background .2s;z-index:2147483000}' +
      '.launcher:hover{transform:translateY(-3px)}' +
      '.launcher:focus-visible{outline:2px solid var(--ink);outline-offset:3px}' +
      '.launcher .i{position:absolute;display:grid;place-items:center;transition:opacity .2s,transform .25s}' +
      '.launcher .i-close{opacity:0;transform:scale(.6)}' +
      '.open .launcher{background:var(--ink);color:#fff}' +
      '.open .launcher .i-chat{opacity:0;transform:scale(.6)}.open .launcher .i-close{opacity:1;transform:none}' +
      '.badge{position:absolute;top:-5px;' + (side === 'right' ? 'right' : 'left') + ':-5px;width:13px;height:13px;background:var(--lime);border:2px solid var(--ink);animation:blk 1.4s infinite}' +
      '.open .badge{display:none}' +
      '@keyframes blk{50%{opacity:.25}}' +
      '.teaser{position:' + pos + ';' + side + ':22px;bottom:94px;max-width:270px;background:#fff;border:1px solid var(--ink);border-left:4px solid var(--c);padding:11px 34px 12px 13px;font-size:13.5px;' +
      'box-shadow:0 14px 30px -14px rgba(12,15,26,.4);z-index:2147483000;cursor:pointer;animation:rise .35s cubic-bezier(.2,.8,.2,1) both}' +
      '.teaser b{display:block;font-family:' + mono + ';font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);font-weight:500;margin-bottom:3px}' +
      '.teaser button{position:absolute;top:6px;right:6px;border:0;background:none;color:var(--ink3);cursor:pointer;width:22px;height:22px;font-size:16px;line-height:1}' +
      '.teaser button:hover{background:var(--sunken);color:var(--ink)}' +
      '.open .teaser{display:none}' +
      '.panel{position:' + pos + ';' + side + ':22px;bottom:94px;width:384px;height:min(600px,calc(100% - 116px));max-height:600px;background:#fff;border-radius:6px;overflow:hidden;' +
      'display:flex;flex-direction:column;border:1px solid var(--ink);box-shadow:0 30px 60px -24px rgba(12,15,26,.5);z-index:2147483000;' +
      'opacity:0;transform:translateY(12px);pointer-events:none;visibility:hidden;transition:opacity .2s,transform .25s cubic-bezier(.2,.8,.2,1),visibility 0s .25s}' +
      (o.inline ? '' : '.panel{height:min(600px,calc(100vh - 116px))}') +
      '.open .panel{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .2s,transform .25s cubic-bezier(.2,.8,.2,1)}' +
      '.head{padding:14px 10px 14px 16px;background:var(--c);color:var(--on);display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--ink)}' +
      '.ava{width:36px;height:36px;border-radius:4px;background:var(--ink);color:var(--lime);display:grid;place-items:center;flex:none}' +
      '.ava svg{width:20px;height:20px}' +
      '.ttl{flex:1;min-width:0}.ttl strong{display:block;font-size:15.5px;font-weight:800;font-stretch:115%;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.ttl span{font-family:' + mono + ';font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;opacity:.85;display:flex;align-items:center;gap:6px}' +
      '.ttl span:before{content:"";width:6px;height:6px;background:var(--lime);box-shadow:0 0 0 1px var(--ink)}' +
      '.hbtn{border:0;background:transparent;color:inherit;width:32px;height:32px;border-radius:4px;display:grid;place-items:center;cursor:pointer;opacity:.8}' +
      '.hbtn:hover{background:rgba(127,127,127,.2);opacity:1}' +
      '.body{flex:1;overflow-y:auto;padding:18px 14px 12px;display:flex;flex-direction:column;gap:14px;scroll-behavior:smooth;' +
      'background:linear-gradient(rgba(43,59,255,.05) 1px,transparent 1px) 0 0/22px 22px,linear-gradient(90deg,rgba(43,59,255,.05) 1px,transparent 1px) 0 0/22px 22px,#fff}' +
      '.body::-webkit-scrollbar{width:6px}.body::-webkit-scrollbar-thumb{background:var(--line2)}' +
      '.row{display:flex;animation:rise .25s cubic-bezier(.2,.8,.2,1) both}.row.u{justify-content:flex-end}' +
      '@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
      '.b{max-width:86%;padding:9px 13px;border-radius:4px;word-wrap:break-word;font-size:14.5px}' +
      '.u .b{background:var(--ink);color:#fff;white-space:pre-wrap}' +
      '.a .b{background:#fff;border:1px solid var(--line2);border-left:3px solid var(--c)}' +
      '.a .b p+p,.a .b ul+p,.a .b p+ul{margin-top:8px}.a .b ul{padding-left:18px}.a .b code{background:var(--sunken);padding:0 4px;font-size:13px}' +
      '.a .b strong{background:linear-gradient(transparent 62%,var(--lime) 62%)}' +
      '.cite{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 3px;margin-left:2px;border-radius:2px;background:var(--c);color:var(--on);font:600 10px/1 ' + mono + ';vertical-align:3px}' +
      '.nf{border-left-color:var(--line2)!important;background:var(--sunken)!important;color:var(--ink2)}' +
      '.src{margin-top:10px;padding-top:8px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:2px}' +
      '.src span{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink2);min-width:0}' +
      '.src span em{font-style:normal;font-family:' + mono + ';font-weight:600;color:var(--ink)}' +
      '.src span i{font-style:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}' +
      '.src span small{font-family:' + mono + ';font-size:11px;color:var(--ink3)}' +
      '.welcome{background:#fff;border:1px solid var(--line2);border-left:3px solid var(--c);border-radius:4px;padding:10px 13px;max-width:88%}' +
      '.chips{display:flex;flex-direction:column;align-items:flex-start;gap:6px}' +
      '.chip{border:1px solid var(--ink);background:#fff;color:var(--ink);font:inherit;font-size:13px;padding:6px 11px;border-radius:4px;cursor:pointer;transition:background .15s,color .15s;text-align:left}' +
      '.chip:before{content:"\\2192  "}' +
      '.chip:hover{background:var(--ink);color:#fff}' +
      '.typing{display:inline-flex;gap:3px;padding:12px 14px!important}.typing i{width:6px;height:12px;background:var(--c);animation:bl 1s infinite}' +
      '.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}' +
      '@keyframes bl{0%,100%{opacity:.2}40%{opacity:1}}' +
      '.err{align-self:stretch;font-size:12.5px;color:#9c160f;background:#fdeceb;border-left:3px solid #e0241b;padding:8px 12px}' +
      '.foot{padding:10px 12px 8px;background:#fff;border-top:1px solid var(--line)}' +
      '.box{display:flex;align-items:flex-end;gap:8px;background:#fff;border:1px solid var(--line2);border-radius:4px;padding:5px 5px 5px 12px;transition:border-color .15s,box-shadow .15s}' +
      '.box:focus-within{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}' +
      'textarea{flex:1;border:0;outline:0;resize:none;font:inherit;color:var(--ink);background:transparent;max-height:110px;padding:7px 0;line-height:1.4}' +
      'textarea::placeholder{color:#a6abb8}' +
      '.send{flex:none;width:36px;height:36px;border-radius:4px;border:0;background:var(--c);color:var(--on);display:grid;place-items:center;cursor:pointer;transition:background .15s,opacity .15s}' +
      '.send:hover:not(:disabled){background:var(--ink);color:#fff}.send:disabled{opacity:.3;cursor:not-allowed}' +
      '.brand{display:flex;justify-content:space-between;font-family:' + mono + ';font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink3);padding-top:7px}' +
      '.brand b{color:var(--ink);font-weight:600}' +
      (o.inline
        ? ''
        : '@media (max-width:520px){.panel{left:0;right:0;bottom:0;top:0;width:100%;height:100%;max-height:none;border-radius:0;border:0}.open .launcher{display:none}.teaser{left:16px;right:16px;max-width:none}}')
    )
  }

  function mount(options) {
    var o = {
      key: options.key,
      api: (options.api || '').replace(/\/$/, ''),
      title: options.title || 'Assistant',
      welcome: options.welcome || 'Bonjour. Posez-moi votre question, je réponds à partir de nos documents.',
      placeholder: options.placeholder || 'Écrivez votre question…',
      color: /^#[0-9a-f]{3,6}$/i.test(options.color || '') ? options.color : '#2b3bff',
      position: options.position === 'left' ? 'left' : 'right',
      teaser: options.teaser === undefined ? 'Une question ? Je réponds en quelques secondes.' : options.teaser,
      suggestions: options.suggestions || [],
      inline: options.container || null,
      open: !!options.open,
    }
    if (!o.key || !o.api) {
      console.warn('[DocAssist] data-key et data-api sont obligatoires.')
      return null
    }

    var storeKey = 'docassist:' + o.key + ':conversation'
    var state = { conv: null, sending: false, loaded: false, isOpen: false }
    try { state.conv = localStorage.getItem(storeKey) } catch (e) { /* storage blocked */ }

    var host = document.createElement('div')
    host.setAttribute('data-docassist', '')
    if (o.inline) {
      if (getComputedStyle(o.inline).position === 'static') o.inline.style.position = 'relative'
      o.inline.appendChild(host)
    } else document.body.appendChild(host)
    var root = host.attachShadow({ mode: 'open' })

    root.innerHTML =
      '<style>' + css(o) + '</style>' +
      '<div class="da">' +
      '<div class="panel" role="dialog" aria-label="' + esc(o.title) + '">' +
      '<div class="head"><div class="ava">' + ICONS.chat + '</div>' +
      '<div class="ttl"><strong>' + esc(o.title) + '</strong><span>Répond à partir de nos documents</span></div>' +
      '<button class="hbtn" data-a="reset" title="Nouvelle conversation" aria-label="Nouvelle conversation">' + ICONS.reset + '</button>' +
      '<button class="hbtn" data-a="close" title="Réduire" aria-label="Réduire">' + ICONS.min + '</button></div>' +
      '<div class="body" aria-live="polite"></div>' +
      '<div class="foot"><div class="box"><textarea rows="1" maxlength="500" placeholder="' + esc(o.placeholder) + '" aria-label="Votre question"></textarea>' +
      '<button class="send" aria-label="Envoyer" disabled>' + ICONS.send + '</button></div>' +
      '<div class="brand"><span>Réponses sourcées</span><span>Propulsé par <b>[DocAssist]</b></span></div></div>' +
      '</div>' +
      (o.teaser ? '<div class="teaser" role="button" tabindex="0"><b>' + esc(o.title) + '</b>' + esc(o.teaser) + '<button aria-label="Fermer">×</button></div>' : '') +
      '<button class="launcher" aria-label="Ouvrir le chat" aria-expanded="false"><span class="i i-chat">' + ICONS.chat + '</span><span class="i i-close">' + ICONS.close + '</span>' +
      (o.teaser ? '<span class="badge"></span>' : '') + '</button>' +
      '</div>'

    var $ = function (s) { return root.querySelector(s) }
    var wrap = $('.da'), body = $('.body'), input = $('textarea'), sendBtn = $('.send'), launcher = $('.launcher'), teaser = $('.teaser')

    function scroll() { body.scrollTop = body.scrollHeight }

    function addRow(cls, html) {
      var row = document.createElement('div')
      row.className = 'row ' + cls
      row.innerHTML = html
      body.appendChild(row)
      scroll()
      return row
    }

    function renderAssistant(msg) {
      var nf = msg.content.indexOf(NOT_FOUND) !== -1
      var sources = (msg.sources || [])
      var cited = {}
      msg.content.replace(/\[(\d+)\]/g, function (m, n) { cited[n] = true })
      var shown = sources.filter(function (s) { return cited[s.numero] })
      if (!shown.length) shown = sources
      var src = shown.length && !nf
        ? '<div class="src">' + shown.map(function (s) {
            return '<span title="' + esc(s.extrait) + '"><em>[' + s.numero + ']</em><i>' + esc(s.filename) + '</i><small>p.' + s.page + '</small></span>'
          }).join('') + '</div>'
        : ''
      var text = nf ? "Je n'ai pas trouvé cette information dans nos documents. Essayez de reformuler votre question." : msg.content
      addRow('a', '<div class="b' + (nf ? ' nf' : '') + '">' + format(text, sources.length) + src + '</div>')
    }

    function renderWelcome() {
      body.innerHTML = ''
      var row = addRow('a', '<div class="welcome">' + format(o.welcome, 0) + '</div>')
      if (o.suggestions.length) {
        var chips = document.createElement('div')
        chips.className = 'chips'
        o.suggestions.forEach(function (s) {
          var c = document.createElement('button')
          c.className = 'chip'
          c.textContent = s
          c.onclick = function () { send(s) }
          chips.appendChild(c)
        })
        body.appendChild(chips)
      }
      return row
    }

    function loadHistory() {
      state.loaded = true
      renderWelcome()
      if (!state.conv) return
      fetch(o.api + '/widget/' + encodeURIComponent(o.key) + '/conversations/' + state.conv)
        .then(function (r) { if (!r.ok) throw r; return r.json() })
        .then(function (data) {
          var chips = $('.chips'); if (chips && data.messages.length) chips.remove()
          data.messages.forEach(function (m) {
            if (m.role === 'user') addRow('u', '<div class="b">' + esc(m.content) + '</div>')
            else renderAssistant(m)
          })
        })
        .catch(function () { resetConversation() })
    }

    function resetConversation() {
      state.conv = null
      try { localStorage.removeItem(storeKey) } catch (e) { /* ignore */ }
      renderWelcome()
    }

    function errorText(status, detail) {
      if (status === 429) return detail || 'Trop de messages. Patientez une minute.'
      if (status === 403) return "Ce site n'est pas autorisé à utiliser ce widget."
      if (status === 404) return 'Assistant introuvable. Vérifiez la clé du widget.'
      if (status === 503) return 'Le service est très sollicité. Réessayez dans quelques secondes.'
      return detail && typeof detail === 'string' ? detail : 'Connexion impossible. Réessayez.'
    }

    function send(text) {
      var q = (text || '').trim()
      if (q.length < 2 || state.sending) return
      state.sending = true
      input.value = ''
      autosize()
      var chips = $('.chips'); if (chips) chips.remove()
      addRow('u', '<div class="b">' + esc(q) + '</div>')
      var typing = addRow('a', '<div class="b typing"><i></i><i></i><i></i></div>')
      var payload = { question: q }
      if (state.conv) payload.conversation_id = state.conv

      fetch(o.api + '/widget/' + encodeURIComponent(o.key) + '/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(function (r) {
          return r.json().catch(function () { return {} }).then(function (data) {
            if (!r.ok) throw { status: r.status, detail: data.detail }
            return data
          })
        })
        .then(function (data) {
          typing.remove()
          state.conv = data.conversation_id
          try { localStorage.setItem(storeKey, state.conv) } catch (e) { /* ignore */ }
          renderAssistant(data.message)
        })
        .catch(function (err) {
          typing.remove()
          // An expired conversation: start fresh transparently on next message.
          if (err && err.status === 404 && state.conv) { state.conv = null; try { localStorage.removeItem(storeKey) } catch (e) { /* ignore */ } }
          var el = document.createElement('div')
          el.className = 'err'
          el.textContent = errorText(err && err.status, err && err.detail)
          body.appendChild(el)
          scroll()
          input.value = q
          autosize()
        })
        .then(function () {
          state.sending = false
          sendBtn.disabled = input.value.trim().length < 2
          input.focus()
        })
    }

    function autosize() {
      input.style.height = 'auto'
      input.style.height = Math.min(input.scrollHeight, 110) + 'px'
      sendBtn.disabled = state.sending || input.value.trim().length < 2
    }

    function setOpen(v) {
      state.isOpen = v
      wrap.classList.toggle('open', v)
      launcher.setAttribute('aria-expanded', String(v))
      launcher.setAttribute('aria-label', v ? 'Fermer le chat' : 'Ouvrir le chat')
      if (v) {
        if (!state.loaded) loadHistory()
        setTimeout(function () { input.focus() }, 250)
      }
    }

    launcher.onclick = function () { setOpen(!state.isOpen) }
    $('[data-a="close"]').onclick = function () { setOpen(false) }
    $('[data-a="reset"]').onclick = function () { resetConversation(); input.focus() }
    if (teaser) {
      teaser.onclick = function () { setOpen(true) }
      teaser.querySelector('button').onclick = function (e) { e.stopPropagation(); teaser.remove() }
    }
    input.addEventListener('input', autosize)
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value) }
    })
    sendBtn.onclick = function () { send(input.value) }
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.isOpen) { setOpen(false); launcher.focus() } })

    if (o.open) setOpen(true)

    return {
      open: function () { setOpen(true) },
      close: function () { setOpen(false) },
      destroy: function () { host.remove() },
    }
  }

  window.DocAssist = { mount: mount }

  // Auto-mount from the <script> tag's data attributes.
  var script = document.currentScript
  if (script && script.dataset.key) {
    var d = script.dataset
    var start = function () {
      mount({
        key: d.key,
        api: d.api,
        title: d.title,
        welcome: d.welcome,
        color: d.color,
        position: d.position,
        placeholder: d.placeholder,
        teaser: d.teaser === 'false' ? '' : d.teaser,
        suggestions: d.suggestions ? d.suggestions.split('|').map(function (s) { return s.trim() }).filter(Boolean) : [],
      })
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
    else start()
  }
})()
