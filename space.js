import { FaceLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0';

const CONFIG = {
    screenWidth: window.innerWidth,
    screenHeight: window.innerHeight,
    webcamFOV: 70,
    averageIPD: 0.063,
    smoothing: 0.7
};

let scene, camera, renderer;
let faceLandmarker;
let video, faceCanvas, faceCanvasCtx;
let isTracking = false;
let lastFacePosition = null;
let smoothedFacePosition = { x: 0, y: 0, z: 0.5 };
let starField;

function initThreeJS() {
    const canvas = document.getElementById('webglCanvas');
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.Fog(0x000000, 10, 50);
    
    camera = new THREE.PerspectiveCamera(
        45,
        CONFIG.screenWidth / CONFIG.screenHeight,
        0.1,
        1000
    );
    camera.position.z = 0;
    
    renderer = new THREE.WebGLRenderer({ 
        canvas: canvas,
        antialias: true 
    });
    renderer.setSize(CONFIG.screenWidth, CONFIG.screenHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    
    const ambientLight = new THREE.AmbientLight(0x404040, 0.5);
    scene.add(ambientLight);
    
    const sunLight = new THREE.PointLight(0xffffff, 2, 100);
    sunLight.position.set(-10, 5, 5);
    scene.add(sunLight);
    
    createStarField();
    createSpaceScene();
    
    window.addEventListener('resize', onWindowResize);
}

function createStarField() {
    const starGeometry = new THREE.BufferGeometry();
    const starCount = 1000;
    const positions = new Float32Array(starCount * 3);
    
    for (let i = 0; i < starCount * 3; i += 3) {
        positions[i] = (Math.random() - 0.5) * 100;
        positions[i + 1] = (Math.random() - 0.5) * 100;
        positions[i + 2] = (Math.random() - 0.5) * 100;
    }
    
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    const starMaterial = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.1,
        transparent: true,
        opacity: 0.8
    });
    
    starField = new THREE.Points(starGeometry, starMaterial);
    scene.add(starField);
}

function createSpaceScene() {
    const planets = [
        { radius: 1.2, color: 0xff6b35, position: [0, 0, 6], ring: false, emissive: 0x331100 },
        { radius: 0.8, color: 0x4ecdc4, position: [-4, 2, 8], ring: true, emissive: 0x001a1a },
        { radius: 0.6, color: 0xf7b731, position: [3, -2, 7], ring: false, emissive: 0x332200 },
        { radius: 1.0, color: 0xa8e6cf, position: [-2, -3, 10], ring: true, emissive: 0x001a0f },
        { radius: 0.5, color: 0xff6b9d, position: [4, 3, 9], ring: false, emissive: 0x330015 }
    ];
    
    planets.forEach((planetData, i) => {
        const geometry = new THREE.SphereGeometry(planetData.radius, 32, 32);
        const material = new THREE.MeshPhongMaterial({
            color: planetData.color,
            emissive: planetData.emissive,
            shininess: 30,
            flatShading: false
        });
        
        const planet = new THREE.Mesh(geometry, material);
        planet.position.set(...planetData.position);
        
        planet.userData = {
            rotationSpeed: (Math.random() - 0.5) * 0.005
        };
        
        scene.add(planet);
        
        if (planetData.ring) {
            const ringGeometry = new THREE.RingGeometry(
                planetData.radius * 1.5,
                planetData.radius * 2,
                64
            );
            const ringMaterial = new THREE.MeshBasicMaterial({
                color: planetData.color,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.6
            });
            const ring = new THREE.Mesh(ringGeometry, ringMaterial);
            ring.rotation.x = Math.PI / 2 + Math.random() * 0.3;
            ring.position.copy(planet.position);
            scene.add(ring);
        }
    });
    
    for (let i = 0; i < 30; i++) {
        const size = Math.random() * 0.2 + 0.1;
        const geometry = new THREE.DodecahedronGeometry(size);
        const material = new THREE.MeshPhongMaterial({
            color: 0x808080,
            flatShading: true
        });
        
        const asteroid = new THREE.Mesh(geometry, material);
        
        const angle = (i / 30) * Math.PI * 2;
        const radius = 5 + Math.random() * 2;
        asteroid.position.x = Math.cos(angle) * radius;
        asteroid.position.y = (Math.random() - 0.5) * 3;
        asteroid.position.z = Math.sin(angle) * radius + 7;
        
        asteroid.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI
        );
        
        asteroid.userData = {
            rotationSpeed: {
                x: (Math.random() - 0.5) * 0.02,
                y: (Math.random() - 0.5) * 0.02,
                z: (Math.random() - 0.5) * 0.02
            }
        };
        
        scene.add(asteroid);
    }
}

async function initFaceLandmarker() {
    const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm'
    );
    
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU'
        },
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        runningMode: 'VIDEO',
        numFaces: 1
    });
    
    updateStatus('Face tracking initialized');
}

async function initWebcam() {
    video = document.getElementById('webcam');
    faceCanvas = document.getElementById('faceCanvas');
    faceCanvasCtx = faceCanvas.getContext('2d');
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        });
        
        video.srcObject = stream;
        await video.play();
        
        faceCanvas.width = video.videoWidth;
        faceCanvas.height = video.videoHeight;
        
        updateStatus('Webcam initialized');
        return true;
    } catch (error) {
        console.error('Error accessing webcam:', error);
        updateStatus('Error: Cannot access webcam');
        return false;
    }
}

