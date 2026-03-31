class LevelManager {
  constructor() {
    this.currentLevel = 0;
    this.levelMessages = {
      1: { name: "THE FACILITY", subtitle: "Something is wrong here.", aiMessage: "Initializing threat assessment..." },
      2: { name: "DEEPER", subtitle: "The lights are failing.", aiMessage: "Analyzing player movement patterns..." },
      3: { name: "THE MINES", subtitle: "It listens in the dark.", aiMessage: "Sound detection systems active." },
      4: { name: "ECHOES", subtitle: "Your voice betrays you.", aiMessage: "Voice stress analysis: calibrating..." },
      5: { name: "THE HOSPITAL", subtitle: "Trust no one. Not even them.", aiMessage: "Mimic system initialized. Who is real?" },
      6: { name: "WARD 6", subtitle: "They look just like your friends.", aiMessage: "I know what you're afraid of now." },
      7: { name: "THE HIVE", subtitle: "It has learned.", aiMessage: "Full behavioral profile compiled." },
      8: { name: "CONVERGENCE", subtitle: "There is no hiding.", aiMessage: "Adaptive difficulty: maximum." },
      9: { name: "THE MIRROR", subtitle: "Fight yourself.", aiMessage: "Deploying mirror constructs..." },
      10: { name: "THE AI", subtitle: "I am everything you fear.", aiMessage: "FINAL SEQUENCE: I have become you." }
    };
  }

  getLevelInfo(level) {
    return this.levelMessages[level] || { name: `LEVEL ${level}`, subtitle: "Survive.", aiMessage: "Processing..." };
  }

  showLevelIntro(level) {
    const info = this.getLevelInfo(level);
    this.currentLevel = level;

    const loading = document.getElementById('loading');
    const loadProgress = document.getElementById('loadProgress');
    const loadName = document.getElementById('loadLevelName');
    const loadSub = document.getElementById('loadLevelSub');
    const aiMsg = document.getElementById('aiLoadMessage');

    loading.style.display = 'flex';
    loading.classList.add('active');
    if (loadName) loadName.textContent = info.name;
    if (loadSub) loadSub.textContent = info.subtitle;
    if (aiMsg) aiMsg.textContent = info.aiMessage;

    let progress = 0;
    return new Promise((resolve) => {
      const interval = setInterval(() => {
        progress += Math.random() * 15 + 5;
        if (progress >= 100) {
          progress = 100;
          loadProgress.style.width = '100%';
          clearInterval(interval);
          setTimeout(() => {
            loading.style.display = 'none';
            loading.classList.remove('active');
            resolve();
          }, 500);
        } else {
          loadProgress.style.width = progress + '%';
        }
      }, 200);
    });
  }

  showLevelComplete(level, stats) {
    const screen = document.getElementById('levelComplete');
    const statsPanel = document.getElementById('levelStats');
    const aiWarning = document.getElementById('aiWarning');

    screen.style.display = 'flex';
    screen.classList.add('active');
    window.audioSystem.playLevelComplete();

    let html = '';
    for (const stat of stats) {
      html += `<div class="stat-row">
        <span class="label">${stat.name}</span>
        <span class="value">${stat.alive ? 'ALIVE' : 'DEAD'} \u2022 HP: ${stat.health} \u2022 ${stat.style}</span>
      </div>`;
    }
    statsPanel.innerHTML = html;

    const warnings = [
      "The AI is adapting to your strategy...",
      "I've memorized your patterns.",
      "Next level: countermeasures deployed.",
      "Your weaknesses have been catalogued.",
      "I know what scares you.",
      "The mimics are learning your voice."
    ];
    aiWarning.textContent = warnings[Math.floor(Math.random() * warnings.length)];

    setTimeout(() => {
      screen.style.display = 'none';
      screen.classList.remove('active');
    }, 5000);
  }

  showGameOver(victory, level, stats, aiAnalysis) {
    const screen = document.getElementById('gameOver');
    const title = document.getElementById('gameOverTitle');
    const statsPanel = document.getElementById('gameOverStats');
    const analysis = document.getElementById('aiAnalysis');

    screen.style.display = 'flex';
    screen.classList.add('active');

    title.textContent = victory ? 'YOU SURVIVED' : 'GAME OVER';
    title.className = 'result-title ' + (victory ? 'good' : 'bad');

    let statsHtml = '';
    for (const stat of stats) {
      statsHtml += `<div class="stat-row">
        <span class="label">${stat.name}</span>
        <span class="value">Deaths: ${stat.deaths} \u2022 ${stat.style}</span>
      </div>`;
    }
    statsPanel.innerHTML = statsHtml;

    let analysisHtml = '<h3>AI ANALYSIS \u2014 What I Learned About You</h3>';
    if (aiAnalysis) {
      for (const profile of aiAnalysis) {
        analysisHtml += `<div class="profile">
          <span class="name">${profile.name}</span>
          <div class="trait">Style: ${profile.style} \u2022 Fear trigger: ${profile.fearTrigger} \u2022 Screams: ${profile.screamCount} \u2022 Deaths: ${profile.deaths}</div>
        </div>`;
      }
    }
    analysisHtml += victory
      ? '<p style="color:#22c55e;margin-top:12px">You beat me... this time. But I remember everything.</p>'
      : '<p style="color:#dc2626;margin-top:12px">I knew you would fail. I had you figured out by Level 3.</p>';
    analysis.innerHTML = analysisHtml;

    if (victory) window.audioSystem.playLevelComplete();
    else window.audioSystem.playDeath();
  }
}

window.levelManager = new LevelManager();
