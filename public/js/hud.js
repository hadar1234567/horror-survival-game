class HUD {
  constructor() {
    this.healthFill = document.getElementById('healthFill');
    this.healthText = document.getElementById('healthText');
    this.staminaFill = document.getElementById('staminaFill');
    this.levelNum = document.getElementById('levelNum');
    this.enemyCount = document.getElementById('enemyCount');
    this.inventoryEl = document.getElementById('inventory');
    this.minimapCanvas = document.getElementById('minimapCanvas');
    this.minimapCtx = this.minimapCanvas?.getContext('2d');
    this.chatMessages = document.getElementById('chatMessages');
    this.voiceIcon = document.getElementById('voiceIcon');
    this.gameVoiceLevel = document.getElementById('gameVoiceLevel');
    this.corrupted = false;
    this.corruptionType = null;
  }

  updateHealth(health, maxHealth = 100) {
    if (this.corrupted && this.corruptionType === 'wrong_health') health = Math.floor(Math.random() * 100);
    const pct = Math.max(0, Math.min(100, (health / maxHealth) * 100));
    if (this.healthFill) this.healthFill.style.width = pct + '%';
    if (this.healthText) this.healthText.textContent = Math.floor(health);
  }

  updateStamina(stamina) {
    const pct = Math.max(0, Math.min(100, stamina));
    if (this.staminaFill) this.staminaFill.style.width = pct + '%';
  }

  updateLevel(level, enemies) {
    if (this.levelNum) this.levelNum.textContent = level;
    if (this.enemyCount && enemies !== undefined) this.enemyCount.textContent = `${enemies} enemies remaining`;
  }

  updateInventory(items) {
    if (!this.inventoryEl) return;
    this.inventoryEl.innerHTML = '';
    const maxSlots = 4;
    for (let i = 0; i < maxSlots; i++) {
      const slot = document.createElement('div');
      slot.className = 'inv-slot' + (items[i] ? ' has-item' : '');
      if (this.corrupted && this.corruptionType === 'phantom_item' && !items[i] && Math.random() > 0.5) {
        slot.className = 'inv-slot has-item';
        slot.textContent = '???';
      } else {
        slot.textContent = items[i] ? this.getItemLabel(items[i]) : `${i + 1}`;
      }
      slot.addEventListener('click', () => { if (items[i]) window.networkManager.useItem(items[i]); });
      this.inventoryEl.appendChild(slot);
    }
  }

  getItemLabel(type) {
    const labels = { healthkit: 'HP', battery: 'BAT', key: 'KEY', ammo: 'AMO', flare: 'FLR' };
    return labels[type] || type.substring(0, 3).toUpperCase();
  }

  updateMinimap(mapData, playerPos, players, enemies, mimics) {
    if (!this.minimapCtx || !mapData) return;
    const ctx = this.minimapCtx;
    const cw = this.minimapCanvas.width;
    const ch = this.minimapCanvas.height;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, cw, ch);

    const scale = Math.min(cw / (mapData.width * mapData.tileSize), ch / (mapData.height * mapData.tileSize));
    const offsetX = (cw - mapData.width * mapData.tileSize * scale) / 2;
    const offsetY = (ch - mapData.height * mapData.tileSize * scale) / 2;

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        if (mapData.grid[y][x] === 0 || mapData.grid[y][x] === 3) {
          const dx = x * mapData.tileSize - playerPos.x;
          const dz = y * mapData.tileSize - playerPos.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < 30) {
            ctx.fillStyle = mapData.grid[y][x] === 3 ? '#22c55e' : '#1a1a1f';
            ctx.fillRect(offsetX + x * mapData.tileSize * scale, offsetY + y * mapData.tileSize * scale, mapData.tileSize * scale + 1, mapData.tileSize * scale + 1);
          }
        }
      }
    }

    if (players) {
      for (const p of players) {
        if (!p.alive) continue;
        ctx.fillStyle = p.color || '#22c55e';
        ctx.beginPath();
        ctx.arc(offsetX + p.position.x * scale, offsetY + p.position.z * scale, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (mimics) {
      for (const m of mimics) {
        if (!m.alive || m.revealed) continue;
        ctx.fillStyle = m.color || '#22c55e';
        ctx.beginPath();
        ctx.arc(offsetX + m.position.x * scale, offsetY + m.position.z * scale, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (this.corrupted && this.corruptionType === 'fake_enemy_dot') {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(offsetX + (playerPos.x + (Math.random() - 0.5) * 20) * scale, offsetY + (playerPos.z + (Math.random() - 0.5) * 20) * scale, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(offsetX + playerPos.x * scale, offsetY + playerPos.z * scale, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  addChatMessage(senderName, message, type = 'normal') {
    if (!this.chatMessages) return;
    const msg = document.createElement('div');
    msg.className = 'chat-msg' + (type !== 'normal' ? ' ' + type : '');
    if (type === 'system' || type === 'ai') {
      msg.textContent = message;
    } else {
      msg.innerHTML = `<span class="sender" style="color:${type === 'mimic' ? '#22c55e' : '#a1a1aa'}">${senderName}:</span> ${this.escapeHtml(message)}`;
    }
    this.chatMessages.appendChild(msg);
    this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    setTimeout(() => msg.remove(), 15000);
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  updateVoiceIndicator(metrics) {
    if (!this.voiceIcon || !this.gameVoiceLevel) return;
    if (metrics.isScreaming) {
      this.voiceIcon.className = 'voice-dot screaming';
    } else if (metrics.volume > 0.01) {
      this.voiceIcon.className = 'voice-dot active';
    } else {
      this.voiceIcon.className = 'voice-dot';
    }
    this.gameVoiceLevel.style.width = Math.min(100, metrics.volume * 200) + '%';
    this.gameVoiceLevel.style.background = metrics.isScreaming ? '#dc2626' : metrics.isWhispering ? '#3b82f6' : '#22c55e';
  }

  setCorruption(type, duration) {
    this.corrupted = true;
    this.corruptionType = type;
    setTimeout(() => { this.corrupted = false; this.corruptionType = null; }, duration * 1000);
  }

  showDamageOverlay() {
    const overlay = document.getElementById('damageOverlay');
    if (overlay) {
      overlay.classList.add('active');
      setTimeout(() => overlay.classList.remove('active'), 500);
    }
  }
}

window.hud = new HUD();
