class AIDirector {
  constructor() {
    this.playerProfiles = new Map();
    this.globalThreatLevel = 0;
    this.horrorEventCooldown = 0;
    this.teamCoordination = 0;
    this.pendingEvents = [];
    this.matchHistory = new Map(); // voice quotes, death locations, etc
  }

  initPlayer(playerId, playerName) {
    this.playerProfiles.set(playerId, {
      id: playerId,
      name: playerName,
      // Behavior tracking
      style: 'unknown',
      movementHeatmap: {},
      totalDistance: 0,
      idleTime: 0,
      campTime: 0,
      runTime: 0,
      explorationScore: 0,
      // Voice tracking
      avgVolume: 0,
      screamCount: 0,
      whisperTime: 0,
      voiceStressAvg: 0,
      voiceSamples: 0,
      // Combat tracking
      deaths: 0,
      deathLocations: [],
      damageDealt: 0,
      damageTaken: 0,
      enemiesKilled: 0,
      mostKilledBy: {},
      // Fear tracking
      fearLevel: 0,
      peakFearLevel: 0,
      fearSpikes: [],
      // Decision tracking
      decisionsLeader: 0,
      decisionsFollower: 0,
      itemsUsed: 0,
      // Chat/voice quotes for boss fight
      recentQuotes: [],
      // Classified play style
      primaryStyle: 'explorer',
      secondaryStyle: null,
      // Weakness
      weakness: null,
      fearTrigger: null
    });
  }

  updatePlayerBehavior(playerId, data) {
    const profile = this.playerProfiles.get(playerId);
    if (!profile) return;

    // Movement analysis
    if (data.position && data.prevPosition) {
      const dx = data.position.x - data.prevPosition.x;
      const dz = data.position.z - data.prevPosition.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      profile.totalDistance += dist;

      if (dist < 0.01) {
        profile.idleTime += data.deltaTime || 0.05;
        if (profile.idleTime > 5) profile.campTime += data.deltaTime || 0.05;
      } else {
        profile.idleTime = 0;
        if (dist > 0.3) profile.runTime += data.deltaTime || 0.05;
      }

      // Heatmap
      const hx = Math.floor(data.position.x / 8);
      const hz = Math.floor(data.position.z / 8);
      const key = `${hx},${hz}`;
      profile.movementHeatmap[key] = (profile.movementHeatmap[key] || 0) + 1;
    }

    // Voice analysis
    if (data.voiceMetrics) {
      profile.voiceSamples++;
      profile.avgVolume = (profile.avgVolume * (profile.voiceSamples - 1) + data.voiceMetrics.volume) / profile.voiceSamples;
      if (data.voiceMetrics.isScreaming) profile.screamCount++;
      if (data.voiceMetrics.isWhispering) profile.whisperTime += data.deltaTime || 0.05;
      if (data.voiceMetrics.stressLevel > 0) {
        profile.voiceStressAvg = (profile.voiceStressAvg * (profile.voiceSamples - 1) + data.voiceMetrics.stressLevel) / profile.voiceSamples;
      }
    }

    // Classify play style periodically
    this.classifyPlayer(profile);
  }

  classifyPlayer(profile) {
    const styles = {};

    // Camping detection
    if (profile.campTime > 30) styles.camper = profile.campTime / 10;
    // Running detection
    if (profile.runTime > profile.totalDistance * 0.5) styles.runner = profile.runTime / 10;
    // Explorer detection
    const uniqueTiles = Object.keys(profile.movementHeatmap).length;
    if (uniqueTiles > 20) styles.explorer = uniqueTiles / 5;
    // Loud detection
    if (profile.avgVolume > 0.5 || profile.screamCount > 5) styles.loud = profile.avgVolume * 10 + profile.screamCount;
    // Quiet detection
    if (profile.avgVolume < 0.2 && profile.whisperTime > 10) styles.quiet = profile.whisperTime;
    // Leader detection
    if (profile.decisionsLeader > profile.decisionsFollower) styles.leader = profile.decisionsLeader;

    let maxScore = 0;
    for (const [style, score] of Object.entries(styles)) {
      if (score > maxScore) {
        maxScore = score;
        profile.primaryStyle = style;
      }
    }

    // Determine weakness
    if (profile.screamCount > 3) profile.fearTrigger = 'jumpscare';
    else if (profile.voiceStressAvg > 0.6) profile.fearTrigger = 'tension';
    else if (profile.campTime > 30) profile.fearTrigger = 'isolation';
    else profile.fearTrigger = 'chase';

    profile.weakness = profile.primaryStyle;
  }

  updateVoiceStress(playerId, stressLevel) {
    const profile = this.playerProfiles.get(playerId);
    if (!profile) return;
    profile.fearLevel = stressLevel;
    if (stressLevel > profile.peakFearLevel) {
      profile.peakFearLevel = stressLevel;
    }
    if (stressLevel > 0.7) {
      profile.fearSpikes.push(Date.now());
    }
  }

  recordDeath(playerId, position, killedBy) {
    const profile = this.playerProfiles.get(playerId);
    if (!profile) return;
    profile.deaths++;
    profile.deathLocations.push({ ...position, timestamp: Date.now() });
    profile.mostKilledBy[killedBy] = (profile.mostKilledBy[killedBy] || 0) + 1;
  }

  recordQuote(playerId, text) {
    const profile = this.playerProfiles.get(playerId);
    if (!profile) return;
    profile.recentQuotes.push({ text, timestamp: Date.now() });
    if (profile.recentQuotes.length > 20) profile.recentQuotes.shift();
  }

