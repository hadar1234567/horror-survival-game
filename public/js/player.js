class PlayerController {
  constructor() {
    this.position = { x: 0, y: 1.7, z: 0 };
    this.rotation = { x: 0, y: 0 };
    this.velocity = { x: 0, z: 0 };
    this.speed = 5;
    this.sprintSpeed = 8;
    this.health = 100;
    this.stamina = 100;
    this.alive = true;
    this.inventory = [];

    this.keys = {};
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseSensitivity = 0.002;
    this.locked = false;
    this.sprinting = false;
    this.attackCooldown = 0;
    this.reversedControls = false;

    this.mapData = null;
    this.boundKeyDown = this.onKeyDown.bind(this);
    this.boundKeyUp = this.onKeyUp.bind(this);
    this.boundMouseMove = this.onMouseMove.bind(this);
    this.boundClick = this.onClick.bind(this);
  }

  init(mapData) {
    this.mapData = mapData;
    document.addEventListener('keydown', this.boundKeyDown);
    document.addEventListener('keyup', this.boundKeyUp);
    document.addEventListener('mousemove', this.boundMouseMove);
    document.addEventListener('click', this.boundClick);

    const canvas = document.getElementById('gameCanvas');
    canvas.addEventListener('click', () => {
      if (!this.locked) {
        canvas.requestPointerLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = !!document.pointerLockElement;
    });
  }

  onKeyDown(e) {
    this.keys[e.code] = true;
    if (e.code === 'KeyT' && this.locked) {
      e.preventDefault();
      this.openChat();
    }
    if (e.code === 'KeyE') this.tryPickup();
    if (e.code === 'KeyF') this.useFlare();
    if (e.code === 'KeyM') window.voiceSystem?.toggleMute();
    if (e.code === 'Digit1') this.useInventorySlot(0);
    if (e.code === 'Digit2') this.useInventorySlot(1);
    if (e.code === 'Digit3') this.useInventorySlot(2);
  }

  onKeyUp(e) {
    this.keys[e.code] = false;
  }

  onMouseMove(e) {
    if (!this.locked) return;
    this.rotation.y -= e.movementX * this.mouseSensitivity;
    this.rotation.x -= e.movementY * this.mouseSensitivity;
    this.rotation.x = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, this.rotation.x));
  }

  onClick(e) {
    if (this.locked && e.button === 0) {
      this.attack();
    }
  }

  update(deltaTime, camera) {
    if (!this.alive) return;

    this.attackCooldown = Math.max(0, this.attackCooldown - deltaTime);

    // Movement
    let moveX = 0, moveZ = 0;
    const forward = this.reversedControls ? 'KeyS' : 'KeyW';
    const backward = this.reversedControls ? 'KeyW' : 'KeyS';
    const left = this.reversedControls ? 'KeyD' : 'KeyA';
    const right = this.reversedControls ? 'KeyA' : 'KeyD';

    if (this.keys[forward]) moveZ -= 1;
    if (this.keys[backward]) moveZ += 1;
    if (this.keys[left]) moveX -= 1;
    if (this.keys[right]) moveX += 1;

    this.sprinting = this.keys['ShiftLeft'] && this.stamina > 0;
    const currentSpeed = this.sprinting ? this.sprintSpeed : this.speed;

    if (this.sprinting && (moveX !== 0 || moveZ !== 0)) {
      this.stamina = Math.max(0, this.stamina - deltaTime * 20);
    } else {
      this.stamina = Math.min(100, this.stamina + deltaTime * 8);
    }

    // Apply rotation to movement
    const sin = Math.sin(this.rotation.y);
    const cos = Math.cos(this.rotation.y);
    const dx = (moveX * cos - moveZ * sin) * currentSpeed * deltaTime;
    const dz = (moveX * sin + moveZ * cos) * currentSpeed * deltaTime;

    // Collision with walls
    const newX = this.position.x + dx;
    const newZ = this.position.z + dz;

    if (this.canMoveTo(newX, this.position.z)) {
      this.position.x = newX;
    }
    if (this.canMoveTo(this.position.x, newZ)) {
      this.position.z = newZ;
    }

    // Update camera
    if (camera) {
      camera.position.set(this.position.x, this.position.y, this.position.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = this.rotation.y;
      camera.rotation.x = this.rotation.x;
    }

    // Head bob
    if (moveX !== 0 || moveZ !== 0) {
      const bobSpeed = this.sprinting ? 12 : 8;
      const bobAmount = this.sprinting ? 0.06 : 0.03;
      camera.position.y = this.position.y + Math.sin(Date.now() * 0.001 * bobSpeed) * bobAmount;
    }
  }

  canMoveTo(x, z) {
    if (!this.mapData) return true;
    const ts = this.mapData.tileSize;
    const radius = 0.4;

    // Check all four corners
    const checks = [
      { x: x - radius, z: z - radius },
      { x: x + radius, z: z - radius },
      { x: x - radius, z: z + radius },
      { x: x + radius, z: z + radius }
    ];

    for (const check of checks) {
      const gx = Math.floor(check.x / ts);
      const gz = Math.floor(check.z / ts);
      if (gx < 0 || gx >= this.mapData.width || gz < 0 || gz >= this.mapData.height) return false;
      if (this.mapData.grid[gz][gx] === 1 || this.mapData.grid[gz][gx] === 2) return false;
    }
    return true;
  }

  attack() {
    if (this.attackCooldown > 0 || !this.alive) return;
    this.attackCooldown = 0.5;
    window.networkManager.sendAttack();
    window.audioSystem.playHit();
  }

  tryPickup() {
    // Server handles pickup validation
    if (window.game?.currentItems) {
      let closest = null;
      let minDist = 4;
      for (const item of window.game.currentItems) {
        const dx = item.position.x - this.position.x;
        const dz = item.position.z - this.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < minDist) {
          minDist = dist;
          closest = item;
        }
      }
      if (closest) {
        window.networkManager.pickupItem(closest.id);
      }
    }
  }

  useFlare() {
    if (this.inventory.includes('flare')) {
      window.networkManager.useItem('flare');
    }
  }

  useInventorySlot(index) {
    if (index < this.inventory.length) {
      window.networkManager.useItem(this.inventory[index]);
    }
  }

  openChat() {
    const chatInput = document.getElementById('chatInput');
    chatInput.style.display = 'block';
    chatInput.focus();
    document.exitPointerLock();

    const sendMessage = (e) => {
      if (e.code === 'Enter') {
        const msg = chatInput.value.trim();
        if (msg) {
          window.networkManager.sendChat(msg);
        }
        chatInput.value = '';
        chatInput.style.display = 'none';
        document.getElementById('gameCanvas').requestPointerLock();
        chatInput.removeEventListener('keydown', sendMessage);
      } else if (e.code === 'Escape') {
        chatInput.value = '';
        chatInput.style.display = 'none';
        document.getElementById('gameCanvas').requestPointerLock();
        chatInput.removeEventListener('keydown', sendMessage);
      }
    };
    chatInput.addEventListener('keydown', sendMessage);
  }

  setReversedControls(duration) {
    this.reversedControls = true;
    setTimeout(() => { this.reversedControls = false; }, duration * 1000);
  }

  takeDamage(amount) {
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
  }

  getInputState() {
    return {
      position: { ...this.position },
      rotation: { ...this.rotation },
      voiceMetrics: window.voiceSystem?.getMetrics()
    };
  }

  destroy() {
    document.removeEventListener('keydown', this.boundKeyDown);
    document.removeEventListener('keyup', this.boundKeyUp);
    document.removeEventListener('mousemove', this.boundMouseMove);
    document.removeEventListener('click', this.boundClick);
  }
}

window.playerController = new PlayerController();
