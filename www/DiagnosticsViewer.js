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
   * Create the modal HTML structure
   * @private
   */
  _createModal: function () {
    if (this.modal) { return; }
    // ensure stylesheet is loaded once
    if (!document.getElementById('diagnostics-viewer-stylesheet')) {
      try {
        var link = document.createElement('link');
        link.id = 'diagnostics-viewer-stylesheet';
        link.rel = 'stylesheet';
        // relative path (same folder) – host can replace or inline bundle
        link.href = 'diagnostics-viewer.css';
        document.head.appendChild(link);
      } catch { /* ignore */ }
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