class MimicSystem {
  constructor() {
    this.mimics = new Map();
    this.nextId = 0;
  }

  createMimic(room, aiDirector, level) {
    if (level < 5) return null;

    const players = Array.from(room.players.values()).filter(p => p.alive);
    if (players.length === 0) return null;

    const targetPlayer = players[Math.floor(Math.random() * players.length)];
    const profile = aiDirector.playerProfiles.get(targetPlayer.id);

    const id = `mimic_${this.nextId++}`;
    const mimic = {
      id,
      type: 'fake_player',
      mimickingId: targetPlayer.id,
      mimickingName: targetPlayer.name + (Math.random() > 0.7 ? '' : '_'),
      color: targetPlayer.color,
      position: {
        x: targetPlayer.position.x + (Math.random() - 0.5) * 30,
        y: 0,
        z: targetPlayer.position.z + (Math.random() - 0.5) * 30
      },
      rotation: { x: 0, y: Math.random() * Math.PI * 2 },
      health: 100,
      alive: true,
      visible: true,
      // Behavior
      state: 'following',
      timer: 0,
      revealTimer: 30 + Math.random() * 30, // reveal after 30-60 seconds
      revealed: false,
      // Chat messages (wrong info)
      chatCooldown: 0,
      chatMessages: this.generateMimicMessages(level),
      // Movement mimicry
      movementStyle: profile?.primaryStyle || 'explorer',
      followDistance: 5 + Math.random() * 5,
      targetPosition: null
    };

    this.mimics.set(id, mimic);
    return mimic;
  }

  generateMimicMessages(level) {
    const misleading = [
      "I found the exit! Follow me!",
      "This way is safe, I checked",
      "I hear something behind us, go left!",
      "There's a health kit over here",
      "Quick, through this door!",
      "The enemies went the other way",
      "I think we're almost there",
      "Wait here, I'll scout ahead",
      "Don't go that way, it's a dead end",
      "I found a shortcut, come on"
    ];
    return misleading.sort(() => Math.random() - 0.5).slice(0, 5);
  }

  update(room, map, deltaTime) {
    const events = [];
    const players = Array.from(room.players.values()).filter(p => p.alive);

    for (const [id, mimic] of this.mimics) {
      if (!mimic.alive) continue;

      mimic.timer += deltaTime;
      mimic.chatCooldown -= deltaTime;
      mimic.revealTimer -= deltaTime;

      if (!mimic.revealed) {
        // Move like a real player
        this.updateMimicMovement(mimic, players, map, deltaTime);

        // Send misleading chat messages
        if (mimic.chatCooldown <= 0 && mimic.chatMessages.length > 0) {
          const msg = mimic.chatMessages.shift();
          events.push({
            type: 'mimic_chat',
            mimicId: id,
            senderName: mimic.mimickingName,
            message: msg,
            position: { ...mimic.position }
          });
          mimic.chatCooldown = 8 + Math.random() * 12;
        }

        // Reveal check
        if (mimic.revealTimer <= 0) {
          mimic.revealed = true;
          events.push({
            type: 'mimic_reveal',
            mimicId: id,
            position: { ...mimic.position },
            originalName: mimic.mimickingName
          });
        }
      } else {
        // Chase nearest player after reveal
        if (players.length > 0) {
          let closest = players[0];
          let minDist = Infinity;
          for (const p of players) {
            const dx = p.position.x - mimic.position.x;
            const dz = p.position.z - mimic.position.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < minDist) { minDist = dist; closest = p; }
          }

          const dx = closest.position.x - mimic.position.x;
          const dz = closest.position.z - mimic.position.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 0.5) {
            const speed = 3.5 * deltaTime;
            mimic.position.x += (dx / dist) * speed;
            mimic.position.z += (dz / dist) * speed;
          }

          if (minDist < 2) {
            events.push({
              type: 'mimic_attack',
              mimicId: id,
              targetId: closest.id,
              damage: 25,
              position: { ...mimic.position }
            });
          }
        }
      }
    }

    return events;
  }

  updateMimicMovement(mimic, players, map, dt) {
    if (players.length === 0) return;

    // Follow a random player at a distance
    const target = players[Math.floor(Date.now() / 10000) % players.length];
    const dx = target.position.x - mimic.position.x;
    const dz = target.position.z - mimic.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist > mimic.followDistance) {
      const speed = 2.0 * dt;
      mimic.position.x += (dx / dist) * speed;
      mimic.position.z += (dz / dist) * speed;
    } else if (dist < mimic.followDistance - 2) {
      // Back away slightly
      const speed = 1.0 * dt;
      mimic.position.x -= (dx / dist) * speed;
      mimic.position.z -= (dz / dist) * speed;
    }

    mimic.rotation.y = Math.atan2(dx, dz);
  }

  damageMimic(mimicId, damage) {
    const mimic = this.mimics.get(mimicId);
    if (!mimic) return false;
    mimic.health -= damage;
    if (mimic.health <= 0) {
      mimic.alive = false;
      return true;
    }
    return false;
  }

  getActiveMimics() {
    return Array.from(this.mimics.values()).filter(m => m.alive);
  }

  reset() {
    this.mimics.clear();
  }
}

module.exports = MimicSystem;
