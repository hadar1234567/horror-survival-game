class GameRenderer {
  constructor() {
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.flashlight = null;
    this.ambientLight = null;
    this.wallMeshes = [];
    this.floorMesh = null;
    this.ceilingMesh = null;
    this.enemyMeshes = new Map();
    this.playerMeshes = new Map();
    this.itemMeshes = new Map();
    this.exitMesh = null;
    this.particles = [];
    this.clock = new THREE.Clock();
    this.mapData = null;
    this.fog = null;
  }

  init(canvas) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0, 1.7, 0);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.8;

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  buildLevel(mapData) {
    this.clearLevel();
    this.mapData = mapData;

    const themes = {
      facility: { wall: 0x2a2a2a, floor: 0x1a1a1a, ceiling: 0x111111, emissive: 0x110000 },
      mines: { wall: 0x3a2a1a, floor: 0x1a1108, ceiling: 0x0a0a0a, emissive: 0x0a0500 },
      hospital: { wall: 0x3a3a3a, floor: 0x2a2a2a, ceiling: 0x1a1a1a, emissive: 0x001100 },
      hive: { wall: 0x1a0a2a, floor: 0x0a0a1a, ceiling: 0x050510, emissive: 0x0a001a },
      mirror: { wall: 0x2a2a3a, floor: 0x1a1a2a, ceiling: 0x101015, emissive: 0x0a0a1a },
      void: { wall: 0x0a0a0a, floor: 0x050505, ceiling: 0x020202, emissive: 0x100000 }
    };
    const theme = themes[mapData.theme] || themes.facility;

    // Fog
    this.scene.fog = new THREE.FogExp2(0x000000, mapData.fogDensity || 0.05);

    // Ambient light
    this.ambientLight = new THREE.AmbientLight(0x191919, Math.max(0.15, mapData.ambientLight || 0.15));
    this.scene.add(this.ambientLight);

    // Hemisphere light for subtle color
    const hemiLight = new THREE.HemisphereLight(0x111122, 0x080808, 0.2);
    this.scene.add(hemiLight);

    // Flashlight
    this.flashlight = new THREE.SpotLight(0xffeedd, 2.5, 35, Math.PI / 4.5, 0.4, 1.2);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.width = 512;
    this.flashlight.shadow.mapSize.height = 512;
    this.camera.add(this.flashlight);
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -1);
    this.camera.add(this.flashlight.target);
    this.scene.add(this.camera);

    const ts = mapData.tileSize;
    const wallGeo = new THREE.BoxGeometry(ts, ts, ts);
    const pillarGeo = new THREE.BoxGeometry(ts * 0.3, ts, ts * 0.3);

    const wallMat = new THREE.MeshStandardMaterial({
      color: theme.wall,
      roughness: 0.9,
      metalness: 0.1,
      emissive: theme.emissive,
      emissiveIntensity: 0.1
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: theme.wall,
      roughness: 0.7,
      metalness: 0.2
    });

    // Floor
    const floorGeo = new THREE.PlaneGeometry(mapData.width * ts, mapData.height * ts);
    const floorMat = new THREE.MeshStandardMaterial({
      color: theme.floor,
      roughness: 0.95,
      metalness: 0.05
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(mapData.width * ts / 2, 0, mapData.height * ts / 2);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Ceiling
    const ceilMat = new THREE.MeshStandardMaterial({ color: theme.ceiling, roughness: 1 });
    this.ceilingMesh = new THREE.Mesh(floorGeo.clone(), ceilMat);
    this.ceilingMesh.rotation.x = Math.PI / 2;
    this.ceilingMesh.position.set(mapData.width * ts / 2, ts, mapData.height * ts / 2);
    this.scene.add(this.ceilingMesh);

    // Walls — use instanced mesh for performance
    const wallPositions = [];
    const pillarPositions = [];

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        if (mapData.grid[y][x] === 1) {
          wallPositions.push(x * ts + ts / 2, ts / 2, y * ts + ts / 2);
        } else if (mapData.grid[y][x] === 2) {
          pillarPositions.push(x * ts + ts / 2, ts / 2, y * ts + ts / 2);
        }
      }
    }

    // Instanced walls
    if (wallPositions.length > 0) {
      const wallInstanced = new THREE.InstancedMesh(wallGeo, wallMat, wallPositions.length / 3);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < wallPositions.length; i += 3) {
        dummy.position.set(wallPositions[i], wallPositions[i + 1], wallPositions[i + 2]);
        dummy.updateMatrix();
        wallInstanced.setMatrixAt(i / 3, dummy.matrix);
      }
      wallInstanced.castShadow = true;
      wallInstanced.receiveShadow = true;
      this.scene.add(wallInstanced);
      this.wallMeshes.push(wallInstanced);
    }

    // Instanced pillars
    if (pillarPositions.length > 0) {
      const pillarInstanced = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPositions.length / 3);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < pillarPositions.length; i += 3) {
        dummy.position.set(pillarPositions[i], pillarPositions[i + 1], pillarPositions[i + 2]);
        dummy.updateMatrix();
        pillarInstanced.setMatrixAt(i / 3, dummy.matrix);
      }
      pillarInstanced.castShadow = true;
      this.scene.add(pillarInstanced);
      this.wallMeshes.push(pillarInstanced);
    }

    // Exit point
    if (mapData.exitPoint) {
      const exitGeo = new THREE.CylinderGeometry(1, 1, 0.1, 16);
      const exitMat = new THREE.MeshStandardMaterial({
        color: 0x00ff88,
        emissive: 0x00ff88,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.7
      });
      this.exitMesh = new THREE.Mesh(exitGeo, exitMat);
      this.exitMesh.position.set(mapData.exitPoint.x, 0.05, mapData.exitPoint.z);
      this.scene.add(this.exitMesh);

      // Exit light
      const exitLight = new THREE.PointLight(0x00ff88, 0.5, 10);
      exitLight.position.set(mapData.exitPoint.x, 2, mapData.exitPoint.z);
      this.scene.add(exitLight);
    }

    // Random dim lights in rooms
    for (let i = 0; i < 10; i++) {
      const lx = Math.random() * mapData.width * ts;
      const lz = Math.random() * mapData.height * ts;
      const gx = Math.floor(lx / ts);
      const gz = Math.floor(lz / ts);
      if (gx >= 0 && gx < mapData.width && gz >= 0 && gz < mapData.height && mapData.grid[gz][gx] === 0) {
        const light = new THREE.PointLight(0xff4400, 0.4, 12);
        light.position.set(lx, 2.5, lz);
        this.scene.add(light);
      }
    }
  }

  clearLevel() {
    while (this.scene && this.scene.children.length > 0) {
      const obj = this.scene.children[0];
      this.scene.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    }
    this.wallMeshes = [];
    this.enemyMeshes.clear();
    this.playerMeshes.clear();
    this.itemMeshes.clear();
    this.exitMesh = null;
  }

  updateEnemies(enemies) {
    // Remove old
    for (const [id, mesh] of this.enemyMeshes) {
      if (!enemies.find(e => e.id === id && e.alive)) {
        this.scene.remove(mesh);
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) mesh.material.dispose();
        this.enemyMeshes.delete(id);
      }
    }

    for (const enemy of enemies) {
      if (!enemy.alive || !enemy.visible) {
        if (this.enemyMeshes.has(enemy.id)) {
          this.enemyMeshes.get(enemy.id).visible = false;
        }
        continue;
      }

      let mesh = this.enemyMeshes.get(enemy.id);
      if (!mesh) {
        mesh = this.createEnemyMesh(enemy);
        this.enemyMeshes.set(enemy.id, mesh);
        this.scene.add(mesh);
      }

      mesh.visible = true;
      mesh.position.set(enemy.position.x, enemy.position.y + (enemy.scale || 1) * 0.9, enemy.position.z);
      mesh.rotation.y = enemy.rotation || 0;

      // Pulsing effect for enemies in attack state
      if (enemy.state === 'attack' || enemy.state === 'boss_attack' || enemy.state === 'strike') {
        const pulse = 1 + Math.sin(Date.now() * 0.01) * 0.1;
        mesh.scale.setScalar(pulse * (enemy.scale || 1));
      }
    }
  }

  createEnemyMesh(enemy) {
    const scale = enemy.scale || 1;
    const color = new THREE.Color(enemy.color || '#ff0000');

    // Body
    const group = new THREE.Group();

    if (enemy.type === 'boss') {
      // Boss: large imposing figure
      const bodyGeo = new THREE.BoxGeometry(1.2 * scale, 2.2 * scale, 0.8 * scale);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x220000,
        emissive: 0xff0000,
        emissiveIntensity: 0.3,
        roughness: 0.5
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      group.add(body);

      // Boss eyes
      const eyeGeo = new THREE.SphereGeometry(0.1, 8, 8);
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 1 });
      const eye1 = new THREE.Mesh(eyeGeo, eyeMat);
      const eye2 = new THREE.Mesh(eyeGeo, eyeMat);
      eye1.position.set(-0.2, 0.7 * scale, 0.4 * scale);
      eye2.position.set(0.2, 0.7 * scale, 0.4 * scale);
      group.add(eye1, eye2);

      // Boss light
      const bossLight = new THREE.PointLight(0xff0000, 0.5, 8);
      bossLight.position.set(0, 1, 0);
      group.add(bossLight);
    } else if (enemy.type === 'mimic' && !enemy.mimicRevealed) {
      // Looks like a player
      const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.8, 4, 8);
      const bodyMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.7 });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0;
      group.add(body);
    } else {
      // Generic enemy
      const bodyGeo = new THREE.CapsuleGeometry(0.3 * scale, 0.8 * scale, 4, 8);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 0.15,
        roughness: 0.6
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      group.add(body);

      // Eyes
      if (enemy.type !== 'shadow') {
        const eyeGeo = new THREE.SphereGeometry(0.05, 6, 6);
        const eyeMat = new THREE.MeshStandardMaterial({
          color: 0xff0000,
          emissive: enemy.type === 'screamer' ? 0xffaa00 : 0xff0000,
          emissiveIntensity: 0.8
        });
        const eye1 = new THREE.Mesh(eyeGeo, eyeMat);
        const eye2 = new THREE.Mesh(eyeGeo, eyeMat);
        eye1.position.set(-0.1, 0.5 * scale, 0.25 * scale);
        eye2.position.set(0.1, 0.5 * scale, 0.25 * scale);
        group.add(eye1, eye2);
      }
    }

    group.castShadow = true;
    return group;
  }

  updatePlayers(players, localPlayerId) {
    for (const [id, mesh] of this.playerMeshes) {
      if (!players.find(p => p.id === id)) {
        this.scene.remove(mesh);
        this.playerMeshes.delete(id);
      }
    }

    for (const player of players) {
      if (player.id === localPlayerId) continue;
      if (!player.alive) {
        if (this.playerMeshes.has(player.id)) {
          this.playerMeshes.get(player.id).visible = false;
        }
        continue;
      }

      let mesh = this.playerMeshes.get(player.id);
      if (!mesh) {
        const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.8, 4, 8);
        const bodyMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(player.color || '#00ff88'),
          emissive: new THREE.Color(player.color || '#00ff88'),
          emissiveIntensity: 0.2,
          roughness: 0.7
        });
        mesh = new THREE.Mesh(bodyGeo, bodyMat);
        mesh.castShadow = true;

        // Name label light
        const nameLight = new THREE.PointLight(new THREE.Color(player.color || '#00ff88'), 0.2, 5);
        nameLight.position.set(0, 1.5, 0);
        mesh.add(nameLight);

        this.playerMeshes.set(player.id, mesh);
        this.scene.add(mesh);
      }

      mesh.visible = true;
      mesh.position.set(player.position.x, 0.9, player.position.z);
      if (player.rotation) mesh.rotation.y = player.rotation.y || 0;
    }
  }

  updateItems(items) {
    for (const [id, mesh] of this.itemMeshes) {
      if (!items.find(i => i.id === id)) {
        this.scene.remove(mesh);
        this.itemMeshes.delete(id);
      }
    }

    for (const item of items) {
      let mesh = this.itemMeshes.get(item.id);
      if (!mesh) {
        const colors = {
          healthkit: 0xff0000,
          battery: 0xffff00,
          key: 0xffaa00,
          ammo: 0x00aaff,
          flare: 0xff6600
        };
        const geo = new THREE.OctahedronGeometry(0.25, 0);
        const mat = new THREE.MeshStandardMaterial({
          color: colors[item.type] || 0xffffff,
          emissive: colors[item.type] || 0xffffff,
          emissiveIntensity: 0.5
        });
        mesh = new THREE.Mesh(geo, mat);

        const light = new THREE.PointLight(colors[item.type] || 0xffffff, 0.3, 5);
        light.position.set(0, 0.5, 0);
        mesh.add(light);

        this.itemMeshes.set(item.id, mesh);
        this.scene.add(mesh);
      }

      mesh.position.set(item.position.x, 0.5 + Math.sin(Date.now() * 0.003 + item.position.x) * 0.1, item.position.z);
      mesh.rotation.y += 0.02;
    }
  }

  setFlashlightIntensity(intensity) {
    if (this.flashlight) this.flashlight.intensity = intensity;
  }

  flickerLights(duration) {
    const start = Date.now();
    const flicker = () => {
      if (Date.now() - start > duration * 1000) {
        if (this.ambientLight) this.ambientLight.intensity = this.mapData?.ambientLight || 0.1;
        if (this.flashlight) this.flashlight.intensity = 1.5;
        return;
      }
      if (this.ambientLight) this.ambientLight.intensity = Math.random() * 0.3;
      if (this.flashlight) this.flashlight.intensity = Math.random() * 2;
      setTimeout(flicker, 50 + Math.random() * 100);
    };
    flicker();
  }

  lightsOut(duration) {
    if (this.ambientLight) this.ambientLight.intensity = 0;
    if (this.flashlight) this.flashlight.intensity = 0.3;
    setTimeout(() => {
      if (this.ambientLight) this.ambientLight.intensity = this.mapData?.ambientLight || 0.1;
      if (this.flashlight) this.flashlight.intensity = 1.5;
    }, duration * 1000);
  }

  render() {
    if (this.renderer && this.scene && this.camera) {
      // Animate exit
      if (this.exitMesh) {
        this.exitMesh.rotation.y += 0.02;
        this.exitMesh.material.opacity = 0.5 + Math.sin(Date.now() * 0.005) * 0.2;
      }
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.clearLevel();
    if (this.renderer) this.renderer.dispose();
  }
}

window.gameRenderer = new GameRenderer();