  getAdaptiveEnemyTypes(players) {
    const adaptations = [];
    for (const [, profile] of this.playerProfiles) {
      switch (profile.primaryStyle) {
        case 'camper': adaptations.push('stalker', 'stalker'); break;
        case 'runner': adaptations.push('lurker', 'lurker'); break;
        case 'loud': adaptations.push('screamer', 'screamer'); break;
        case 'quiet': adaptations.push('shadow'); break;
        case 'explorer': adaptations.push('mimic'); break;
        case 'leader': adaptations.push('shadow', 'mimic'); break;
      }
    }
    return adaptations;
  }

  generateHorrorEvent(players, level, deltaTime) {
    this.horrorEventCooldown -= deltaTime;
    if (this.horrorEventCooldown > 0) return null;

    // Base cooldown decreases with level
    const baseCooldown = Math.max(10, 30 - level * 2);
    this.horrorEventCooldown = baseCooldown + Math.random() * 15;

    const events = [];
    for (const [playerId, profile] of this.playerProfiles) {
      const roll = Math.random();
      const fearMult = 1 + profile.fearLevel;

      if (roll < 0.15 * fearMult) {
        // Personal horror event based on weakness
        switch (profile.fearTrigger) {
          case 'jumpscare':
            events.push({ type: 'fake_enemy_flash', targetPlayer: playerId, duration: 0.3 });
            break;
          case 'tension':
            events.push({ type: 'lights_flicker', targetPlayer: playerId, duration: 3 });
            break;
          case 'isolation':
            events.push({ type: 'fake_disconnect', targetPlayer: playerId, duration: 2 });
            break;
          case 'chase':
            events.push({ type: 'fake_footsteps', targetPlayer: playerId, direction: Math.random() * Math.PI * 2 });
            break;
        }
      }
    }

    // Global events
    const globalRoll = Math.random();
    if (globalRoll < 0.1 && level >= 3) {
      events.push({ type: 'screen_glitch', targetPlayer: 'all', duration: 1 + Math.random() * 2 });
    }
    if (globalRoll < 0.05 && level >= 5) {
      events.push({ type: 'fake_crash', targetPlayer: 'all', duration: 3 });
    }
    if (globalRoll < 0.08 && level >= 4) {
      events.push({ type: 'voice_glitch', targetPlayer: 'random', glitchType: ['pitch_up', 'pitch_down', 'echo', 'reverse'][Math.floor(Math.random() * 4)] });
    }
    if (globalRoll < 0.12 && level >= 6) {
      events.push({ type: 'hud_corruption', targetPlayer: 'random', corruption: ['wrong_health', 'phantom_item', 'fake_enemy_dot'][Math.floor(Math.random() * 3)] });
    }
    if (globalRoll < 0.06 && level >= 7) {
      events.push({ type: 'reversed_controls', targetPlayer: 'random', duration: 3 });
    }
    if (globalRoll < 0.08 && level >= 5) {
      events.push({ type: 'whisper', targetPlayer: 'random', message: this.getWhisperMessage(level) });
    }

    return events.length > 0 ? events : null;
  }

  getWhisperMessage(level) {
    const messages = [
      "I can see you...",
      "Don't turn around",
      "They're not your friends",
      "I know what you're afraid of",
      "Run",
      "It's behind you",
      "Trust no one",
      "I've been watching",
      "You can't hide",
      "I remember you",
      "This isn't real... or is it?",
      "Look at the shadows",
      "Someone is missing",
      "I learned from you"
    ];
    return messages[Math.floor(Math.random() * messages.length)];
  }

  analyzeTeamCoordination(players) {
    const positions = [];
    for (const player of players) {
      if (player.alive) positions.push(player.position);
    }
    if (positions.length < 2) return 0;

    let totalDist = 0;
    let pairs = 0;
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const dx = positions[i].x - positions[j].x;
        const dz = positions[i].z - positions[j].z;
        totalDist += Math.sqrt(dx * dx + dz * dz);
        pairs++;
      }
    }
    const avgDist = totalDist / pairs;
    this.teamCoordination = Math.max(0, 1 - avgDist / 30);
    return this.teamCoordination;
  }

  getBossDialogue(players, phase) {
    const profiles = Array.from(this.playerProfiles.values());
    const dialogues = {
      1: [
        "I've been studying you since level one.",
        `${profiles[0]?.name || 'Player'}, you always run to the right. I noticed.`,
        "Your screams taught me everything.",
        "I know your patterns better than you do."
      ],
      2: [
        `${profiles[0]?.name || 'Player'}, remember when you died at the hospital? I do.`,
        "Your teamwork won't save you. I've seen your weaknesses.",
        "I adapted. You didn't.",
        "Every death made me stronger."
      ],
      3: [
        "This is the end. I am everything you fear.",
        "I am your voice. I am your shadow. I am your failure.",
        "You cannot beat what already knows you.",
        "I learned from the best... and the worst of you."
      ]
    };
    const phaseDialogues = dialogues[phase] || dialogues[3];
    return phaseDialogues[Math.floor(Math.random() * phaseDialogues.length)];
  }

  getProfiles() {
    const result = {};
    for (const [id, profile] of this.playerProfiles) {
      result[id] = { style: profile.primaryStyle, weakness: profile.weakness, fearTrigger: profile.fearTrigger };
    }
    return result;
  }
}

module.exports = AIDirector;
