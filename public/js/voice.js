class VoiceSystem {
  constructor() {
    this.localStream = null;
    this.peers = new Map();
    this.analyser = null;
    this.audioCtx = null;
    this.dataArray = null;
    this.volume = 0;
    this.isScreaming = false;
    this.isWhispering = false;
    this.stressLevel = 0;
    this.enabled = false;
    this.muted = false;
    this.voiceChangerEnabled = false;
    this.pitchShift = 1.0;
    this.volumeHistory = [];
    this.stressHistory = [];

    this.iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ];
  }

  async init(socket) {
    this.socket = socket;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const source = this.audioCtx.createMediaStreamSource(this.localStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      source.connect(this.analyser);
      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      this.enabled = true;

      this.setupSignaling();
      this.startAnalysis();
      return true;
    } catch (err) {
      console.warn('Voice init failed:', err);
      return false;
    }
  }

  setupSignaling() {
    this.socket.on('rtcOffer', async (data) => {
      const peer = this.createPeer(data.from, false);
      await peer.connection.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await peer.connection.createAnswer();
      await peer.connection.setLocalDescription(answer);
      this.socket.emit('rtcAnswer', { answer, target: data.from });
    });

    this.socket.on('rtcAnswer', async (data) => {
      const peer = this.peers.get(data.from);
      if (peer) {
        await peer.connection.setRemoteDescription(new RTCSessionDescription(data.answer));
      }
    });

    this.socket.on('rtcIceCandidate', (data) => {
      const peer = this.peers.get(data.from);
      if (peer) {
        peer.connection.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    });
  }

  createPeer(peerId, isInitiator) {
    if (this.peers.has(peerId)) {
      this.peers.get(peerId).connection.close();
    }

    const connection = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer = { connection, peerId, stream: null };

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        connection.addTrack(track, this.localStream);
      });
    }

    connection.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('rtcIceCandidate', { candidate: event.candidate, target: peerId });
      }
    };

    connection.ontrack = (event) => {
      peer.stream = event.streams[0];
      const audio = new Audio();
      audio.srcObject = peer.stream;
      audio.autoplay = true;
      peer.audioElement = audio;
    };

    connection.onconnectionstatechange = () => {
      if (connection.connectionState === 'failed' || connection.connectionState === 'disconnected') {
        this.peers.delete(peerId);
      }
    };

    this.peers.set(peerId, peer);

    if (isInitiator) {
      connection.createOffer().then(offer => {
        connection.setLocalDescription(offer);
        this.socket.emit('rtcOffer', { offer, target: peerId });
      });
    }

    return peer;
  }

  connectToPeer(peerId) {
    this.createPeer(peerId, true);
  }

  disconnectPeer(peerId) {
    const peer = this.peers.get(peerId);
    if (peer) {
      peer.connection.close();
      if (peer.audioElement) {
        peer.audioElement.pause();
        peer.audioElement.srcObject = null;
      }
      this.peers.delete(peerId);
    }
  }

  startAnalysis() {
    const analyze = () => {
      if (!this.enabled || !this.analyser) return;

      this.analyser.getByteFrequencyData(this.dataArray);

      // Calculate RMS volume
      let sum = 0;
      for (let i = 0; i < this.dataArray.length; i++) {
        const val = this.dataArray[i] / 255;
        sum += val * val;
      }
      this.volume = Math.sqrt(sum / this.dataArray.length);

      // Track volume history
      this.volumeHistory.push(this.volume);
      if (this.volumeHistory.length > 30) this.volumeHistory.shift();

      // Detect screaming (sudden high volume)
      const avgVol = this.volumeHistory.reduce((a, b) => a + b, 0) / this.volumeHistory.length;
      this.isScreaming = this.volume > 0.6 && this.volume > avgVol * 2;
      this.isWhispering = this.volume > 0.01 && this.volume < 0.1;

      // Calculate stress level from voice characteristics
      // High frequency content + volume variance = stress
      let highFreqSum = 0;
      for (let i = Math.floor(this.dataArray.length * 0.6); i < this.dataArray.length; i++) {
        highFreqSum += this.dataArray[i] / 255;
      }
      const highFreqRatio = highFreqSum / (this.dataArray.length * 0.4);
      const volVariance = this.calculateVariance(this.volumeHistory);
      this.stressLevel = Math.min(1, (highFreqRatio * 0.5 + volVariance * 5 + this.volume * 0.3));

      this.stressHistory.push(this.stressLevel);
      if (this.stressHistory.length > 60) this.stressHistory.shift();

      requestAnimationFrame(analyze);
    };
    analyze();
  }

  calculateVariance(arr) {
    if (arr.length === 0) return 0;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    return arr.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / arr.length;
  }

  getMetrics() {
    return {
      volume: this.volume,
      isScreaming: this.isScreaming,
      isWhispering: this.isWhispering,
      stressLevel: this.stressLevel
    };
  }

  applyVoiceGlitch(type) {
    if (!this.localStream) return;
    // Apply temporary voice effects
    switch (type) {
      case 'pitch_up':
        this.tempPitchShift(1.5, 3);
        break;
      case 'pitch_down':
        this.tempPitchShift(0.5, 3);
        break;
      case 'echo':
        // Create echo effect
        break;
      case 'volume_spike':
        this.tempVolumeSpike(3);
        break;
    }
  }

  tempPitchShift(factor, duration) {
    // Note: real pitch shifting requires more complex audio processing
    // This is a simplified version
    this.pitchShift = factor;
    setTimeout(() => { this.pitchShift = 1.0; }, duration * 1000);
  }

  tempVolumeSpike(duration) {
    // Temporarily increase local stream volume
    if (this.localStream) {
      const tracks = this.localStream.getAudioTracks();
      tracks.forEach(track => {
        const settings = track.getSettings();
        // Volume spike effect
      });
    }
    setTimeout(() => {}, duration * 1000);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach(track => {
        track.enabled = !this.muted;
      });
    }
    return this.muted;
  }

  destroy() {
    this.enabled = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
    }
    for (const [, peer] of this.peers) {
      peer.connection.close();
    }
    this.peers.clear();
    if (this.audioCtx) {
      this.audioCtx.close();
    }
  }
}

window.voiceSystem = new VoiceSystem();
