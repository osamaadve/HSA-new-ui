/**
 * Embeddable Chat Widget
 * 
 * Usage:
 * <script src="https://your-domain.com/widget/chat.js" data-tenant="TENANT_ID"></script>
 */

(function() {
  'use strict';

  // Get tenant from script tag
  const script = document.currentScript;
  const tenantId = script?.getAttribute('data-tenant');
  
  if (!tenantId) {
    console.error('Chat Widget: Missing data-tenant attribute');
    return;
  }

  const API_BASE = script?.src?.replace('/widget/chat.js', '') || '';
  
  let config = {
    isEnabled: true,
    primaryColor: '#3B82F6',
    greetingMessage: 'مرحباً! كيف يمكنني مساعدتك؟',
    position: 'bottom-right',
    logoUrl: null
  };

  let isOpen = false;
  let sessionId = null;
  // Messages are managed in the DOM, not in memory

  // Check domain authorization
  async function checkDomain() {
    try {
      const res = await fetch(`${API_BASE}/api/widget/config?tenant_id=${tenantId}&domain=${window.location.hostname}`);
      const data = await res.json();
      
      if (!res.ok || !data.authorized) {
        console.error('Chat Widget: Domain not authorized');
        return false;
      }

      config = { ...config, ...data.config };
      return true;
    } catch (e) {
      console.error('Chat Widget: Failed to load config', e);
      return false;
    }
  }

  // Create widget DOM
  function createWidget() {
    const container = document.createElement('div');
    container.id = 'hsa-chat-widget';
    container.innerHTML = `
      <style>
        #hsa-chat-widget {
          --primary: ${config.primaryColor};
          font-family: system-ui, -apple-system, sans-serif;
          direction: rtl;
        }
        #hsa-chat-widget * { box-sizing: border-box; margin: 0; padding: 0; }
        
        .hsa-chat-button {
          position: fixed;
          ${config.position === 'bottom-right' ? 'right: 24px' : 'left: 24px'};
          bottom: 24px;
          width: 56px;
          height: 56px;
          border-radius: 50%;
          background: var(--primary);
          color: white;
          border: none;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          transition: transform 0.2s;
        }
        .hsa-chat-button:hover { transform: scale(1.05); }
        .hsa-chat-button svg { width: 24px; height: 24px; }
        
        .hsa-chat-window {
          position: fixed;
          ${config.position === 'bottom-right' ? 'right: 24px' : 'left: 24px'};
          bottom: 96px;
          width: 380px;
          height: 520px;
          background: white;
          border-radius: 12px;
          box-shadow: 0 8px 30px rgba(0,0,0,0.12);
          display: none;
          flex-direction: column;
          overflow: hidden;
          z-index: 9999;
        }
        .hsa-chat-window.open { display: flex; }
        
        .hsa-chat-header {
          background: var(--primary);
          color: white;
          padding: 16px;
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .hsa-chat-header-title { font-weight: 600; }
        .hsa-chat-header-close {
          margin-right: auto;
          background: none;
          border: none;
          color: white;
          cursor: pointer;
          padding: 4px;
        }
        
        .hsa-chat-messages {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        
        .hsa-chat-message {
          max-width: 80%;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 14px;
          line-height: 1.4;
        }
        .hsa-chat-message.user {
          align-self: flex-start;
          background: var(--primary);
          color: white;
        }
        .hsa-chat-message.assistant {
          align-self: flex-end;
          background: #f3f4f6;
          color: #1f2937;
        }
        
        .hsa-chat-input-area {
          padding: 12px;
          border-top: 1px solid #e5e7eb;
          display: flex;
          gap: 8px;
        }
        .hsa-chat-input {
          flex: 1;
          padding: 10px 14px;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          font-size: 14px;
          outline: none;
        }
        .hsa-chat-input:focus { border-color: var(--primary); }
        .hsa-chat-send {
          padding: 10px 16px;
          background: var(--primary);
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
        }
        .hsa-chat-send:disabled { opacity: 0.5; }
        
        .hsa-typing {
          display: flex;
          gap: 4px;
          padding: 8px;
        }
        .hsa-typing span {
          width: 8px;
          height: 8px;
          background: #9ca3af;
          border-radius: 50%;
          animation: typing 1.4s infinite ease-in-out;
        }
        .hsa-typing span:nth-child(2) { animation-delay: 0.2s; }
        .hsa-typing span:nth-child(3) { animation-delay: 0.4s; }
        @keyframes typing {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-4px); }
        }
      </style>
      
      <button class="hsa-chat-button" id="hsa-toggle">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
      </button>
      
      <div class="hsa-chat-window" id="hsa-window">
        <div class="hsa-chat-header">
          ${config.logoUrl ? `<img src="${config.logoUrl}" alt="Logo" style="width:32px;height:32px;border-radius:50%;">` : ''}
          <div>
            <div class="hsa-chat-header-title">المساعد الذكي</div>
            <div style="font-size:12px;opacity:0.8;">متصل الآن</div>
          </div>
          <button class="hsa-chat-header-close" id="hsa-close">✕</button>
        </div>
        <div class="hsa-chat-messages" id="hsa-messages">
          <div class="hsa-chat-message assistant">${config.greetingMessage}</div>
        </div>
        <div class="hsa-chat-input-area">
          <input type="text" class="hsa-chat-input" id="hsa-input" placeholder="اكتب رسالتك...">
          <button class="hsa-chat-send" id="hsa-send">إرسال</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(container);
    bindEvents();
  }

  // Bind events
  function bindEvents() {
    const toggle = document.getElementById('hsa-toggle');
    const window_ = document.getElementById('hsa-window');
    const close = document.getElementById('hsa-close');
    const input = document.getElementById('hsa-input');
    const send = document.getElementById('hsa-send');
    const messagesEl = document.getElementById('hsa-messages');

    toggle.addEventListener('click', () => {
      isOpen = !isOpen;
      window_.classList.toggle('open', isOpen);
    });

    close.addEventListener('click', () => {
      isOpen = false;
      window_.classList.remove('open');
    });

    send.addEventListener('click', sendMessage);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendMessage();
    });

    async function sendMessage() {
      const text = input.value.trim();
      if (!text) return;

      input.value = '';
      addMessage('user', text);
      showTyping();

      try {
        const res = await fetch(`${API_BASE}/api/chat/rag`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'X-Tenant-ID': tenantId
          },
          body: JSON.stringify({
            message: text,
            session_id: sessionId,
            channel: 'widget'
          })
        });

        const data = await res.json();
        hideTyping();

        if (data.session_id) sessionId = data.session_id;
        addMessage('assistant', data.message || 'عذراً، حدث خطأ.');
      } catch {
        hideTyping();
        addMessage('assistant', 'عذراً، حدث خطأ في الاتصال.');
      }
    }

    function addMessage(role, content) {
      const msg = document.createElement('div');
      msg.className = `hsa-chat-message ${role}`;
      msg.textContent = content;
      messagesEl.appendChild(msg);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function showTyping() {
      const typing = document.createElement('div');
      typing.id = 'hsa-typing';
      typing.className = 'hsa-chat-message assistant';
      typing.innerHTML = '<div class="hsa-typing"><span></span><span></span><span></span></div>';
      messagesEl.appendChild(typing);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function hideTyping() {
      const typing = document.getElementById('hsa-typing');
      if (typing) typing.remove();
    }
  }

  // Initialize
  async function init() {
    const authorized = await checkDomain();
    if (authorized && config.isEnabled) {
      createWidget();
    }
  }

  // Wait for DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
