/**
 * Cordova Diagnostics Viewer Plugin
 * Provides in-app viewer for device logs with configurable reporting
 */
/* global cordova */

const DiagnosticsViewer = {
  // Configuration options
  options: {
    title: 'Diagnostics',
    lineLimit: 1000,
    redactionCallback: null,
    sendHandler: null,
    metaProvider: null, // function returning HTML for metadata
    theme: {
      vars: {}, // CSS variable overrides
      classes: {} // allow host to map/override class names
    },
    toastZIndex: 1100 // host toasts can use this if needed
    ,
    metaItems: null // optional array [{label:'App', value:'METEOR@x'}, ...]
  },

  // Modal and UI state
  modal: null,
  isOpen: false,

  /**
   * Initialize the diagnostics viewer with options
   * @param {Object} opts Configuration options
   * @param {string} opts.title Modal title (default: 'Diagnostics')
   * @param {number} opts.lineLimit Maximum lines to show (default: 1000)
   * @param {Function} opts.redactionCallback Optional callback to redact sensitive data
   * @param {Function} opts.sendHandler Callback to handle sending logs
   */
  init: function (opts) {
    if (opts) {
      this.options = Object.assign(this.options, opts);
    }
    this._createModal();
  },

  /**
   * Open the diagnostics viewer modal
   */
  open: function () {
    if (this.isOpen) {
      return;
    }

    if (!this.modal) {
      this._createModal();
    }

    this.modal.style.display = 'block';
    this.isOpen = true;

    // Load logs when opening
    this._loadLogs();
  },

  /**
   * Close the diagnostics viewer modal
   */
  close: function () {
    if (!this.isOpen || !this.modal) {
      return;
    }

    this.modal.style.display = 'none';
    this.isOpen = false;
  },

  /**
   * Set or update the send handler at runtime
   * @param {Function} handler Function to handle sending logs
   */
  setSendHandler: function (handler) {
    this.options.sendHandler = handler;
  },

  /**
   * Public helper to set metadata items at runtime
   * @param {Array<{label:string,value:string}>} items
   */
  setMetaItems: function (items) {
    if (!Array.isArray(items)) { return; }
    this.options.metaItems = items;
    if (this.isOpen) { this._renderMetadata(); }
  },

  /**
   * Inject CSS styles directly into the document head
   * @private
   */
  _injectCSS: function () {
    const style = document.createElement('style');
    style.id = 'diagnostics-viewer-stylesheet';
    style.textContent = `
/* Diagnostics Viewer Basic Theme (host-overridable)
   Uses Bootstrap design tokens when present. Host apps can override any --diag-* variable
   or provide additional classes.
*/
:root {
  --diag-overlay-bg: rgba(0,0,0,0.55);
  --diag-bg: var(--bs-body-bg, #fff);
  --diag-surface: var(--bs-body-bg, #fff);
  --diag-surface-alt: var(--bs-tertiary-bg, #f8f9fa);
  --diag-border: var(--bs-border-color, #dfe3e6);
  --diag-border-subtle: var(--bs-border-color-translucent, rgba(0,0,0,0.06));
  --diag-text: var(--bs-body-color, #212529);
  --diag-text-muted: var(--bs-secondary-color, #6c757d);
  --diag-accent: var(--bs-primary, #27AAE1);
  --diag-accent-contrast: #fff;
  --diag-radius: var(--bs-border-radius-lg, 16px);
  --diag-radius-sm: var(--bs-border-radius, 8px);
  --diag-shadow: 0 8px 32px rgba(0,0,0,0.25);
  --diag-shadow-inner: inset 0 1px 3px rgba(0,0,0,0.08);
  --diag-font-stack: var(--bs-font-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif);
  --diag-font-mono: 'SF Mono', 'SFMono-Regular', Menlo, Monaco, Consolas, 'Cascadia Code', monospace;
  --diag-log-font-size: 13px;
  --diag-spacing-xs: 4px;
  --diag-spacing-sm: 8px;
  --diag-spacing: 16px;
  --diag-spacing-lg: 20px;
  --diag-btn-bg: var(--diag-surface-alt);
  --diag-btn-bg-hover: color-mix(in srgb, var(--diag-btn-bg) 90%, black 10%);
  --diag-btn-border: var(--diag-border);
  --diag-btn-text: var(--diag-text);
  --diag-btn-primary-bg: var(--diag-accent);
  --diag-btn-primary-bg-hover: color-mix(in srgb, var(--diag-accent) 88%, black 12%);
  --diag-btn-primary-text: var(--diag-accent-contrast);
  --diag-btn-ghost-bg: transparent;
  --diag-btn-ghost-bg-hover: rgba(0,0,0,0.05);
  --diag-focus-ring: 0 0 0 3px rgba(39,170,225,0.35);
  --diag-meta-bg: var(--bs-tertiary-bg, rgba(108,117,125,0.08));
  --diag-stats-bg: var(--bs-tertiary-bg, rgba(0,0,0,0.03));
}

[data-bs-theme='dark'] {
  --diag-overlay-bg: rgba(0,0,0,0.7);
  --diag-surface: var(--bs-body-bg, #1f2125);
  --diag-surface-alt: var(--bs-tertiary-bg, #25282d);
  --diag-border: var(--bs-border-color, #353b44);
  --diag-border-subtle: rgba(255,255,255,0.08);
  --diag-text: var(--bs-body-color, #f3f4f6);
  --diag-text-muted: var(--bs-secondary-color, #9ca3af);
  --diag-shadow: 0 12px 48px rgba(0,0,0,0.6);
  --diag-btn-bg: var(--diag-surface-alt);
  --diag-btn-bg-hover: color-mix(in srgb, var(--diag-btn-bg) 90%, white 10%);
  --diag-btn-border: var(--diag-border);
  --diag-btn-text: var(--diag-text);
  --diag-btn-primary-bg-hover: color-mix(in srgb, var(--diag-accent) 80%, black 20%);
  --diag-btn-ghost-bg-hover: rgba(255,255,255,0.07);
  --diag-meta-bg: rgba(255,255,255,0.05);
  --diag-stats-bg: rgba(255,255,255,0.04);
}

/* Overlay */
#diagnostics-viewer-modal.diag-modal {
  display: none;
  position: fixed;
  inset: 0;
  /* set above bootstrap modal (1055) but below toast (1090) */
  z-index: 1060;
  background: var(--diag-overlay-bg);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  font-family: var(--diag-font-stack);
}

/* Shell */
#diagnostics-shell.diag-shell {
  margin: var(--diag-spacing-lg) auto;
  padding: 0;
  width: calc(100% - 40px);
  max-width: 900px;
  height: calc(100vh - 40px);
  max-height: 600px;
  background: var(--diag-surface);
  border-radius: var(--diag-radius);
  box-shadow: var(--diag-shadow), 0 0 0 1px var(--diag-border-subtle);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
  animation: diag-slide-up 0.25s ease-out;
}

@keyframes diag-slide-up { from { opacity:0; transform: translateY(20px);} to { opacity:1; transform: translateY(0);} }

/* Header */
#diagnostics-shell .diag-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--diag-border);
  background: var(--diag-surface-alt);
  flex-shrink: 0;
}
.diag-title { margin:0; font-size: 1.1rem; font-weight:600; color: var(--diag-text); letter-spacing: -0.25px; }

/* Body */
#diagnostics-shell .diag-body { flex:1; display:flex; flex-direction:column; min-height:0; gap: 12px; padding: 16px 20px; }

#diagnostics-meta { font-size: 12px; line-height:1.4; padding:10px 14px; border-radius: var(--diag-radius-sm); background: var(--diag-meta-bg); color: var(--diag-text-muted); font-family: var(--diag-font-stack); overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }

#diagnostics-log-wrapper { flex:1; display:flex; flex-direction:column; min-height:0; border:1px solid var(--diag-border); border-radius: var(--diag-radius-sm); background: var(--diag-surface); box-shadow: var(--diag-shadow-inner); position:relative; }
#diagnostics-logs-pre { margin:0; padding:12px 14px; flex:1; overflow:auto; font-family: var(--diag-font-mono); font-size: var(--diag-log-font-size); line-height:1.5; white-space:pre; background: transparent; color: var(--diag-text); }

#diagnostics-stats { font-size: 11px; font-weight:600; letter-spacing:0.5px; text-transform:uppercase; padding:6px 10px; border-radius: var(--diag-radius-sm); background: var(--diag-stats-bg); color: var(--diag-text-muted); display:flex; align-items:center; gap: 12px; flex-shrink:0; }

/* Footer */
#diagnostics-shell .diag-footer { display:flex; gap:8px; justify-content:flex-end; padding: 14px 20px; border-top:1px solid var(--diag-border); background: var(--diag-surface-alt); flex-shrink:0; }

/* Buttons */
.diag-btn { appearance:none; border:1px solid var(--diag-btn-border); background: var(--diag-btn-bg); color: var(--diag-btn-text); padding:8px 18px; font-size:14px; font-weight:500; border-radius: var(--diag-radius-sm); cursor:pointer; display:inline-flex; align-items:center; gap:6px; line-height:1.2; transition: background-color .18s ease, box-shadow .18s ease, transform .15s ease, color .18s ease; }
.diag-btn:hover { background: var(--diag-btn-bg-hover); }
.diag-btn:focus-visible { outline:none; box-shadow: var(--diag-focus-ring); }
.diag-btn:active { transform: translateY(1px); }

.diag-btn-primary { background: var(--diag-btn-primary-bg); color: var(--diag-btn-primary-text); border:1px solid var(--diag-btn-primary-bg); }
.diag-btn-primary:hover { background: var(--diag-btn-primary-bg-hover); }

.diag-btn-ghost { background: var(--diag-btn-ghost-bg); border:1px solid transparent; }
.diag-btn-ghost:hover { background: var(--diag-btn-ghost-bg-hover); }

.diag-btn-secondary { /* semantic variant; host may override */ --diag-btn-secondary-marker: 1; }

/* Close (X) */
.diag-btn-close { background:transparent; border:0; font-size:20px; line-height:1; width:32px; height:32px; border-radius:50%; cursor:pointer; color: var(--diag-text-muted); display:flex; align-items:center; justify-content:center; transition: background-color .18s ease, transform .2s ease; }
.diag-btn-close:hover { background: var(--diag-btn-ghost-bg-hover); color: var(--diag-text); transform: rotate(90deg); }
.diag-btn-close:focus-visible { outline:none; box-shadow: var(--diag-focus-ring); }

/* Scrollbar (localized) */
#diagnostics-logs-pre::-webkit-scrollbar { width:10px; }
#diagnostics-logs-pre::-webkit-scrollbar-track { background: transparent; }
#diagnostics-logs-pre::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.25); border-radius: 6px; }
[data-bs-theme='dark'] #diagnostics-logs-pre::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.25); }

/* Utility */
.diag-hidden { display:none !important; }

/* Fancy optional accent avatar (kept for backwards compatibility if host adds) */
.diag-icon-box { width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; background: linear-gradient(135deg, var(--diag-accent) 0%, color-mix(in srgb, var(--diag-accent) 80%, #764ba2) 100%); color: #fff; font-size:14px; font-weight:600; box-shadow: 0 4px 12px color-mix(in srgb, var(--diag-accent) 55%, transparent); }

/* Host can disable shadow via class */
.diag-no-shadow { box-shadow:none !important; }
`;
    document.head.appendChild(style);
  },

  /**
   * Create the modal HTML structure
   * @private
   */
  _createModal: function () {
    if (this.modal) { return; }
    // ensure stylesheet is loaded once
    if (!document.getElementById('diagnostics-viewer-stylesheet')) {
      this._injectCSS();
    }
    const modalDiv = document.createElement('div');
    modalDiv.id = 'diagnostics-viewer-modal';
    modalDiv.className = 'diag-modal';
    modalDiv.innerHTML = `
        <div id="diagnostics-shell" class="diag-shell">
          <div class="diag-header">
            <div class="diag-header-left" style="display:flex;align-items:center;gap:12px;">
              <h3 class="diag-title">${this.options.title}</h3>
            </div>
            <button id="diagnostics-close-btn" type="button" class="diag-btn-close" aria-label="Close">&times;</button>
          </div>
          <div class="diag-body">
            <div id="diagnostics-meta"></div>
            <div id="diagnostics-log-wrapper">
              <pre id="diagnostics-logs-pre">Loading logs...</pre>
            </div>
            <div id="diagnostics-stats"></div>
          </div>
          <div class="diag-footer">
            <button id="diagnostics-refresh-btn" type="button" class="diag-btn diag-btn-secondary" data-action="refresh">Refresh</button>
            <button id="diagnostics-send-btn" type="button" class="diag-btn diag-btn-primary" data-action="send">Send</button>
            <button id="diagnostics-close-btn-footer" type="button" class="diag-btn diag-btn-ghost" data-action="close">Close</button>
          </div>
        </div>`;
    this.modal = modalDiv;
    document.body.appendChild(this.modal);
    this._attachEventListeners();
    this._applyThemeVariables();
    this._applyThemeStyles(); // keep legacy dark/light adjustments (could be deprecated later)
  },
  applyTheme: function (vars) {
    if (!vars) { return; }
    this.options.theme = this.options.theme || { vars: {}, classes: {} };
    Object.assign(this.options.theme.vars, vars);
    this._applyThemeVariables();
  },
  _applyThemeVariables: function () {
    if (!this.modal || !this.options.theme || !this.options.theme.vars) { return; }
    const shell = this.modal.querySelector('#diagnostics-shell');
    if (!shell) { return; }
    for (var k in this.options.theme.vars) {
      if (Object.prototype.hasOwnProperty.call(this.options.theme.vars, k)) {
        shell.style.setProperty('--' + k.replace(/^--/, ''), this.options.theme.vars[k]);
      }
    }
  },
  getElements: function () {
    if (!this.modal) { return {}; }
    return {
      modal: this.modal,
      shell: this.modal.querySelector('#diagnostics-shell'),
      log: this.modal.querySelector('#diagnostics-logs-pre'),
      meta: this.modal.querySelector('#diagnostics-meta'),
      stats: this.modal.querySelector('#diagnostics-stats'),
      footer: this.modal.querySelector('.diag-footer')
    };
  },

  /**
   * Attach event listeners to modal buttons
   * @private
   */
  _attachEventListeners: function () {
    if (!this.modal) {
      return;
    }

    // Close button in header
    const closeBtn = this.modal.querySelector('#diagnostics-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.close());
    }

    // Close button in footer
    const closeBtnFooter = this.modal.querySelector('#diagnostics-close-btn-footer');
    if (closeBtnFooter) {
      closeBtnFooter.addEventListener('click', () => this.close());
    }

    // Refresh button
    const refreshBtn = this.modal.querySelector('#diagnostics-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => this._loadLogs());
    }

    // Send button
    const sendBtn = this.modal.querySelector('#diagnostics-send-btn');
    if (sendBtn) {
      sendBtn.addEventListener('click', () => this._sendLogs());
    }

    // Close modal when clicking outside
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) {
        this.close();
      }
    });
  },

  /**
   * Load logs from available logging plugin (cordova-plugin-native-logs preferred)
   * @private
   */
  _loadLogs: function () {
    const pre = this.modal?.querySelector('#diagnostics-logs-pre');
    if (!pre) { return; }
    pre.textContent = 'Loading logs...';
    this._applyThemeStyles();

    // metadata
    this._renderMetadata();

    // Determine available logging API
    var useNativeLogs = (typeof window !== 'undefined' && window.NativeLogs && typeof window.NativeLogs.getLog === 'function');
    var useDeviceLog = (typeof cordova !== 'undefined' && cordova.plugins && cordova.plugins.devicelog && typeof cordova.plugins.devicelog.getLogHistory === 'function');

    if (!useNativeLogs && !useDeviceLog) {
      pre.textContent = 'No supported log plugin available. Install cordova-plugin-native-logs.';
      return;
    }

    // Preserve context
    const self = this;

    // Wrapper to process logs into textarea (must use captured self for options)
    function processLogs(logs) {
      try {
        let logText = '';

        if (Array.isArray(logs)) {
          // Limit to last N lines
          const limitedLogs = logs.slice(-self.options.lineLimit);
          logText = limitedLogs.join('\n');
        } else if (typeof logs === 'string') {
          // If logs is a string, split into lines and limit
          const lines = logs.split('\n');
          const limitedLines = lines.slice(-self.options.lineLimit);
          logText = limitedLines.join('\n');
        } else {
          logText = String(logs);
        }

        // Apply redaction if callback is provided
        if (self.options.redactionCallback && typeof self.options.redactionCallback === 'function') {
          logText = self.options.redactionCallback(logText);
        }

        pre.textContent = logText;
        // stats
        const lines = logText ? logText.split('\n').length : 0;
        const size = new Blob([logText]).size; // bytes
        const statsEl = self.modal.querySelector('#diagnostics-stats');
        if (statsEl) { statsEl.textContent = lines + ' lines | ' + size + ' bytes'; }
        // auto scroll to bottom
        pre.scrollTop = pre.scrollHeight;
      } catch (error) {
        pre.textContent = `Error processing logs: ${error.message}`;
      }
    }

    if (useNativeLogs) {
      // cordova-plugin-native-logs: getLog(nbLines, copyToClipboard, success, failure)
      try {
        window.NativeLogs.getLog(this.options.lineLimit, false, (raw) => {
          // native-logs returns a single string; split to array for consistent processing
          processLogs(raw);
        }, (err) => {
          pre.textContent = `Error loading native logs: ${err}`;
        });
      } catch (e) {
        pre.textContent = `Exception calling NativeLogs: ${e.message}`;
      }
      return;
    }

    // Fallback to older device log plugin API if present
    if (useDeviceLog) {
      cordova.plugins.devicelog.getLogHistory((logs) => processLogs(logs), (error) => {
        pre.textContent = `Error loading logs: ${error}`;
      });
    }
  },

  /**
   * Send logs using the configured send handler
   * @private
   */
  _sendLogs: function () {
    const pre = this.modal?.querySelector('#diagnostics-logs-pre');
    if (!pre) { return; }
    const logContent = pre.textContent;

    if (!this.options.sendHandler || typeof this.options.sendHandler !== 'function') {
      alert('No send handler configured. Please configure a send handler using DiagnosticsViewer.setSendHandler().');
      return;
    }

    try {
      const maybePromise = this.options.sendHandler(logContent);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(() => {
          // allow host to surface toast above modal by temporarily lowering modal z-index
          if (this.modal) {
            const original = this.modal.style.zIndex;
            this.modal.style.zIndex = '1050'; // one below typical toast 1060/1100
            setTimeout(() => { this.modal && (this.modal.style.zIndex = original || '1060'); }, 2000);
          }
        }).catch(function () { /* host shows toast */ });
      }
    } catch (error) {
      alert(`Error sending logs: ${error.message}`);
    }
  },
  _renderMetadata: function () {
    const metaEl = this.modal?.querySelector('#diagnostics-meta');
    if (!metaEl) { return; }

    // 1. metaProvider has highest priority
    if (typeof this.options.metaProvider === 'function') {
      try {
        const html = this.options.metaProvider();
        if (html) {
          metaEl.innerHTML = typeof html === 'string' ? html : String(html);
          return;
        }
      } catch (e) {
        metaEl.textContent = 'Metadata error: ' + e.message;
        return;
      }
    }

    // 2. metaItems array
    if (Array.isArray(this.options.metaItems) && this.options.metaItems.length) {
      const parts = [];
      for (var i = 0; i < this.options.metaItems.length; i++) {
        var it = this.options.metaItems[i];
        if (!it || (!it.label && !it.value)) { continue; }
        parts.push('<span class="diag-meta-item">' +
          (it.label ? '<span class="diag-meta-key">' + this._escape(it.label) + '</span>' : '') +
          (it.label && it.value ? ' ' : '') +
          (it.value ? '<span class="diag-meta-value" title="' + this._escape(it.value) + '">' + this._escape(it.value) + '</span>' : '') +
          '</span>');
      }
      metaEl.innerHTML = parts.join('<span class="diag-divider">|</span>');
      return;
    }

    // 3. nothing to show
    metaEl.textContent = '';
  },
  _escape: function (str) {
    return String(str).replace(/[&<>"] /g, function (c) {
      switch (c) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        case ' ': return '&#32;';
        default: return c;
      }
    });
  },
  _showToast: function () { },
  _applyThemeStyles: function () {
    // Legacy no-op retained for compatibility; dark/light handled by CSS vars.
  }
};

// Auto-initialize with default options when Cordova is ready
document.addEventListener('deviceready', function () {
  DiagnosticsViewer.init();
}, false);

module.exports = DiagnosticsViewer;