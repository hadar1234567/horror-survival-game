class ClientEnemyManager {
  constructor() {
    this.enemies = new Map();
    this.interpolationBuffer = new Map();
  }

  updateFromServer(serverEnemies) {
    const activeIds = new Set();

    for (const enemy of serverEnemies) {
      activeIds.add(enemy.id);

      if (!this.enemies.has(enemy.id)) {
        this.enemies.set(enemy.id, {
          ...enemy,
          displayPos: { ...enemy.position },
          prevPos: { ...enemy.position },
          lerpT: 0
        });
      } else {
        const local = this.enemies.get(enemy.id);
        local.prevPos = { ...local.displayPos };
        Object.assign(local, enemy);
        local.lerpT = 0;
      }
    }

    // Remove dead/gone enemies
    for (const [id] of this.enemies) {
      if (!activeIds.has(id)) {
        this.enemies.delete(id);
      }
    }
  }

  update(deltaTime) {
    for (const [, enemy] of this.enemies) {
      // Smooth interpolation
      enemy.lerpT = Math.min(1, enemy.lerpT + deltaTime * 10);
      enemy.displayPos.x = enemy.prevPos.x + (enemy.position.x - enemy.prevPos.x) * enemy.lerpT;
      enemy.displayPos.z = enemy.prevPos.z + (enemy.position.z - enemy.prevPos.z) * enemy.lerpT;
    }
  }

  getVisibleEnemies() {
    const result = [];
    for (const [, enemy] of this.enemies) {
      if (enemy.alive) {
        result.push({
          ...enemy,
          position: enemy.displayPos
        });
      }
    }
    return result;
  }

  damageEnemy(enemyId, damage, killed) {
    const enemy = this.enemies.get(enemyId);
    if (enemy) {
      enemy.health -= damage;
      if (killed) {
        enemy.alive = false;
        // Death particles effect triggered in main
      }
    }
  }
}

window.clientEnemyManager = new ClientEnemyManager();
