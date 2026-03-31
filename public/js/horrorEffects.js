class HorrorEffects {
  constructor() {
    this.glitchOverlay = document.getElementById('glitchOverlay');
    this.horrorOverlay = document.getElementById('horrorOverlay');
    this.fakeCrash = document.getElementById('fakeCrash');
    this.bossDialogue = document.getElementById('bossDialogue');
    this.activeEffects = new Set();
  }

  handleEvent(event) {
    switch (event.type) {
      case 'screen_glitch': this.screenGlitch(event.duration); break;
      case 'fake_crash': this.fakeCrashScreen(event.duration); break;
      case 'lights_flicker': this.lightsFlicker(event.duration); break;
      case 'lights_out': this.lightsOut(event.duration); break;
      case 'fake_disconnect': this.fakeDisconnect(event.duration); break;
      case 'fake_enemy_flash': this.fakeEnemyFlash(event.duration); break;
      case 'fake_footsteps': this.fakeFootsteps(event.direction); break;
      case 'voice_glitch': this.voiceGlitch(event.glitchType); break;
      case 'hud_corruption': this.hudCorruption(event.corruption); break;
      case 'reversed_controls': this.reversedControls(event.duration); break;
      case 'whisper': this.whisperMessage(event.message); break;
    }
  }

  screenGlitch(duration = 2) {
    if (this.activeEffects.has('glitch')) return;
    this.activeEffects.add('glitch');
    this.glitchOverlay.classList.add('active');
    window.audioSystem.playGlitch();

    // Random color flashes
    const flashInterval = setInterval(() => {
      this.horrorOverlay.style.background = `rgba(${Math.random() > 0.5 ? 255 : 0}, 0, 0, ${Math.random() * 0.3})`;
      setTimeout(() => { this.horrorOverlay.style.background = 'transparent'; }, 50);
    }, 100);

    setTimeout(() => {
      this.glitchOverlay.classList.remove('active');
      this.horrorOverlay.style.background = 'transparent';
      clearInterval(flashInterval);
      this.activeEffects.delete('glitch');
    }, duration * 1000);
  }

  fakeCrashScreen(duration = 3) {
    if (this.activeEffects.has('crash')) return;
    this.activeEffects.add('crash');
    this.fakeCrash.style.display = 'flex';
    window.audioSystem.playGlitch();

    // Fake the title bar
    document.title = ':( FATAL ERROR';

    setTimeout(() => {
      this.fakeCrash.style.display = 'none';
      document.title = 'HORROR SURVIVAL';
      this.activeEffects.delete('crash');

      // Brief glitch after "recovery"
      this.screenGlitch(0.5);
    }, duration * 1000);
  }

  lightsFlicker(duration = 3) {
    window.gameRenderer.flickerLights(duration);
    window.audioSystem.playTone(100, 0.1, 'square', 0.1);
  }

  lightsOut(duration = 3) {
    window.gameRenderer.lightsOut(duration);
    // Creepy sound
    window.audioSystem.playTone(40, duration, 'sine', 0.2);
  }

  fakeDisconnect(duration = 2) {
    if (this.activeEffects.has('disconnect')) return;
    this.activeEffects.add('disconnect');

    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(0,0,0,0.95); z-index: 50;
      display: flex; justify-content: center; align-items: center;
      color: #ff3333; font-family: 'Share Tech Mono', monospace; font-size: 1.5rem;
    `;
    overlay.textContent = 'CONNECTION LOST...';
    document.body.appendChild(overlay);

    setTimeout(() => {
      overlay.remove();
      this.activeEffects.delete('disconnect');
      this.screenGlitch(0.3);
    }, duration * 1000);
  }

  fakeEnemyFlash(duration = 0.3) {
    window.audioSystem.playScreamer();

    const flash = document.createElement('div');
    flash.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%;
      background: radial-gradient(circle at 50% 50%, rgba(139,0,0,0.8) 0%, rgba(0,0,0,0.9) 70%);
      z-index: 40; display: flex; justify-content: center; align-items: center;
      font-size: 8rem; color: #ff0000;
    `;
    flash.textContent = '👁';
    document.body.appendChild(flash);

    setTimeout(() => flash.remove(), duration * 1000);
  }

  fakeFootsteps(direction) {
    // Play footstep sounds from a direction
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        window.audioSystem.playFootstep(3 - i * 0.4);
      }, i * 400);
    }
  }

  voiceGlitch(glitchType) {
    window.voiceSystem?.applyVoiceGlitch(glitchType);
    window.audioSystem.playGlitch();

    // Show indicator
    window.hud.addChatMessage('', `[VOICE SYSTEM MALFUNCTION: ${glitchType}]`, 'system');
  }

  hudCorruption(corruptionType) {
    window.hud.setCorruption(corruptionType, 10);

    // Visual noise
    this.screenGlitch(0.3);
  }

  reversedControls(duration = 3) {
    window.playerController.setReversedControls(duration);
    window.hud.addChatMessage('', '[CONTROLS MALFUNCTIONING]', 'system');
    this.screenGlitch(0.5);
  }

  whisperMessage(message) {
    window.audioSystem.playWhisper(message);

    // Show whisper text on screen
    const whisper = document.createElement('div');
    whisper.className = 'whisper-text';
    whisper.textContent = message;
    whisper.style.left = (20 + Math.random() * 60) + '%';
    whisper.style.top = (20 + Math.random() * 60) + '%';
    document.body.appendChild(whisper);
    setTimeout(() => whisper.remove(), 3000);
  }

  showBossDialogue(message, phase) {
    if (!this.bossDialogue) return;
    this.bossDialogue.style.display = 'block';
    this.bossDialogue.textContent = message;
    this.bossDialogue.style.borderColor = phase >= 3 ? '#ff0000' : (phase >= 2 ? '#ff4400' : '#8b0000');

    // Glitch effect on text
    let glitchCount = 0;
    const glitchInterval = setInterval(() => {
      if (glitchCount++ > 3) {
        this.bossDialogue.textContent = message;
        clearInterval(glitchInterval);
        return;
      }
      const chars = message.split('');
      for (let i = 0; i < Math.min(3, chars.length); i++) {
        const idx = Math.floor(Math.random() * chars.length);
        chars[idx] = String.fromCharCode(33 + Math.floor(Math.random() * 90));
      }
      this.bossDialogue.textContent = chars.join('');
    }, 100);

    setTimeout(() => {
      this.bossDialogue.style.display = 'none';
    }, 5000);
  }

  showMimicReveal(name, position) {
    window.audioSystem.playScreamer();
    this.screenGlitch(0.5);
    window.hud.addChatMessage('', `[${name} WAS NOT REAL - MIMIC DETECTED]`, 'ai');
  }

  // Ambient horror effects that play randomly during gameplay
  startAmbientHorror(level) {
    this.ambientInterval = setInterval(() => {
      const roll = Math.random();
      if (roll < 0.05) {
        // Subtle screen flicker
        this.horrorOverlay.style.background = 'rgba(0,0,0,0.3)';
        setTimeout(() => { this.horrorOverlay.style.background = 'transparent'; }, 50);
      } else if (roll < 0.08 && level >= 3) {
        // Distant footstep
        window.audioSystem.playFootstep(5);
      } else if (roll < 0.1 && level >= 5) {
        // Brief whisper sound
        window.audioSystem.playTone(200 + Math.random() * 100, 0.1, 'sine', 0.03);
      }
    }, 3000);
  }

  stopAmbientHorror() {
    if (this.ambientInterval) {
      clearInterval(this.ambientInterval);
      this.ambientInterval = null;
    }
  }
}

window.horrorEffects = new HorrorEffects();