function calculateFacePosition(landmarks) {
    if (!landmarks || landmarks.length === 0) return null;
    
    const leftEye = landmarks[0][33];
    const rightEye = landmarks[0][362];
    
    const faceX = (leftEye.x + rightEye.x) / 2;
    const faceY = (leftEye.y + rightEye.y) / 2;
    
    const eyeDx = (rightEye.x - leftEye.x) * video.videoWidth;
    const eyeDy = (rightEye.y - leftEye.y) * video.videoHeight;
    const ipdPixels = Math.sqrt(eyeDx * eyeDx + eyeDy * eyeDy);
    
    const focalLength = video.videoWidth / (2 * Math.tan(CONFIG.webcamFOV * Math.PI / 360));
    const estimatedDistance = (CONFIG.averageIPD * focalLength) / ipdPixels;
    
    return {
        x: (faceX - 0.5),
        y: (0.5 - faceY),
        z: Math.max(0.3, Math.min(2.0, estimatedDistance))
    };
}

function smoothFacePosition(newPosition) {
    if (!lastFacePosition) {
        lastFacePosition = newPosition;
        smoothedFacePosition = newPosition;
        return newPosition;
    }
    
    smoothedFacePosition.x = smoothedFacePosition.x * CONFIG.smoothing + newPosition.x * (1 - CONFIG.smoothing);
    smoothedFacePosition.y = smoothedFacePosition.y * CONFIG.smoothing + newPosition.y * (1 - CONFIG.smoothing);
    smoothedFacePosition.z = smoothedFacePosition.z * CONFIG.smoothing + newPosition.z * (1 - CONFIG.smoothing);
    
    lastFacePosition = newPosition;
    return smoothedFacePosition;
}

function createOffAxisProjection(facePos) {
    const near = 0.1;
    const far = 1000;
    
    const screenWidthMeters = 0.5;
    const screenHeightMeters = screenWidthMeters * (CONFIG.screenHeight / CONFIG.screenWidth);
    
    const eyeX = facePos.x * screenWidthMeters * 2;
    const eyeY = facePos.y * screenHeightMeters * 2;
    const eyeZ = facePos.z;
    
    const left = (-screenWidthMeters / 2 - eyeX) * near / eyeZ;
    const right = (screenWidthMeters / 2 - eyeX) * near / eyeZ;
    const bottom = (-screenHeightMeters / 2 - eyeY) * near / eyeZ;
    const top = (screenHeightMeters / 2 - eyeY) * near / eyeZ;
    
    const projMatrix = new THREE.Matrix4();
    projMatrix.makePerspective(left, right, top, bottom, near, far);
    
    return projMatrix;
}

async function processVideoFrame() {
    if (!isTracking || !video || !faceLandmarker) return;
    
    const startTimeMs = performance.now();
    const results = faceLandmarker.detectForVideo(video, startTimeMs);
    
    faceCanvasCtx.clearRect(0, 0, faceCanvas.width, faceCanvas.height);
    
    if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        const facePos = calculateFacePosition(results.faceLandmarks);
        
        if (facePos) {
            const smoothedPos = smoothFacePosition(facePos);
            
            camera.projectionMatrix = createOffAxisProjection(smoothedPos);
            camera.position.set(smoothedPos.x * 2, smoothedPos.y * 2, 0);
            camera.lookAt(0, 0, 8);
            
            updateStatus('Exploring space...');
        }
        
        results.faceLandmarks[0].forEach((landmark, i) => {
            const x = landmark.x * faceCanvas.width;
            const y = landmark.y * faceCanvas.height;
            
            if (i === 33 || i === 362) {
                faceCanvasCtx.fillStyle = '#00ff00';
                faceCanvasCtx.fillRect(x - 3, y - 3, 6, 6);
            }
        });
    } else {
        camera.position.set(0, 0, 0);
        camera.lookAt(0, 0, 8);
        updateStatus('No face detected');
    }
}

function animate() {
    requestAnimationFrame(animate);
    
    if (starField) {
        starField.rotation.y += 0.0001;
    }
    
    scene.children.forEach(child => {
        if (child.isMesh && child.userData.rotationSpeed) {
            if (child.userData.rotationSpeed.x) {
                child.rotation.x += child.userData.rotationSpeed.x;
                child.rotation.y += child.userData.rotationSpeed.y;
                child.rotation.z += child.userData.rotationSpeed.z;
            } else {
                child.rotation.y += child.userData.rotationSpeed;
            }
        }
    });
    
    processVideoFrame();
    renderer.render(scene, camera);
}

function onWindowResize() {
    CONFIG.screenWidth = window.innerWidth;
    CONFIG.screenHeight = window.innerHeight;
    
    camera.aspect = CONFIG.screenWidth / CONFIG.screenHeight;
    camera.updateProjectionMatrix();
    
    renderer.setSize(CONFIG.screenWidth, CONFIG.screenHeight);
}

function updateStatus(message) {
    document.getElementById('status').textContent = message;
}

async function start() {
    const instructionsDiv = document.getElementById('instructions');
    const startButton = document.getElementById('startButton');
    
    startButton.disabled = true;
    startButton.textContent = 'Initializing...';
    
    updateStatus('Initializing space scene...');
    initThreeJS();
    
    updateStatus('Loading face tracking...');
    await initFaceLandmarker();
    
    updateStatus('Starting webcam...');
    const webcamOk = await initWebcam();
    
    if (!webcamOk) {
        startButton.textContent = 'Webcam Error - Reload to try again';
        return;
    }
    
    video.style.display = 'block';
    faceCanvas.style.display = 'block';
    
    instructionsDiv.classList.add('hidden');
    
    isTracking = true;
    animate();
    
    updateStatus('Ready! Move your head to explore space');
}

document.addEventListener('DOMContentLoaded', () => {
    const startButton = document.getElementById('startButton');
    startButton.addEventListener('click', start);
});